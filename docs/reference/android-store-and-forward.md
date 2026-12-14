---
title: Android SDK (PAX) — Store and Forward
sidebar_position: 7
description: How to enable Store and Forward (SAF) on a PAX SmartPOS terminal — storing transactions offline and forwarding them when the network is restored.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Android SDK (PAX) — Store and Forward

:::info Related
[Android SDK (PAX) — Integration Guide](/reference/android-pax-integration-guide) — card-present baseline.  
[Android SDK (PAX) — Cloud API Integrated Mode](/reference/android-cloud-api-integration-guide) — server-initiated transactions.
:::

## What is Store and Forward?

**Store and Forward (SAF)** allows a PAX SmartPOS terminal to accept card payments even when the network is unavailable. Transactions are encrypted and stored on-device, then forwarded to the payment gateway in a batch once connectivity is restored.

### Use cases

| Scenario | Why SAF helps |
|---|---|
| Events venues (stadiums, festivals) | Spotty network under load; keep selling during outages |
| Field service / delivery | Technicians in areas with poor signal |
| Kiosk in a basement / underground | No reliable Wi-Fi or cellular |
| Network failover | Continue trading during a temporary outage |

### Key difference from online payments

A normal online sale returns `AUTHORISED` when approved. A SAF sale returns **`AUTHORISED_DEFERRED`** — the transaction is accepted and stored, but not yet forwarded. Your app must handle this status as a success (the cardholder should receive a receipt and leave), and forward the stored batch when the network is available.

## Prerequisites

| Requirement | Detail |
|---|---|
| Android SDK version | 7.1012.1 or later; **7.1014.1 recommended** for production |
| Device type | PAX SmartPOS only (ANDROID_PAYMENT IPC) — HiLite (Bluetooth/USB) does not support SAF |
| Acquirer config | `supports_store_and_forward: true` must be enabled on your merchant — contact Handpoint Integration Support |
| Credentials | `sharedSecret` only — no `cloudApiKey` required |

:::danger PAX SmartPOS only
SAF is delivered via the ANDROID_PAYMENT IPC channel, which is exclusive to PAX SmartPOS devices. It does not work with HiLite terminals connected over Bluetooth or USB.
:::

## How it differs from online payments

| Step | Online flow | SAF flow |
|---|---|---|
| Sale initiated | `hapi.sale()` | `safApi.sale()` |
| Network required | Yes | **No** — works offline |
| Callback | `endOfTransaction` → `AUTHORISED` | `endOfTransaction` → **`AUTHORISED_DEFERRED`** |
| Settlement | Immediate (online auth) | Deferred — triggered by `forwardStoredTransactions()` |
| Factory method | `HapiFactory.getAsyncInterface(...)` | `HapiFactory.getStoreAndForwardPaymentsApi(...)` |
| API object | `Hapi` | `StoreAndForwardPaymentsApi` |

## Setup

SAF mode uses its own dedicated factory method — **do not** use `HapiFactory.getAsyncInterface`. No `Hapi` object or `Device` object is required; the factory self-provisions the PAX IPC device from the system.

```kotlin
import com.handpoint.api.HapiFactory
import com.handpoint.api.HandpointCredentials
import com.handpoint.api.Settings
import com.handpoint.api.shared.ConnectionStatus
import com.handpoint.api.shared.Device
import com.handpoint.api.shared.Events
import com.handpoint.api.shared.storeandforward.StoreAndForwardPaymentsApi

class MyActivity : AppCompatActivity(),
    Events.SmartposRequired,
    Events.StoredTransactionsForwardingStatus,
    Events.StoredTransactionsEvent,
    Events.DeleteStoredTransactionEvent,
    Events.GetSafTransactionStatusEvent,
    Events.Log {

    private var safApi: StoreAndForwardPaymentsApi? = null

    fun initSdk(sharedSecret: String) {
        val credentials = HandpointCredentials(sharedSecret)
        val settings = Settings().apply { automaticReconnection = true }

        // Step 1 — get the SAF-specific API object.
        safApi = HapiFactory.getStoreAndForwardPaymentsApi(this, credentials, settings)

        // Step 2 — register the delegate explicitly.
        // SDK 7.1014.0+: the factory does NOT register the delegate automatically.
        // Without this call, connectionStatusChanged and currentTransactionStatus
        // are never fired, and the app never becomes ready.
        safApi?.registerEventsDelegate(this)

        // Step 3 — start the PAX IPC connection.
        // This also triggers cloud initialisation (Pusher) concurrently.
        // Do not wait for a connection status callback before calling start().
        safApi?.start()
    }
}
```

:::tip No cloudApiKey needed
SAF mode requires only `sharedSecret`. Passing an empty string for `cloudApiKey` is fine — it is only used for Cloud API (MOTO) mode.
:::

