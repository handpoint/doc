---
title: Store and forward — Android SDK
sidebar_position: 8
description: Take chip and contactless sales on a PAX device when it cannot reach the Handpoint gateway, and send them later. A stored sale is not approved, and the merchant carries the risk of a decline.
---

# Store and forward — Android SDK

Store and forward (S&F) lets an app on a PAX device take a chip or contactless sale when the device cannot reach the Handpoint gateway. The SDK stores the sale on the device. When the network returns, your app sends the stored sales to Handpoint. The card issuer then approves or declines each sale.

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
| Merchants who accept that some stored sales can be declined | Sales that need a refund, a pre-authorization or a tip adjustment at the same time. S&F takes sales only |

## Availability {#availability}

- S&F is available in the Android SDK on PAX devices only. The Cloud API, HiLite, the Handpoint Payments App and the other SDKs do not have it.
- Use Android SDK 7.1015.0 or later. The minimum is 7.1014.4.

:::warning Versions before 7.1014.4
Before 7.1014.3, the SDK sent stored sales to the staging service, also in production (SDKS-448). Before 7.1014.4, the SDK did not mark stored sales as S&F, and it ignored `checkDuplicates = false` (SDKS-450, SDKS-454). Do not use these versions with S&F.
:::

The processor of the acquirer must support S&F. The gateway checks the processor and the card brand only when your app sends the sale.

| Processor | Acquirers, for example | Card brands | Status |
|---|---|---|---|
| Omnipay | emerchantpay, Paystrax | Visa, Mastercard, Maestro, Diners | Supported |
| TSYS | Paysafe, EPI | Visa, Mastercard | Not supported yet |
| Other processors | — | — | Not supported |

If the processor does not support S&F, the gateway refuses the sale with error 4064. If it does not support the card brand, the gateway refuses the sale with error 4065. In both cases the customer has already left, so the merchant carries the loss. Before you go live, ask Handpoint Integration Support to confirm that the acquirer of the merchant supports S&F.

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

The limits are in minor units: 5000 is 50.00. After a change, Handpoint publishes the terminals of the merchant. The device gets the new configuration the next time that your app starts the S&F API with a network connection.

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
Handpoint gateway → processor → card issuer, which approves or declines
    │
    ▼
safApi.getTransactionProcessingStatus(reference)   SUCCEEDED, FAILED, ...
```

- In S&F mode, the SDK stores every sale, also when the device has a network.
- Each sale ends with one `endOfTransaction`. No second `endOfTransaction` comes after your app sends the sale. Your app asks for the result with `getTransactionProcessingStatus`.
- The SDK deletes a sale from the device after it sends the sale. Keep your own record of each sale.
- The stored sales are in the data of your app. If someone uninstalls the app or clears its data, the stored sales are lost, and the merchant does not get the money.

## Integration {#setup}

### 1. Add the SDK {#gradle-dependency}

S&F uses the same SDK as a PAX integration. See [Android SDK setup](/reference/android-sdk-setup) for the Gradle configuration.

### 2. Implement the event interfaces {#implement-the-required-event-interfaces}

```kotlin
class SafSdk :
    Events.SmartposRequired,                    // endOfTransaction, connectionStatusChanged, currentTransactionStatus
    Events.SignatureRequired,                   // signatureRequired
    Events.StoredTransactionsForwardingStatus,  // noTransactionsToForward, transactionsToForward, transactionForwarded, transactionForwardingFinished
    Events.StoredTransactionsEvent,             // transactionsStoredList
    Events.DeleteStoredTransactionEvent,        // storedTransactionDeletedSuccessfully, errorDeletingStoredTransaction
    Events.GetSafTransactionStatusEvent,        // safTransactionStatus, unexpectedSafTrasnsactionStatusError
    Events.Log                                  // onMessageLogged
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

Wait for `ConnectionStatus.Connected` in `connectionStatusChanged` before your app takes a sale or lists the stored sales. At the start, the SDK loads the configuration and the list of prepaid card ranges. If the saved configuration has S&F off, the SDK reports `SAF_IS_NOT_ALLOWED`, and the device is not ready.

