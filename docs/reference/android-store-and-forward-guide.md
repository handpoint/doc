---
title: Store and forward — Android SDK
sidebar_position: 8
description: Implementation guide for store and forward on PAX devices with the Android SDK. Store chip and contactless sales when the device cannot reach Handpoint, send them later, and handle each result. A stored sale is not approved, and the merchant carries the risk of a decline.
---

# Store and forward — Android SDK

Store and forward (S&F) lets an app on a PAX device take a chip or contactless sale when the device cannot reach Handpoint. The SDK stores the sale on the device. When the network returns, your app sends the stored sales to Handpoint. The card issuer then approves or declines each sale.

:::danger A stored sale is not approved
S&F is deferred authorization. No one approves the sale at the time of the sale: not the device, not the card and not Handpoint. The card issuer decides only when your app sends the sale. If the issuer declines it, the customer has already left with the goods, and **the merchant carries the loss**.
:::

## Store and forward and offline approval {#store-and-forward-and-offline-approval}

Do not call S&F "offline approval". The two are different:

| | Store and forward (this guide) | EMV offline approval |
|---|---|---|
| Who decides | The card issuer, when your app sends the sale | The chip on the card, within limits that the issuer sets |
| When the result is known | When your app sends the sale, minutes or hours later | At the time of the sale |
| Can the issuer decline the sale later | Yes | No |

## When to use it {#when-to-use-it}

| Good fit | Not a good fit |
|---|---|
| Places where the network fails for a short time: events, outdoor sales, delivery | High-value sales |
| Low and medium amounts | Merchants who cannot accept a loss on a declined sale |
| Merchants who accept that some stored sales can be declined | Refunds, pre-authorizations and tip adjustments. S&F takes sales only |

## Availability {#availability}

S&F is available for two acquiring setups only:

| Acquirer | Processor |
|---|---|
| EPI | TSYS |
| emerchantpay | Omnipay |

- S&F is in the Android SDK on PAX devices only. The Cloud API, HiLite, the Handpoint Payments App and the other SDKs do not have it.
- Use Android SDK 7.1015.0 or later.
- The gateway checks the card brand only when your app sends the sale. If the processor does not support the brand, the gateway refuses the sale (error 4065), and the merchant carries the loss. Before you go live, ask Handpoint Integration Support to confirm that S&F is live for the merchant, and which card brands it accepts.

:::warning Versions before 7.1014.4
Before 7.1014.3, the SDK sent stored sales to the staging service, also in production (SDKS-448). Before 7.1014.4, the SDK did not mark stored sales as S&F, and it sent the duplicate check (SDKS-450, SDKS-454). Do not use these versions with S&F.
:::

## Before you start {#before-you-start}

### Get the agreement of the merchant {#merchant-agreement}

The merchant carries the risk, so the merchant must turn S&F on knowingly. Before your app turns on S&F for a merchant:

1. Show the risk: a stored sale can be declined after the customer has left, and the merchant then does not get the money.
2. Get the acknowledgement of the merchant.
3. Log the acknowledgement, with the date and the user.

### Configuration in TMS {#tms-configuration}

Ask Handpoint Integration Support to set up S&F for the merchant.

| Setting | Description |
|---|---|
| S&F on | Handpoint turns S&F on at three levels: the acquirer, the partner account and the merchant. All three must be on |
| Per-sale limit | The highest amount of one stored sale |
| Per-card limit | The highest total of the stored sales of one card |
| Batch limit | The highest total of all the sales stored on the device |
| Currency | S&F accepts one currency on each device |

The limits are in minor units: 5000 is 50.00. If the merchant has no limits of its own, the device uses the default limits of the acquirer.

After a change, Handpoint publishes the terminals of the merchant. The device gets the new configuration the next time that your app starts the S&F API with a network connection.