## Connection status events

`connectionStatusChanged` fires as the SDK initialises. In SAF mode there are two independent init paths:

| Status | Meaning | Action |
|---|---|---|
| `Connecting` | PAX IPC connecting | Wait |
| `Connected` | PAX IPC ready; `InitialisationComplete` has fired | Enable sale button |
| `CloudConnected` | Pusher WebSocket connected | `forwardStoredTransactions()` will succeed from here |
| `CloudDisconnected` | Pusher disconnected | SAF sales still work; forwarding will queue until reconnect |
| `Disconnected` | PAX IPC disconnected | Disable sale button |

:::caution Dead enum values
`CloudInitialized`, `CloudAvailable`, and `CloudUnavailable` are defined in `ConnectionStatus` but are **never dispatched** by the SDK in 7.1014.x. Do not use them as ready signals.
:::

```kotlin
override fun connectionStatusChanged(status: ConnectionStatus, device: Device) {
    when (status) {
        ConnectionStatus.Connected -> {
            // PAX IPC is up — InitialisationComplete has fired.
            // Safe to call safApi.sale() from here.
            enableSaleButton()
        }
        ConnectionStatus.CloudConnected -> {
            // Pusher connected — forwarding will now succeed.
            // Trigger any pending forwarding here.
            safApi?.forwardStoredTransactions()
        }
        ConnectionStatus.Disconnected,
        ConnectionStatus.CloudDisconnected -> {
            // Handle loss of connectivity as appropriate.
        }
        else -> { /* Connecting, other status — no action needed */ }
    }
}
```

## Taking a SAF sale

Call `safApi.sale()` instead of `hapi.sale()`. The result arrives in the same `endOfTransaction` callback, but with `finStatus == AUTHORISED_DEFERRED` when the device is offline.

```kotlin
fun startSafSale(amountMinorUnits: Long) {
    val result = safApi?.sale(
        BigInteger.valueOf(amountMinorUnits),
        Currency.USD,
        SaleOptions()
    )
    if (result?.operationStarted != true) {
        // SDK not ready, or another transaction is already in progress.
        // Check that connectionStatusChanged(Connected) has fired.
    }
}

override fun endOfTransaction(transactionResult: TransactionResult, device: Device) {
    when (transactionResult.finStatus) {
        FinancialStatus.AUTHORISED_DEFERRED -> {
            // Stored offline — treat as a success for the cardholder.
            // Persist the reference immediately so you can track it later.
            val ref = transactionResult.transactionReference
            saveToLocalDb(ref)
            showReceipt(transactionResult)
        }
        FinancialStatus.AUTHORISED -> {
            // Network was available — forwarded immediately.
            showReceipt(transactionResult)
        }
        else -> {
            // DECLINED, CANCELLED, etc.
            handleFailure(transactionResult)
        }
    }
}
```

:::tip Persist the reference
Store `transactionResult.transactionReference` in your local database as soon as `AUTHORISED_DEFERRED` arrives. You will need it to check status, delete, or display the stored transaction later.
:::

:::caution Amount limit
`sale()` returns `operationStarted = false` if the amount exceeds the `maxAmountPerTransaction` configured in TMS for this device. Ensure your TMS merchant config has `storeAndForward.enabled = true` and a non-zero `maxAmountPerTransaction`. Contact Handpoint Integration Support if the limit is missing or zero.
:::

## Event interfaces

Implement these interfaces alongside `Events.SmartposRequired`. The method signatures below are exact — verify against your SDK version if you get compile errors.

### `Events.StoredTransactionsForwardingStatus`

Real-time progress during `forwardStoredTransactions()`.

```kotlin
override fun noTransactionsToForward() {
    log("Queue is empty — nothing to forward")
}

override fun transactionsToForward(count: Int) {
    log("Forwarding $count transaction(s)…")
}

override fun transactionForwarded(transactionReference: String, current: Int, total: Int) {
    log("Forwarded $current/$total — ref: $transactionReference")
}

override fun transactionForwardingFinished(status: ForwardingTransactionStatus) {
    when (status) {
        is ForwardingTransactionStatus.Success ->
            log("All ${status.successfullyForwardedTransaction} transaction(s) forwarded successfully")
        is ForwardingTransactionStatus.PartialSuccess ->
            log("Partial: ${status.successfullyForwardedTransaction} ok, " +
                "${status.failedForwardedTransactions} failed, " +
                "${status.corruptedTransactions} corrupted of ${status.totalStoredTransactions} " +
                "— ${status.forwardingTransactionErrorReason}")
        is ForwardingTransactionStatus.Failed ->
            log("Forwarding failed: ${status.forwardingTransactionErrorReason}")
    }
}
```