### 4. Use one API at a time {#which-api}

The factory sets the mode for the whole app process. The last factory call wins.

- Use the S&F API only while the device has no network, or while sales are still stored.
- Use the online API at other times. If the S&F API stays on, it stores sales that could go online, and it refuses sales over the S&F limits.

To change the API:

1. Call `stop()` on the API that runs now.
2. Wait for `ConnectionStatus.Disconnected`.
3. Call the other factory, and do not use the old instance again.

## Take a sale {#saf-sale}

:::danger Always set `checkDuplicates = false`
The gateway runs the duplicate check when your app sends the sale, possibly hours after the card was read. If it flags the sale as a duplicate, it declines the sale, and no customer is there to confirm it. Send `SaleOptions(checkDuplicates = false)` with every S&F sale.
:::

```kotlin
fun safSale(amountMinorUnits: Long) {
    val start = safApi.sale(BigInteger.valueOf(amountMinorUnits), Currency.EUR, SaleOptions(checkDuplicates = false))
    if (!start.operationStarted) {
        // Nothing was stored. For example: SAF_TRANSACTION_LIMIT_EXCEEDED.
        showError(start.errorMessage)
        return
    }
    journal.add(start.transactionReference, amountMinorUnits)
}

override fun endOfTransaction(result: TransactionResult, device: Device) {
    when (result.finStatus) {
        FinancialStatus.AUTHORISED_DEFERRED -> {
            // Stored on the device. The issuer has not seen it: do not show "Approved".
            journal.markStored(result.transactionReference)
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

:::warning Do not use `isSuccessfulOperation` for a stored sale
`FinancialStatus.isSuccessfulOperation` is `true` for `AUTHORISED_DEFERRED`. If your app uses it to show "Approved", it shows a stored sale as approved. Test for `AUTHORISED_DEFERRED` first.
:::

### Refused sales {#limits-and-validation}

In these cases the SDK does not store the sale, and the card is not charged. The code is in `statusMessage`, or in `errorMessage` of the `OperationStartResult`.

| Code | When the SDK checks | Meaning |
|---|---|---|
| `SAF_TRANSACTION_LIMIT_EXCEEDED` | Before the card read. `sale()` returns `operationStarted = false` | The amount is over the per-sale limit. The SDK checks the base amount, before tip, surcharge and tax. An amount equal to the limit is accepted |
| `SAF_CURRENCY_NOT_ACCEPTED` | Before the card read | The currency is not the S&F currency of the device |
| `SAF_SWIPE_NOT_ALLOWED` | At the card read | The card was swiped. S&F accepts chip and contactless only, also after a chip fallback |
| `SAF_CARD_LIMIT_EXCEEDED` | After the card read | The stored sales of this card would go over the per-card limit. A mobile wallet and the physical card count as two cards |
| `SAF_BATCH_LIMIT_EXCEEDED` | After the card read | All the stored sales would go over the batch limit. This total includes tip, surcharge and tax |
| `EXPIRED_CARD` | After the card read | The card is expired |
| `PREPAID_CARD` | After the card read | S&F does not accept prepaid cards |

Give each code its own message for the merchant.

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
        is ForwardingTransactionStatus.Failed -> scheduleRetry() // NETWORK_ERROR: the sales that remain stay stored
    }
    journal.sentReferences().forEach { safApi.getTransactionProcessingStatus(TransactionReference(it)) }
}

override fun noTransactionsToForward() = Unit
```

Also give the merchant a "Send stored sales" button. Show it only when sales are stored.

How the SDK handles each response when it sends a sale:

| Response | What the SDK does |
|---|---|
| 2xx or 409 | Deletes the sale from the device |
| 400 | Tries again, up to 5 times |
| Other 4xx | Deletes the sale from the device, with no event. This is a known issue. Check the status of each sale |
| 5xx or network error | Stops. The sales that remain stay stored |