:::danger Send the stored sales before a change in TMS
Each stored sale carries the version of the configuration that the device had at the time of the sale. If Handpoint publishes a new configuration for the terminal before your app sends the sale, the gateway refuses the sale with "Update required" (known issue, see [Known issues](#known-issues)). Before any change to the merchant or its terminals in TMS, make sure that no device of the merchant has stored sales.
:::

## How it works {#how-it-works}

```
Card read (chip or contactless)
    │
    ▼
safApi.sale(...)                    every sale is stored, also when the device has a network
    │
    ▼
endOfTransaction                    finStatus = AUTHORISED_DEFERRED: stored, not approved
    │
    │   later, when the network returns
    ▼
safApi.forwardStoredTransactions()  your app calls it: the SDK never sends on its own
    │
    ▼
Handpoint receives each sale        transactionForwarded: received, not approved
    │
    ▼
Handpoint → processor → card issuer, which approves or declines (a few seconds later)
    │
    ▼
safApi.getTransactionProcessingStatus(reference)   SUCCEEDED, FAILED, ...
```

- In S&F mode, the SDK stores every sale, also when the device has a network.
- Each sale ends with one `endOfTransaction`. No second `endOfTransaction` comes after your app sends the sale. Your app asks for the result with `getTransactionProcessingStatus`.
- The SDK deletes a sale from the device after Handpoint receives it. Keep your own record of each sale.
- The stored sales stay on the device when the app restarts. They are in the data of your app: if someone uninstalls the app or clears its data, the stored sales are lost, and the merchant does not get the money.
- Handpoint sends the time of the card read to the issuer, and marks the sale as a deferred authorization for the card scheme.

## Integration {#setup}

### 1. Add the SDK {#gradle-dependency}

S&F uses the same SDK as a PAX integration. See [Android SDK setup](/reference/android-sdk-setup) for the Gradle configuration.

### 2. Implement the event interfaces {#implement-the-required-event-interfaces}

```kotlin
class SafSdk :
    Events.SmartposRequired,                    // endOfTransaction, connectionStatusChanged, currentTransactionStatus
    Events.StoredTransactionsForwardingStatus,  // noTransactionsToForward, transactionsToForward, transactionForwarded, transactionForwardingFinished
    Events.StoredTransactionsEvent,             // transactionsStoredList
    Events.DeleteStoredTransactionEvent,        // storedTransactionDeletedSuccessfully, errorDeletingStoredTransaction
    Events.GetSafTransactionStatusEvent         // safTransactionStatus, unexpectedSafTrasnsactionStatusError
{
    // ...
}
```

### 3. Start the S&F API {#initialise-the-saf-api}

```kotlin
lateinit var safApi: StoreAndForwardPaymentsApi

fun startSaf(sharedSecret: String) {
    safApi = HapiFactory.getStoreAndForwardPaymentsApi(this, HandpointCredentials(sharedSecret), Settings())
    safApi.registerEventsDelegate(this) // the S&F events go to the delegate that you register here
    safApi.start()
}
```

Wait for `ConnectionStatus.Connected` in `connectionStatusChanged` before your app takes a sale or lists the stored sales.

| Start | What the SDK reports |
|---|---|
| With a network | `UpdateConfigFinished`, then `Connected` and `InitialisationComplete`. The SDK downloads the configuration at each start |
| With no network, after one start with a network | `UpdateFinished` with a communication error, and `UpdateConfigFailed`. Then `Connected` and `InitialisationComplete`: the SDK uses the saved configuration. This is normal |
| With no network, and no saved configuration | The start fails. The device must start once with a network |
| S&F is off for the merchant | `UpdateFailed` with "Store and forward mode is not available for this device", then `connectionStatusChanged` with `NotConfigured`. The device takes no S&F sales |

Do not show the communication error of an offline start to the merchant as a failure. Use `Connected` as the signal that the device is ready.

### 4. Use one API at a time {#which-api}

The factory sets the mode for the whole app process. The last factory call wins.

- Use the S&F API only while the device has no network, or while sales are still stored.
- Use the online API at other times. If the S&F API stays on, it stores sales that could go online, and it refuses sales over the S&F limits.

To change the API:

1. Call `stop()` on the API that runs now.
2. Wait for `ConnectionStatus.Disconnected`.
3. Call the other factory, and do not use the old instance again.

The stored sales stay on the device while the online API runs. When your app starts the S&F API again, `getStoredTransactions()` lists them.

## Take a sale {#saf-sale}

```kotlin
fun safSale(amountMinorUnits: Long) {
    val start = safApi.sale(BigInteger.valueOf(amountMinorUnits), Currency.EUR, SaleOptions(checkDuplicates = false))
    if (!start.operationStarted) {
        // Nothing was stored, and the card was not read. errorMessage gives the reason.
        showError(start.errorMessage)
        return
    }
    journal.add(start.transactionReference, amountMinorUnits)
}

override fun endOfTransaction(result: TransactionResult, device: Device) {
    when (result.finStatus) {
        FinancialStatus.AUTHORISED_DEFERRED -> {
            // Stored on the device. The issuer has not seen it: do not show "Approved".
            journal.markStored(result.transactionReference, result.cardSchemeName, result.maskedCardNumber)
            showMessage("Payment stored. Not approved yet.")
        }
        else -> {
            // Not stored, and the card was not charged. statusMessage gives the reason.
            journal.markNotStored(result.transactionReference, result.statusMessage)
            showError(result.statusMessage)
        }
    }
}
```

The SDK turns off the duplicate check for every S&F sale, whatever `SaleOptions` says. A stored sale is already accepted on the device, so the gateway must not decline it as a duplicate later.

The result of a stored sale:

| Field | Value for a stored sale |
|---|---|
| `finStatus` | `AUTHORISED_DEFERRED` |
| `transactionReference` | The reference of the sale. Use it for all the later calls |
| `transactionID`, `eFTTransactionID` | Empty. Handpoint gives them only after your app sends the sale |
| `issuerResponseCode` | `00`. Do not use it: no issuer has seen the sale |
| `merchantReceipt`, `customerReceipt` | Do not use them. See [Receipts](#receipt-guidance) |

:::warning Do not use `isSuccessfulOperation` for a stored sale
`FinancialStatus.isSuccessfulOperation` is `true` for `AUTHORISED_DEFERRED`. If your app uses it to show "Approved", it shows a stored sale as approved. Test for `AUTHORISED_DEFERRED` first.
:::

### Refused sales {#limits-and-validation}

In these cases the SDK does not store the sale, and the card is not charged. The SDK gives a readable message in `errorMessage` of the `OperationStartResult`, or in `statusMessage` of the result.

| Case | When the SDK checks | What your app gets |
|---|---|---|
| The amount is over the per-sale limit | Before the card read | `operationStarted = false`, and a `FAILED` result. Message: "This sale is over the offline limit of €50.00 per sale." An amount equal to the limit is accepted |
| The currency is not the S&F currency of the device | Before the card read | `operationStarted = false`, and a `FAILED` result. Message: "This terminal takes offline sales in EUR only." |
| The stored sales of this card would go over the per-card limit | After the card read | `FAILED` result. A mobile wallet and the physical card count as two cards |
| All the stored sales would go over the batch limit | After the card read | `FAILED` result. The message tells the merchant to send the stored sales and try again |
| The card was swiped | At the card read | `FAILED` result. S&F accepts chip and contactless only, also after a chip fallback |
| The card is expired | After the card read | `FAILED` result |
| The card is prepaid | After the card read | `FAILED` result |

After the card read, the SDK gives the message in the language of the card. Do not parse the message text: show it as it is.

The per-sale limit applies to the base amount, before tip, surcharge and tax. The batch limit applies to the total, with tip, surcharge and tax.

### PIN {#pin}

Above the contactless CVM limit, the device asks for the PIN, also in S&F mode. Handpoint has not validated online PIN for stored sales yet. Keep the per-sale limit below the contactless CVM limit of the merchant.

## Send the stored sales {#forward-stored-transactions}

Your app sends the stored sales. The SDK never sends them on its own. `ConnectionStatus.CloudConnected` is the link to the Handpoint cloud service, not to the gateway, so do not use it as the signal.

Send the stored sales as soon as the network returns. Visa requires the authorization within 24 hours of the sale, or 96 hours for transit (MCC 4111, 4112 and 4131). The SDK does not check this time limit.

```kotlin
fun watchNetwork(context: Context) {
    val connectivity = context.getSystemService(ConnectivityManager::class.java)
    connectivity.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            if (journal.hasStoredSales()) safApi.forwardStoredTransactions()
        }
    })
}

override fun transactionsToForward(totalStoredTransactions: Int) {
    showProgress(0, totalStoredTransactions)
}

override fun transactionForwarded(transactionReference: String, successfullyForwardedTransaction: Int, totalStoredTransactions: Int) {
    // Handpoint received this sale. It is not approved yet.
    journal.markSent(transactionReference)
    showProgress(successfullyForwardedTransaction, totalStoredTransactions)
}

override fun transactionForwardingFinished(forwardingTransactionStatus: ForwardingTransactionStatus) {
    when (forwardingTransactionStatus) {
        is ForwardingTransactionStatus.Success -> Unit
        is ForwardingTransactionStatus.PartialSuccess,
        is ForwardingTransactionStatus.Failed -> scheduleRetry() // the sales that remain stay stored
    }
    scheduleStatusCheck(delaySeconds = 10) // see "Get the result of each sale"
}

override fun noTransactionsToForward() = Unit
```

Also give the merchant a "Send stored sales" button. Show it only when sales are stored.

What your app gets when it sends the stored sales:

| Case | Events |
|---|---|
| Nothing is stored | `noTransactionsToForward` |
| All the sales reach Handpoint | `transactionsToForward`, one `transactionForwarded` for each sale, then `Success` |
| The network fails during the send | `PartialSuccess` with `NETWORK_ERROR`. The sales that Handpoint received are deleted from the device. The other sales stay stored: send again |
| The device has no network | `Failed` with `NETWORK_ERROR` at once. All the sales stay stored |
| A send is already running | The SDK refuses the second call. Wait for `transactionForwardingFinished` |

`transactionForwarded` means that Handpoint received the sale. Handpoint sends it to the processor after that, a few seconds later. The processor can get the sales in a different order from the order of the card reads.

How the SDK handles each response when it sends a sale:

| Response | What the SDK does |
|---|---|
| 2xx or 409 | Deletes the sale from the device |
| 400 | Tries again, up to 5 times |
| Other 4xx | Deletes the sale from the device, with no event (known issue) |
| 5xx or network error | Stops. The sales that remain stay stored |

## Get the result of each sale {#query-transaction-status}

Ask for the status of each sent sale about 10 seconds after `transactionForwardingFinished`. Ask again for a sale that is still `IN_PROGRESS`, or when the SDK reports an error.

```kotlin
safApi.getTransactionProcessingStatus(TransactionReference(reference))

override fun safTransactionStatus(transactionReference: TransactionReference, status: SafTransactionStatus) {
    journal.update(transactionReference.value(), status)
    if (status == SafTransactionStatus.FAILED) alertMerchant(transactionReference.value())
}

override fun unexpectedSafTrasnsactionStatusError() {
    // The request failed, or Handpoint has no record of the sale. The error does not
    // give the reference: retry all the pending requests later.
}
```

| `SafTransactionStatus` | Meaning |
|---|---|
| `STORED` | The sale is on the device and was not sent. The device answers this status, also with no network |
| `IN_PROGRESS` | Handpoint received the sale. The issuer has not answered yet |
| `SUCCEEDED` | The issuer approved the sale. See the note on partial approvals below |
| `CAPTURED` | The sale is approved and captured |
| `FAILED` | The issuer declined the sale, or the authorization failed (for example a timeout). The merchant does not get the money. See [When a stored sale is declined](#when-a-stored-sale-is-declined) |
| `CANCELLED` | The sale was canceled |
| `REFUNDED` | The sale was refunded after the approval |
| `NOT_FOUND` | Handpoint has no record of the sale |

About `unexpectedSafTrasnsactionStatusError`:

- The callback does not give the reference. If your app has more than one request open, retry them all.
- The first request after the network returns can fail. Try again after a few seconds.
- If the error repeats for a sale that the device sent, Handpoint has no record of it. Contact Handpoint Integration Support with the reference.
- The SDK answers only for sales that this device stored. For any other reference, it reports the error.

:::warning A partial approval shows as `SUCCEEDED`
If the issuer approves only part of a stored sale, the status is `SUCCEEDED`, and the SDK does not give the approved amount. If the merchant accepts partial approvals, check the approved amount of each sale in the [Transaction Feed API](/back-office/transaction-feed-api): search by `transactionReference`, and compare `amount` with the amount of the sale.
:::

### Reconcile with the Transaction Feed API {#reconcile}

A stored sale appears in the Transaction Feed API only after your app sends it. The record has `storeAndForward: true`. `terminalDateTime` is the time of the card read, and `serverDateTime` is the time of the authorization.

## When a stored sale is declined {#when-a-stored-sale-is-declined}

When the issuer declines a stored sale, the merchant does not get the money. Handpoint, the processor and the issuer do not pay for it. The customer has the goods and is gone.

Common reasons for a decline:

- The account has insufficient funds.
- The card is blocked, lost or stolen.
- The processor does not support the card brand (error 4065).
- The app sent the sale too late.

Your app must:

1. Tell the merchant about every declined stored sale. Show the amount, the date and time, the masked card number and the reference.
2. Keep the declined sale in the history, with a clear status such as "Declined after storing". Do not delete it.
3. Not send the sale again. A new sale needs the card again.

The merchant then decides whether to contact the customer and ask for the payment again. To make that possible, your app can let the cashier record a phone number or an email address with a stored sale, for example over a set amount.

To reduce the risk:

- Keep the S&F limits low.
- Send the stored sales as soon as the network returns.
- Do not use S&F for high-value sales.

## Delete a stored sale {#delete-a-stored-transaction}

Deletion is the only way to cancel a stored sale before your app sends it. Handpoint keeps no record of a deleted sale. A deleted sale no longer counts toward the per-card and batch limits. After your app sends a sale, the S&F API has no void and no refund: use the online API.

```kotlin
safApi.deleteStoredTransaction(TransactionReference(reference))

override fun storedTransactionDeletedSuccessfully(transactionReference: TransactionReference) {
    journal.markDeleted(transactionReference.value())
}

override fun errorDeletingStoredTransaction(transactionReference: TransactionReference, error: TransactionDeletionFailed) {
    // NO_EXISTING_TRANSACTION: the sale is not on the device. Ask for its status to find out if it was sent.
    safApi.getTransactionProcessingStatus(transactionReference)
}
```

## List the stored sales {#list-stored-transactions}

```kotlin
safApi.getStoredTransactions()

override fun transactionsStoredList(
    transactionReferences: List<TransactionReference>,
    currency: Currency,
    totalAmount: BigInteger,      // the batch limit, despite the name
    amountProcessed: BigInteger,  // the total amount stored now, despite the name
) {
    showQueue(transactionReferences.size, amountProcessed, totalAmount, currency)
}
```

Call it after `ConnectionStatus.Connected`. Before that, the list reports GBP. When nothing is stored, both amounts are zero: keep the batch limit from an earlier call.

## Receipts {#receipt-guidance}

Your app makes the receipt of a stored sale. Do not use the receipts of the SDK for a stored sale:

- The SDK receipt of a stored sale shows `AUTHORISED_DEFERRED` as its title and an amount of 0.00 (known issue).
- The receipt URLs in `merchantReceipt` and `customerReceipt` do not work for a sale stored with no network. Handpoint never gets these receipts.

A receipt printed at the time of a stored sale must say that the payment is stored and not approved yet. It must not say "Approved". Show the amount, the date and time, the masked card number and the reference, so that the merchant can find the sale if it is declined.

## What your app must do {#required-app-behaviour}

Handpoint checks these points when it validates an S&F integration:

- [ ] Show the risk and get the acknowledgement of the merchant before S&F is turned on.
- [ ] Never show or print "Approved" for a stored sale. Show "Stored, not approved yet".
- [ ] Do not use `isSuccessfulOperation` to decide the message for a stored sale.
- [ ] Print your own receipt for a stored sale, with the amount and the reference.
- [ ] Show each refusal message as the SDK gives it. "Store and forward mode is not available" must not look like a card reader error.
- [ ] Show the stored sales: their number and their total amount.
- [ ] Send the stored sales when the network returns, and show the progress. Send again after `PartialSuccess` or `Failed`.
- [ ] Ask for the status of each sent sale, show a summary, and alert the merchant about each `FAILED` sale.
- [ ] Keep a record of each sale in the app. Compare it with `getStoredTransactions()`, `getTransactionProcessingStatus()` and the Transaction Feed API.
- [ ] Tell the merchant not to uninstall the app or clear its data while sales are stored.

## Test {#testing}

Ask Handpoint Integration Support for a test merchant with S&F turned on, and for the test amounts that make the test host decline a sale. Test these cases:

| Case | Expected result |
|---|---|
| A sale with a network | `AUTHORISED_DEFERRED`. The sale is stored, not sent |
| A sale with no network | `AUTHORISED_DEFERRED` |
| Send with no network | `Failed` with `NETWORK_ERROR`. The sales stay stored |
| Send when the network returns | `Success`, then `SUCCEEDED` for each approved sale |
| Network fails during a send | `PartialSuccess`. Send again: the other sales go |
| A decline test amount | The send succeeds, then `FAILED` |
| App restart with no network, while sales are stored | `Connected` after the offline start. The list shows the same sales |
| Each case in [Refused sales](#limits-and-validation) | Nothing is stored. Your app shows the message |
| Delete a stored sale | `storedTransactionDeletedSuccessfully`. The list no longer has it |
| Online API, then S&F API again | The stored sales are still listed |

## Known issues {#known-issues}

| Issue | Effect | What to do |
|---|---|---|
| A new configuration published between the sale and the send | The gateway refuses the sale with "Update required". The SDK reports the sale as sent and deletes it. The card is not charged, and Handpoint has no record of the sale | Send all stored sales before any change in TMS. Check each sent sale with the status and the Transaction Feed API |
| The SDK receipt of a stored sale | Title `AUTHORISED_DEFERRED`, amount 0.00 | Print your own receipt |
| An unknown reference | `unexpectedSafTrasnsactionStatusError` instead of `NOT_FOUND` | Treat a repeated error for a sent sale as "no record". Contact Handpoint |
| S&F off for the merchant | A sale gives "This terminal takes offline sales in  only." with no currency | Check for `NotConfigured` after the start, and take no S&F sales |
| A gateway 4xx other than 400 and 409 | The SDK deletes the sale with no event | Ask for the status of each sent sale |

## Common issues {#common-issues}

| Symptom | Cause |
|---|---|
| `sale()` returns `operationStarted = false` with no message | The SDK is not ready. Wait for `ConnectionStatus.Connected` |
| `NotConfigured` after the start, with "Store and forward mode is not available for this device" | S&F is off for the merchant, a change in TMS was not published, or the device moved to a merchant without S&F |
| `UpdateConfigFailed` at an offline start | Normal. The SDK uses the saved configuration. Wait for `Connected` |
| `UPDATE_FAILED_BIN_LIST` at the start | The SDK could not download the list of prepaid card ranges. Start again with a network connection |
| A sent sale has no result | Ask for its status again. If the error repeats, see [Known issues](#known-issues) |
| The device asks for a PIN | The amount is at or above the contactless CVM limit. See [PIN](#pin) |
| `unexpectedSafTrasnsactionStatusError` does not compile | The SDK spells it with "Trasnsaction". Your override must use the same spelling |

## Reference app {#demo-app}

Handpoint has a reference app for S&F on PAX, saf-client. It sends the stored sales when the merchant asks or when the network returns. Ask Handpoint Integration Support for access.