### `Events.StoredTransactionsEvent`

Response to `getStoredTransactions()` — a list of stored transaction references on the device.

```kotlin
override fun transactionsStoredList(
    transactions: List<TransactionReference>,
    currency: Currency,
    totalAmount: BigInteger,
    maxAmount: BigInteger
) {
    log("Queue: ${transactions.size} stored | total: $totalAmount | limit: $maxAmount")
    transactions.forEach { ref -> log("  $ref") }
}
```

### `Events.DeleteStoredTransactionEvent`

Callbacks for `deleteStoredTransaction()`.

```kotlin
override fun storedTransactionDeletedSuccessfully(transactionReference: TransactionReference) {
    log("Deleted: $transactionReference")
}

override fun errorDeletingStoredTransaction(
    transactionReference: TransactionReference,
    reason: TransactionDeletionFailed
) {
    log("Delete failed [$transactionReference]: $reason")
}
```

### `Events.GetSafTransactionStatusEvent`

Response to `getTransactionProcessingStatus()`.

```kotlin
override fun safTransactionStatus(
    transactionReference: TransactionReference,
    status: SafTransactionStatus
) {
    log("Status [$transactionReference]: $status")
}

// Note: "Trasnsaction" is a typo in the SDK source — implement it exactly as shown.
override fun unexpectedSafTrasnsactionStatusError() {
    log("SAF status error: unexpected error received")
}
```

## Forwarding stored transactions

Call `forwardStoredTransactions()` when the network is available. Good trigger points:

- On `connectionStatusChanged` → `CloudConnected` (Pusher connected — forwarding will succeed)
- On app resume (`onResume`)
- On explicit user action (a "Forward Now" button)

```kotlin
fun onForwardButtonClicked() {
    if (safApi?.forwardStoredTransactions() != true) {
        log("Forward failed to start — SDK not ready?")
    }
}
```

Results arrive in `transactionForwardingFinished` (see above).

## Managing the queue

### List stored transactions

```kotlin
safApi?.getStoredTransactions()
// → transactionsStoredList(transactions, currency, totalAmount, maxAmount)
```

### Delete a stored transaction

Use this to void a stored transaction before it is forwarded (for example, if a customer changes their mind while offline).

```kotlin
safApi?.deleteStoredTransaction(transactionReference)
// → storedTransactionDeletedSuccessfully(reference)  or
// → errorDeletingStoredTransaction(reference, reason)
```

### Check a transaction's processing status

```kotlin
safApi?.getTransactionProcessingStatus(transactionReference)
// → safTransactionStatus(reference, status)
```

### `SafTransactionStatus` enum

| Value | Meaning |
|---|---|
| `STORED` | On-device, not yet forwarded |
| `IN_PROGRESS` | Being forwarded right now |
| `SUCCEEDED` | Forwarded and approved online |
| `FAILED` | Forwarding attempted but declined |
| `CAPTURED` | Captured / settled |
| `REFUNDED` | Refunded after forwarding |
| `CANCELLED` | Cancelled before forwarding |
| `NOT_FOUND` | Reference not in the local queue |

## Limitations

| Limitation | Detail |
|---|---|
| Operations | `sale()` only — refunds and reversals require an online connection |
| Devices | PAX SmartPOS only (ANDROID_PAYMENT IPC) |
| Acquirer config | Must have `supports_store_and_forward: true` — not all acquirers support it |
| Storage | Transactions are local to the device — no cross-device queue sharing |
| Risk | Stored transactions can be declined when forwarded (e.g., card was cancelled) — your app must handle `FAILED` forwarding outcomes |

:::danger No offline refunds
SAF stores only `sale()` transactions. Refunds and reversals require a live network connection. If a cardholder requests a refund for a stored (not yet forwarded) transaction, you must either delete the stored transaction before forwarding, or process the refund after forwarding succeeds.
:::

## Certification checklist

Before going live, verify:

- [ ] `AUTHORISED_DEFERRED` is displayed to the cardholder as a successful transaction (with receipt)
- [ ] `transactionReference` is persisted locally on every `AUTHORISED_DEFERRED`
- [ ] `forwardStoredTransactions()` is called automatically on `CloudConnected`
- [ ] All three `ForwardingTransactionStatus` outcomes (Success, PartialSuccess, Failed) are handled
- [ ] `FAILED` forwarding outcomes are reported and recoverable (contact Handpoint Support)
- [ ] The stored transaction queue is shown in your merchant-facing UI (`getStoredTransactions()`)
- [ ] Merchants can see and optionally delete unforwarded transactions
- [ ] Your integration has been reviewed by Handpoint Integration Support