## Get the result of each sale {#query-transaction-status}

```kotlin
safApi.getTransactionProcessingStatus(TransactionReference(reference))

override fun safTransactionStatus(transactionReference: TransactionReference, status: SafTransactionStatus) {
    journal.update(transactionReference.value(), status)
    if (status == SafTransactionStatus.FAILED) alertMerchant(transactionReference.value())
}

override fun unexpectedSafTrasnsactionStatusError() {
    // The status request failed. Try again later.
}
```

| `SafTransactionStatus` | Meaning |
|---|---|
| `STORED` | The sale is on the device and was not sent. The device answers this status, also with no network |
| `IN_PROGRESS` | Handpoint received the sale. The issuer has not answered yet |
| `SUCCEEDED` | The issuer approved the sale |
| `CAPTURED` | The sale is approved and captured |
| `FAILED` | The issuer declined the sale, or it failed. The merchant does not get the money. See [When a stored sale is declined](#when-a-stored-sale-is-declined) |
| `CANCELLED` | The sale was canceled |
| `REFUNDED` | The sale was refunded after the approval |
| `NOT_FOUND` | Handpoint never received the sale. If the sale is also not on the device, the card was not charged |

All the statuses except `STORED` come from Handpoint, so they need a network connection.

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

Deletion is the only way to cancel a stored sale before your app sends it. Handpoint keeps no record of a deleted sale. After your app sends a sale, the S&F API has no void and no refund: use the online API.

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

## What your app must do {#required-app-behaviour}

Handpoint checks these points when it validates an S&F integration:

- [ ] Show the risk and get the acknowledgement of the merchant before S&F is turned on.
- [ ] Never show or print "Approved" for a stored sale. Show "Stored, not approved yet".
- [ ] Do not use `isSuccessfulOperation` to decide the message for a stored sale.
- [ ] Give each refusal code its own message. `SAF_IS_NOT_ALLOWED` must not look like a card reader error.
- [ ] Show the stored sales: their number and their total amount.
- [ ] Send the stored sales when the network returns, and show the progress.
- [ ] Ask for the status of each sent sale, show a summary, and alert the merchant about each `FAILED` sale.
- [ ] Keep a record of each sale in the app. Compare it with `getStoredTransactions()` and `getTransactionProcessingStatus()`.
- [ ] Tell the merchant not to uninstall the app or clear its data while sales are stored.

### Receipts {#receipt-guidance}

Your app prints the receipt. A receipt printed at the time of a stored sale must say that the payment is stored and not approved yet. It must not say "Approved". Show the amount, the date and time, and the reference, so that the merchant can find the sale if it is declined.

## Test {#testing}

Ask Handpoint Integration Support for a DEMO merchant with S&F turned on. Test these cases:

- A stored sale with no network, then sending it when the network returns.
- Each refusal code in [Refused sales](#limits-and-validation).
- A declined stored sale, and the alert to the merchant.
- An app restart while sales are stored.

## Common issues {#common-issues}

| Symptom | Cause |
|---|---|
| `sale()` returns `operationStarted = false` with no message | The SDK is not ready. Wait for `ConnectionStatus.Connected` |
| `SAF_IS_NOT_ALLOWED` at the start, and the device is not ready | The saved configuration has S&F off. A change in TMS was not published, the device moved to a merchant without S&F, or one of the three S&F settings is off |
| `UPDATE_FAILED_BIN_LIST` at the start | The SDK could not download the list of prepaid card ranges. Start again with a network connection |
| A sale left the queue but has no result | The gateway answered with a 4xx, and the SDK deleted the sale. Ask for its status. `NOT_FOUND` means that Handpoint never received it |
| `unexpectedSafTrasnsactionStatusError` does not compile | The SDK spells it with "Trasnsaction". Your override must use the same spelling |

## Reference app {#demo-app}

Handpoint has a reference app for S&F on PAX, saf-client. It sends the stored sales when the merchant asks or when the network returns. Ask Handpoint Integration Support for access.
