---
title: Store-and-Forward — Android SDK
sidebar_position: 8
description: Implementing Store-and-Forward (SAF) with the Handpoint Android SDK — queue transactions offline, forward automatically when connectivity is restored, and manage the batch.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Store-and-Forward — Android SDK

Store-and-Forward (SAF) lets a PAX SmartPOS terminal accept card-present transactions when the **gateway is unreachable**. Transactions are stored encrypted on the device and forwarded to the acquirer automatically once connectivity is restored.

:::note Standalone (direct SDK) mode only
SAF is a feature of the **Android SDK standalone integration** — your app runs directly on the PAX SmartPOS device and uses `HapiFactory.getStoreAndForwardPaymentsApi()`. It is not available through the Cloud REST API or Cloud API integrated mode (where the POS is a separate device communicating via REST). "Cloud connectivity" mentioned throughout this guide refers to the **terminal's connection to the Handpoint gateway**, not the Cloud REST API.
:::

:::info Minimum SDK version
SAF requires Android SDK **7.1012.1** or later. Use **7.1015.0** or later: earlier versions forwarded stored sales from production terminals to the staging service, declined every offline sale not in GBP, and reported the card expiry in the wrong format. See [Setup](#setup).
:::

---

## How it works

```
Card tap/insert
    │
    ▼
ISV's Android app on PAX SmartPOS (using StoreAndForwardPaymentsApi)
    │  gateway offline? store encrypted on device
    │  gateway online?  process immediately
    ▼
endOfTransaction (finStatus = AUTHORISED_DEFERRED)
    │  ← fired immediately when stored
    │
    ▼  [later, when connectivity is restored]
forwardStoredTransactions()
    │
    ▼
Acquirer / Card Network
    │
    ▼
endOfTransaction (finStatus = AUTHORISED / DECLINED / FAILED)
```

**Each SAF sale fires `endOfTransaction` twice:**

| Call | `finStatus` | When |
|---|---|---|
| First | `AUTHORISED_DEFERRED` | Immediately after card is accepted and stored on device |
| Second | `AUTHORISED`, `DECLINED`, or `FAILED` | After the transaction is forwarded and the acquirer responds |

Your app must handle both callbacks on the same reference to avoid creating duplicate history entries.

---

## When to use it

| ✅ Good fit | ❌ Not a good fit |
|---|---|
| Environments with intermittent connectivity (events, outdoor, delivery) | High-value transactions where you need immediate authorisation |
| Low-to-medium ticket sizes with known offline risk tolerance | Jurisdictions that prohibit offline card acceptance |
| Merchants who can tolerate a small percentage of post-forward declines | Transactions that require signature capture or PIN-only |

:::caution Post-forward declines are possible
A card accepted offline may be declined when forwarded — for example if the card was reported stolen after the transaction was stored. Build your UX to handle this case gracefully.
:::

## Card entry types — chip and contactless only

SAF accepts **chip (EMV contact)** and **contactless (NFC)** transactions only.

**From SDK 7.1015.0, the SDK refuses every mag-stripe (swipe) card in SAF mode**, including a fallback swipe after a chip read failure. `endOfTransaction` returns `finStatus = FAILED` with the code `SAF_SWIPE_NOT_ALLOWED` (see [SAF decline codes](#saf-decline-codes)). The SDK does not ask for a PIN, does not store the sale and does not keep the card data. No application-side detection is needed.

| Factor | EMV chip / contactless | Mag stripe (swipe) |
|---|---|---|
| **SDK behaviour** | Stored and forwarded normally | **Refused by the SDK** — `FAILED`, `SAF_SWIPE_NOT_ALLOWED` (7.1015.0+) |
| **Fraud risk** | EMV cryptogram verifies card was physically present | No cryptogram — a cloned card is indistinguishable |
| **Liability shift** | Issuer bears fraud liability on chip-capable cards | Merchant bears the fraud liability on a chip-capable terminal |

---

## Setup

### 1. Gradle dependency

SAF uses the same SDK artifact as standard PAX integration. No separate dependency is required.

```kotlin
// build.gradle.kts — 7.1015.0 or later
implementation("com.handpoint.api:sdk:7.1015.0") {
    exclude(group = "com.handpoint.api", module = "paymentsdk")
}
implementation("com.handpoint.api:paymentsdk:7.1015.0")
```

:::warning Minimum recommended version: 7.1015.0
Several critical SAF bugs are fixed in 7.1015.0. On 7.1014.1 and earlier:
- Production terminals forwarded their stored sales to the **staging** SAF service, so the sales never reached the acquirer and their status stayed in progress.
- Every SAF sale in a currency other than GBP was declined as an invalid currency, whatever currency TMS set.
- Stored sales were forwarded with the duplicate check, so the gateway could decline them as duplicates.
- `expiryDateMMYY` in the result was not in MMYY format.

Upgrade to 7.1015.0 or later before testing or going live with SAF.
:::

See [Android SDK — Setup & Initialization](/reference/android-sdk-setup) for the full Gradle configuration including `abiFilters`, packaging, and desugaring options.

### 2. Implement the required event interfaces

Your class (or a dedicated wrapper object) must implement all five SAF event interfaces:

```kotlin
class SafSdk :
    Events.SmartposRequired,       // endOfTransaction, currentTransactionStatus, connectionStatusChanged
    Events.SignatureRequired,       // signatureRequired
    Events.StoredTransactionsForwardingStatus,  // noTransactionsToForward, transactionsToForward, transactionForwarded, transactionForwardingFinished
    Events.StoredTransactionsEvent,             // transactionsStoredList
    Events.DeleteStoredTransactionEvent,        // storedTransactionDeletedSuccessfully, errorDeletingStoredTransaction
    Events.GetSafTransactionStatusEvent,        // safTransactionStatus, unexpectedSafTrasnsactionStatusError
    Events.Log                                  // onMessageLogged
```

### 3. Initialise the SAF API

Use `HapiFactory.getStoreAndForwardPaymentsApi()` instead of the standard `HapiFactory.getAndroPay()`. Then **register the delegate explicitly** and call `start()`.

```kotlin
fun init(context: Context) {
    val credentials = HandpointCredentials(sharedSecret, "")
    val settings = Settings().apply { automaticReconnection = true }

    val safApi = HapiFactory.getStoreAndForwardPaymentsApi(this, credentials, settings)

    // SDK 7.1014.0+: the factory does NOT register the delegate automatically.
    safApi.registerEventsDelegate(this)

    // start() connects the PAX IPC immediately.
    // Cloud init (Pusher) runs concurrently — do not wait for CloudConnected.
    safApi.start()
}
```

**Initialisation without credentials** <span class="badge badge--success">New in 7.1015.0</span> — `getStoreAndForwardPaymentsApi(delegate, settings)` has an overload without `HandpointCredentials`. The shared secret and the Cloud API key are loaded from the terminal's remote configuration once it connects. You still register the delegate and call `start()`:

```kotlin
val safApi = HapiFactory.getStoreAndForwardPaymentsApi(this, Settings())
safApi.registerEventsDelegate(this)
safApi.start()
```

:::caution Always call `registerEventsDelegate` after the factory
As of SDK 7.1014.0, `HapiFactory.getStoreAndForwardPaymentsApi()` does not auto-register the delegate. Omitting `registerEventsDelegate` means none of your callbacks fire.
:::

---

## SAF sale

```kotlin
fun safSale(amountMinorUnits: Long): OperationStartResult =
    safApi.sale(BigInteger.valueOf(amountMinorUnits), Currency.EUR, SaleOptions())
```

:::note Stored sales are forwarded without the duplicate check
From SDK 7.1015.0, the SDK always forwards a stored sale with the gateway duplicate check disabled, whatever `checkDuplicates` you set. The card was already accepted offline, so the gateway must not decline the sale as a duplicate when it is forwarded, hours later, with no cardholder present. On 7.1014.1 and earlier, pass `SaleOptions(checkDuplicates = false)` on every SAF sale.
:::

Check `operationStarted` before assuming the sale was queued:

```kotlin
val result = safSdk.safSale(amount)
if (!result.operationStarted) {
    // Sale was refused before the card was read — show result.errorMessage (translated).
    // result.transactionReference is the reference of the refused sale (7.1015.0+).
    // Common reasons:
    //   - Currency is not the SAF currency configured in TMS (SAF_CURRENCY_NOT_ACCEPTED)
    //   - Amount exceeds the per-sale SAF limit configured in TMS (SAF_TRANSACTION_LIMIT_EXCEEDED)
    //   - Amount is zero
    //   - SAF not yet initialised (call after InitialisationComplete)
}
```

The card limit and the batch limit are checked after the card is read, when the sale is stored. A sale refused there returns `operationStarted = true` and ends with a `FAILED` `endOfTransaction`. See [Limits and validation](#limits-and-validation).

### Handling the two `endOfTransaction` callbacks

```kotlin
override fun endOfTransaction(result: TransactionResult, device: Device) {
    val ref = result.transactionReference

    if (result.finStatus == FinancialStatus.FAILED && !historyContains(ref)) {
        // Refused before it was stored (limit, currency, swipe...): no AUTHORISED_DEFERRED
        // was sent for this reference. errorMessage is the translated reason.
        showError(result.errorMessage)
        return
    }

    when (result.finStatus) {
        FinancialStatus.AUTHORISED_DEFERRED -> {
            // First callback: stored on device, not yet forwarded.
            // Add to your history UI with status = PENDING.
            // Do NOT show a "payment approved" message — it's stored, not settled.
            addToHistory(ref, result)

            // Forward immediately if cloud is reachable.
            if (isCloudOnline) safApi.forwardStoredTransactions()
        }
        FinancialStatus.AUTHORISED -> {
            // Second callback (post-forward): transaction settled.
            // Update the existing history entry for `ref`.
            updateHistoryEntry(ref, status = APPROVED, result = result)
        }
        FinancialStatus.DECLINED,
        FinancialStatus.FAILED -> {
            // Post-forward decline or technical failure.
            // Update history; consider flagging for merchant review.
            updateHistoryEntry(ref, status = FAILED, result = result)
        }
        else -> {}
    }
}
```

:::warning Show "stored" messaging on the first callback — not "approved"
`AUTHORISED_DEFERRED` means the transaction is stored on the device, **not settled**. Receipts printed at this point should clearly state "deferred" or "pending authorisation". Final approval arrives via the second `endOfTransaction`.
:::

---

## Batch management

### List stored transactions

```kotlin
fun listStoredTransactions(): Boolean = safApi.getStoredTransactions()

// Callback:
override fun transactionsStoredList(
    transactionReferences: List<TransactionReference>,
    currency: Currency,
    totalAmount: BigInteger,        // SAF batch limit (despite the parameter name)
    amountProcessed: BigInteger,    // Total amount currently stored (despite the parameter name)
) {
    // NOTE: despite the name "totalAmount", this is the batch ceiling.
    // "amountProcessed" is the sum of amounts currently queued.
    val batchLimit   = totalAmount
    val amountStored = amountProcessed

    val queueSize = transactionReferences.size
    val storedTotal = amountStored.toLong()
}
```

:::note `transactionsStoredList` parameter naming
The SDK's `totalAmount` parameter is the **batch limit** (ceiling configured in TMS) and `amountProcessed` is the **amount currently stored**. The names are reversed from what you would expect — this is a known SDK quirk.
:::

### Forward stored transactions

Call this when cloud connectivity is confirmed to flush the stored queue to the acquirer:

```kotlin
fun forwardStoredTransactions(): Boolean = safApi.forwardStoredTransactions()

// Forwarding progress callbacks:
override fun transactionsToForward(count: Int) {
    // count transactions will be forwarded
}

override fun transactionForwarded(transactionReference: String, current: Int, total: Int) {
    // One transaction sent to the acquirer ($current of $total)
}

override fun transactionForwardingFinished(status: ForwardingTransactionStatus) {
    when (status) {
        is ForwardingTransactionStatus.Success -> {
            // status.successfullyForwardedTransaction = count forwarded
            // Await the final endOfTransaction callback for each forwarded reference
        }
        is ForwardingTransactionStatus.PartialSuccess -> {
            // status.successfullyForwardedTransaction, failedForwardedTransactions,
            // corruptedTransactions — handle partial failures
        }
        is ForwardingTransactionStatus.Failed -> {
            // status.forwardingTransactionErrorReason — connectivity issue or batch error
        }
    }
}

override fun noTransactionsToForward() {
    // Queue was empty — no action required
}
```

### Delete a stored transaction

Deletion removes a transaction from the device queue **before** it is forwarded. Only valid while the transaction has `PENDING` status:

```kotlin
fun deleteStoredTransaction(reference: TransactionReference): Boolean =
    safApi.deleteStoredTransaction(reference)

// Callbacks:
override fun storedTransactionDeletedSuccessfully(transactionReference: TransactionReference) {
    // Remove from history UI
}

override fun errorDeletingStoredTransaction(
    transactionReference: TransactionReference,
    reason: TransactionDeletionFailed
) {
    if (reason == TransactionDeletionFailed.NO_EXISTING_TRANSACTION) {
        // Transaction is no longer on the terminal — it was already forwarded.
        // Treat as sent (update status to APPROVED or PROCESSING), not as an error.
    } else {
        // Log other failures
    }
}
```

### Query transaction status

Poll the status of a specific stored transaction — useful to check forwarding outcome when Pusher (cloud push) is not connected:

```kotlin
fun getTransactionStatus(reference: TransactionReference): Boolean =
    safApi.getTransactionProcessingStatus(reference)

// Callback:
override fun safTransactionStatus(
    transactionReference: TransactionReference,
    status: SafTransactionStatus
) {
    // SafTransactionStatus values:
    //   STORED       — still in queue, not forwarded
    //   IN_PROGRESS  — currently being forwarded
    //   SUCCEEDED / CAPTURED — settled by acquirer
    //   REFUNDED     — refund processed post-settlement
    //   FAILED / CANCELLED   — forwarding or authorisation failure
    //   NOT_FOUND    — no longer on the terminal; treat as already forwarded
}

// Also implement:
override fun unexpectedSafTrasnsactionStatusError() {
    // SDK typo: "Trasnsaction" — must match exactly
    // Fires when the status endpoint returns an unexpected error
}
```

---

## Connection status and auto-forwarding

Monitor `connectionStatusChanged` to track cloud availability and trigger forwarding when connectivity is restored:

```kotlin
override fun connectionStatusChanged(status: ConnectionStatus, device: Device) {
    when (status) {
        ConnectionStatus.CloudConnected -> {
            isCloudOnline = true
            val pending = queue.count { it.status == PENDING }
            if (pending > 0) forwardStoredTransactions()
        }
        ConnectionStatus.CloudDisconnected -> {
            isCloudOnline = false
            // Transactions will continue to be stored locally;
            // start a retry loop to forward once connectivity returns.
        }
        ConnectionStatus.Connected -> {
            // PAX IPC connected — SAF operations are now available.
            // Call getStoredTransactions() to reconcile the queue on startup.
        }
        ConnectionStatus.InitialisationComplete -> {
            // Raised via currentTransactionStatus(info, device).
            // SAF API is fully ready.
        }
        else -> {}
    }
}
```

### Retry loop pattern

When offline, poll every 20–30 seconds and forward as soon as the cloud becomes reachable:

```kotlin
private val retryHandler = Handler(Looper.getMainLooper())
private val retryRunnable = object : Runnable {
    override fun run() {
        val pending = queue.count { it.status == PENDING }
        if (pending > 0) {
            safSdk.forwardStoredTransactions()
            retryHandler.postDelayed(this, 20_000)
        }
    }
}

// Start on first AUTHORISED_DEFERRED when offline:
retryHandler.postDelayed(retryRunnable, 20_000)

// Stop when all pending are forwarded:
retryHandler.removeCallbacksAndMessages(null)
```

---

## Limits and validation

SAF limits are configured per-merchant in TMS. The SDK enforces them before a sale is stored:

| Check | TMS setting | When | SDK behaviour when it fails |
|---|---|---|---|
| Currency | SAF currency | Before the card is read (checked first) | `sale()` returns `operationStarted = false`; `endOfTransaction` `FAILED` with `SAF_CURRENCY_NOT_ACCEPTED` |
| Per-sale maximum | SAF per-transaction limit | Before the card is read | `sale()` returns `operationStarted = false`; `endOfTransaction` `FAILED` with `SAF_TRANSACTION_LIMIT_EXCEEDED` |
| Amount zero or missing | — | Before the card is read | `sale()` returns `operationStarted = false`; `endOfTransaction` `FAILED` with `TEXT_ERROR_AMOUNT` |
| Per-card maximum | SAF limit per card | After the card is read | `endOfTransaction` `FAILED` with `SAF_CARD_LIMIT_EXCEEDED` |
| Batch ceiling | SAF batch limit | After the card is read | `endOfTransaction` `FAILED` with `SAF_BATCH_LIMIT_EXCEEDED` |
| Swiped card | — | When the card is swiped | `endOfTransaction` `FAILED` with `SAF_SWIPE_NOT_ALLOWED` |

The currency is checked before the per-sale limit, because the limit is in the SAF currency. A sale refused by any of these checks is not stored. A SAF sale that carries a `fee` is also checked with the same fee rules as an online sale (see [Fee Mitigation](/reference/fee-mitigation)).

When a sale is refused before the card is read, both the returned `OperationStartResult` and the `FAILED` `endOfTransaction` carry the sale's `transactionReference` and the translated `errorMessage` <span class="badge badge--success">New in 7.1015.0</span>. On 7.1014.1 and earlier, the `transactionReference` of that result was empty.

### SAF decline codes {#saf-decline-codes}

<span class="badge badge--success">New in 7.1015.0</span>

A sale refused by the SDK in SAF mode carries a stable code as the raw value of `statusMessage`, and a translated text in `statusMessage` and `errorMessage`. The text states the limit as an amount (or the accepted currency), in the card language when it is known, otherwise in the SDK's current language. Read the raw code with `result._statusMessage` (`getStatusMessage()` returns the translated text; in Java, the raw code is `get_statusMessage()`). Branch on the code, and show `errorMessage` to the merchant.

| Code | English text | What to do |
|---|---|---|
| `SAF_TRANSACTION_LIMIT_EXCEEDED` | This sale is over the offline limit of *limit* per sale. | Take a lower amount, or wait until the terminal is online |
| `SAF_CARD_LIMIT_EXCEEDED` | This card has reached its offline limit of *limit*. | Ask for another card, or wait until the terminal is online |
| `SAF_BATCH_LIMIT_EXCEEDED` | The terminal has reached its offline limit of *limit*. Send the stored sales, then try again. | Call `forwardStoredTransactions()` when the gateway is reachable, then retry |
| `SAF_CURRENCY_NOT_ACCEPTED` | This terminal takes offline sales in *currency* only. | Use the SAF currency configured in TMS |
| `SAF_SWIPE_NOT_ALLOWED` | Offline sales do not accept swiped cards. Insert or tap the card. | Insert or tap the card |
| `TEXT_ERROR_AMOUNT` | Invalid amount | Send an amount greater than zero |

On 7.1014.1 and earlier, these declines had no stable code: `statusMessage` held texts such as "Invalid amount" or "Invalid currency: X. Expected: Y".

```kotlin
override fun endOfTransaction(result: TransactionResult, device: Device) {
    if (result.finStatus == FinancialStatus.FAILED) {
        when (result._statusMessage) {
            "SAF_BATCH_LIMIT_EXCEEDED" -> safApi.forwardStoredTransactions()
            "SAF_SWIPE_NOT_ALLOWED" -> promptInsertOrTap()
        }
        showError(result.errorMessage) // translated, states the limit
        return
    }
    // Normal SAF flow...
}
```

---

## TMS configuration

Ask your Handpoint integration team to configure the following in TMS for the merchant:

| Setting | Description |
|---|---|
| **SAF enabled** | Opt the merchant into Store-and-Forward |
| **Per-transaction limit** | Maximum amount accepted offline per transaction |
| **Per-card limit** | Maximum total amount stored offline for one card |
| **Batch limit** | Maximum total amount stored before new transactions are refused |
| **Currency** | SAF accepts one currency — confirm EUR, GBP, USD, etc. with your integration team. Sales in any other currency are refused with `SAF_CURRENCY_NOT_ACCEPTED` |

---

## Receipt guidance

Print two receipts for every SAF transaction:

| Receipt | When | Status line |
|---|---|---|
| **Deferred receipt** | On `AUTHORISED_DEFERRED` — immediately after the card is accepted | "DEFERRED — pending authorisation" or "STORED OFFLINE" |
| **Final receipt** | On the second `endOfTransaction` (`AUTHORISED` / `DECLINED`) | Standard "APPROVED" or "DECLINED" |

The SAF result reports the card expiry in `expiryDateMMYY` as MMYY (for example `1227`) from SDK 7.1015.0.

Many jurisdictions require a paper receipt at the time of sale even for deferred transactions. The deferred receipt should include the amount, time, and a reference number so the cardholder can be contacted if the final status is declined.

---

## Demo app

The **SAFDemo** app is a reference implementation for PAX A920 terminals demonstrating the complete Store-and-Forward flow:

- SAF sale with immediate `AUTHORISED_DEFERRED` feedback
- Transaction history with status badges (PENDING → FORWARDING → APPROVED / FAILED)
- Automatic forwarding when cloud connectivity is restored
- Manual forward, status poll, and delete per transaction
- Receipt dialog showing the gateway result

The source is the internal `SAFDemo` project. Contact your Handpoint integration team for access.

---

## MAGStripe (swipe) in Store-and-Forward

**SDK 7.1015.0+ refuses every swipe in SAF mode**, including a fallback swipe after a chip read failure — no swipe transaction is ever stored or forwarded. `endOfTransaction` returns `finStatus = FAILED` with the code `SAF_SWIPE_NOT_ALLOWED` and the text "Offline sales do not accept swiped cards. Insert or tap the card." The SDK does not ask for a PIN and does not keep the card data. No application code is required to block swipe.

On SDK 7.1014.1 and earlier, a swipe was stored when the terminal had network, with significant risks:

| Concern | Detail |
|---|---|
| **Liability shift** | US Visa and Mastercard rules: if a chip-capable terminal processes a swipe, the merchant bears liability for chargebacks — including transactions stored offline |
| **Post-forward decline** | Some acquirers reject mag-stripe SAF transactions at forwarding time. The merchant doesn't learn of the decline until hours after the sale |
| **Fraud window** | A stolen or cloned mag-stripe card accepted offline isn't verified until forwarding — potentially many hours later |

Upgrade to SDK 7.1015.0 or later (minimum recommended for SAF anyway — see the version callout at the top of this guide).

---

## Common issues

### `sale()` returns `operationStarted = false` with no error message

The SDK was not fully initialised when `sale()` was called. Wait for `InitialisationComplete` (delivered via `currentTransactionStatus`) before enabling SAF operations.

### `transactionsStoredList` fires with zero amounts when the queue is empty

When the queue is empty, the SDK sets both `totalAmount` and `amountProcessed` to zero even though a valid SAF config is loaded. Cache the `totalAmount` (batch limit) from the first non-zero callback and reuse it for display.

### Both `endOfTransaction` callbacks update the same row with `AUTHORISED_DEFERRED`

Keep a map from `transactionReference` → history row. On the first callback, create the row if it doesn't exist. On the second callback, update the existing row in place. Do not create a new row on the second callback.

### Post-forward result arrives before `transactionForwardingFinished`

In some network conditions the final `endOfTransaction` (second callback) fires before `transactionForwardingFinished`. Handle this by updating the row status immediately on the final `endOfTransaction` rather than waiting for the forwarding-finished event.

### `unexpectedSafTrasnsactionStatusError` — note the typo

The SDK interface contains a typo: `unexpectedSafTrasnsactionStatusError` (double 'a' in 'Trasnsaction'). Your override must match this spelling exactly or the compiler will not recognise it as implementing the interface.
