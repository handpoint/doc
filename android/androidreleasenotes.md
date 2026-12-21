---
sidebar_position: 2
id: androidreleasenotes
---



# Release Notes

:::tip
Don’t miss any updates on our latest releases. Contact your Handpoint relationship manager to subscribe to the Handpoint Newsletter!
:::

## 7.1015.0

Includes every fix in [7.1014.1](#710141).

:::caution Breaking change: `ConverterUtil` JSON and XML helpers removed
`ConverterUtil.getModelObjectFromJSON`, `convertToJSON`, `getModelObjFromXml` and `convertToXml` are no longer in the SDK. They were never documented, but they were public, so code that calls them no longer compiles. From Kotlin, use `ConverterUtil.fromJson<T>()` and `ConverterUtil.toJson()` instead.

SDK objects are now serialized with kotlinx.serialization, and some JSON keys differ from the Kotlin property names (for example `TipConfiguration.isSkipEnabled` is `skipEnabled` in JSON). If you build SDK options from JSON with a reflection-based library such as Gson, those fields are silently dropped and keep their default values. Set them through the setters instead.
:::

**Features**

- **Level II data.** Send `taxInformation` (`taxAmount`, `taxExempt`) and `purchaseOrderNumber` on sale, MOTO sale, pre-auth capture and tip adjustment. Both come back on `TransactionResult`. The SDK adds `taxInformation.taxAmount` to the amount, so send the amount before tax. See [Level 2 purchasing data](/reference/level-2-purchasing-data).
- **Fee mitigation.** Set `options.fee` (`Fee`) to apply a surcharge, and read the outcome from `TransactionResult.fee` (`FeeResult`), with amounts in major units. Receipts print a fee line for each program, except for dual pricing. See [Fee mitigation](/reference/fee-mitigation).
- **Card read event.** `Events.CardRead.cardRead(CardReadData)` fires as soon as a card is read (chip, contactless or swipe), before the transaction goes to Handpoint. It gives the BIN, last four digits, masked PAN, card brand, entry mode and application label. See [Events](/reference/android-events-reference).
- **Gateway error code.** `TransactionResult.errorCode` carries the gateway's own error code when the gateway refuses a request, for example `"4066"` for a reversal above the original amount. Use it instead of `statusMessage` to handle a refusal in code.
- **Start without credentials (PAX).** `HapiFactory.getAsyncInterface(delegate, context, settings)` starts the SDK without `HandpointCredentials`. The SDK then loads the shared secret and the Cloud API key from the terminal's remote configuration.
- **Batch operations (experimental).** `batchClose`, `batchSummary` and `batchDetails` take a `BatchNumber`. Results arrive on `Events.CloseBatchEvent`, `Events.BatchSummaryEvent` and `Events.BatchDetailsEvent`. These methods are marked `@HapiExperimental` and may change. Availability depends on the acquirer.
- **Tip adjustment options.** A new `tipAdjustment(tipAmount, currency, originalTransactionID, TipAdjustmentOptions)` overload accepts Level II data. The result now includes the batch number.
- **TSYS receipts** show the currency symbol and the card brand, and can print the transaction counter (required for American Express).

**Improvements**

- **Cloud API (integrated mode):**
  - While an operation started on the terminal is in progress (a card prompt or keyed entry), Cloud requests are refused with error `1001` (device busy). Before, they were accepted.
  - A Cloud request delivered twice now runs only once. For example, a re-delivered pre-auth capture no longer captures twice.
  - The POS always receives a result, also when the terminal reports it is out of service while acknowledging the request.
  - When the Cloud connection can't start, the SDK keeps retrying and integrated mode recovers on its own. Before, the terminal could stay unreachable (Cloud API error `1002`) until the app was restarted.
- **Configuration updates:** a change published in TMS downloads as soon as the terminal is notified, also on terminals without a parameter template. When two downloads overlap, the newer configuration is kept.
- **Language:** card-less follow-up operations, such as a reversal, use the card language of the original transaction, or the merchant language if it had none.
- **Store and Forward:** declines have clear, translated messages that state the limit. Swiped cards are declined in Store and Forward mode. See the [Store and Forward guide](/reference/android-store-and-forward-guide).
- **Updates:** [`Hapi.update()`](androiddevicemanagement.md#update-device) now only checks for configuration updates. Firmware and software updates for PAX terminals go through PAX Store.
- **Logging:** `setLogLevel()` now takes effect on PAX terminals. The shared secret, the cardholder name and magstripe track data are no longer written to the log.
- **Other improvements:** general stability and reliability improvements.

**Bug fixes**

- **Store and Forward:**
  - Stored production sales were sent to the test service (7.1014.0 to 7.1014.2).
  - Stored transactions now carry the store-and-forward flag and are sent with duplicate check off.
  - Sales are accepted in the currency set in TMS. Before, only GBP was accepted.
- **Surcharge and tax:**
  - Surcharge is now applied on pre-auth completion and MOTO pre-auth completion.
  - `getTransactionStatus` now returns the surcharge.
  - Swipe sales and EMV tag 9F02 include the surcharge and tax.
  - Refunds handle surcharge and tax consistently.
  - `TransactionResult.surcharge` is `null` when no surcharge applies.
  - `TransactionResult.surcharge.amount` and `TransactionResult.taxAmount` are in major units (for example `3.00`). Before, they were in minor units.
- **Tips:** adjusting a tip to zero works, and `tipPercentage` no longer resets to `0` in the final result.
- **MOTO:**
  - A MOTO sale on a merchant with MOTO disabled now returns an error. Before, it stayed on "Processing".
  - The result includes the retrieval reference number and the acquirer TID.
  - An HTTP 403 response no longer causes a parsing error.
  - MOTO refund receipts no longer print placeholder tags.
- **Chip with signature:** the POS data code sent to the acquirer now reports signature verification.
- **Diners Club:** Strong Customer Authentication now prompts for the PIN.
- **CardPan:** no crash when the operation is resent after a configuration update.

**Deprecated**

- `TransactionResult.surcharge`: use `TransactionResult.fee`.
- `TransactionResult.taxAmount`: use `TransactionResult.taxInformation.taxAmount`.
- `tipAdjustment(…, options: Options)`: use the `TipAdjustmentOptions` overload.
- `UpdateEventsListener.softwareUpdateRequired` and `firmwareUpdateRequired`, `CommonSdkFactory.softwareUpdateRequired` and `firmwareUpdateRequired`, and `Events.Misc.webViewUpdate`. Firmware and software updates are handled through PAX Store.

:::caution Known issues
- **Linked refund, `saleReversal` and `refundReversal` may report `FAILED` after a lost response.** This happens when the gateway approves the operation but the response never reaches the terminal: the SDK returns `FAILED` (`TIMEOUT`) with no `transactionID` and does not check the status. This has been the case since 7.1004.0. Check the outcome before retrying. A fix is planned for 7.1016.0.
- **MOTO refund over the remaining amount.** After a partial refund, a second refund larger than what's left is correctly refused, but it leaves an automatic cancellation that keeps retrying. A fix is planned for 7.1016.0.
- **Pre-auth increase and capture** don't send `metadata` or `customerReference` to the gateway.
:::

## 7.1014.1

**Features**

Address Verification Service (AVS) support for MoTo transactions, introduced in [7.1014.0](#71140), is now also available on this release line. See [`MoToOptions.billing`](androidobjects.md#moto-options) / [`MoToOptions.enableAvsFields`](androidobjects.md#moto-options) and [`TransactionResult.addressVerification`](androidobjects.md#25) / [Address Verification](androidobjects.md#address-verification) for details.

The SDK now handles the `SecurityPolicyUpdate` cloud command. When Handpoint's platform pushes a security policy update to the device, the SDK calls `eventHandler.securityPolicyUpdate(payload)` on the registered delegate. The payload fields are `hideTabBar`, `blockSystemUI`, `brightness`, and `passwordToExit` — all nullable (absent means "leave unchanged").

**Improvements**

- `WRITE_EXTERNAL_STORAGE` and `READ_EXTERNAL_STORAGE` permissions are no longer required. The firmware/software update flow has been removed from this release line; PAX device updates are handled via PAX Store.

**Bug fixes**

- Fixed a crash during SDK initialization on PAX devices where the EMV kernel version logging (`printKernelInfo`) could run before the PAX kernel libraries finished loading, causing an `UnsatisfiedLinkError` that killed the integrator's app process on cold start. The fix ensures library loading completes before the SDK initialization listener runs, and makes kernel version logging non-fatal.
- Fixed `saleReversal` and `refundReversal` hanging indefinitely with no `endOfTransaction` callback when called as the first financial operation in a new SDK session (before any card-present transaction). The event listener required to process the reversal was only registered on the first card-present transaction, causing the request to be silently dropped. Regression introduced in 7.1011.0.
- Fixed a race condition on PAX devices where a cloud sale refused with "Device is busy" (because a local transaction was already in progress) leaked its result dispatcher. The stale dispatcher would claim the next cloud sale's approved result and post it under the refused sale's `transactionResultId`, leaving `GET /transaction-result/{id}` returning 204 for the approved sale — the cardholder is charged but the ISV application never receives a result.
- Fixed a race where `InitialisationComplete` and `UpdateConfigFinished` events could both trigger Pusher initialization at the same time, resulting in two live subscriptions on the same device channel. Every subsequent cloud operation was then delivered twice; the second delivery was rejected as "Device is busy", which caused the ISV to receive no result for a transaction that completed on the device.
- Fixed a case where a transaction result was not delivered via the Cloud API when the transaction's metadata contained characters unsupported by the gateway's metadata field.
- The `autoSelectVisaDebitAid` terminal configuration parameter now also applies to Mastercard US debit (A0000000042203): when a chip card presents both a Mastercard US debit application and another Mastercard application, the SDK applies the same exclusion logic it already used for Visa US debit.

## 7.1014.0
**BREAKING CHANGE:**

Starting with this version, the SDK requires [core library desugaring](androidintegrationguide.md#8) to be enabled in your app's Gradle configuration. At Handpoint we want to keep backwards compatibility with older Android APIs (the SDK still supports Android 5.1.1 / API level 22 and up) while starting to use new, modern Java APIs internally — enabling desugaring lets us do both at the same time.

Add the following to your app module's `build.gradle`:

```groovy
android {
    compileOptions {
        coreLibraryDesugaringEnabled true
    }
}

dependencies {
    coreLibraryDesugaring 'com.android.tools:desugar_jdk_libs:2.1.5'
}
```

**Features**

Added support for Address Verification Service (AVS) checks on MoTo transactions. You can now pass the cardholder's billing details via [`MoToOptions.billing`](androidobjects.md#moto-options), or set [`MoToOptions.enableAvsFields`](androidobjects.md#moto-options) to have the MoTo Dialog collect them from the cardholder instead. See the [Billing](androidobjects.md#billing) object for details. The result of the check performed by the acquirer is returned on [`TransactionResult.addressVerification`](androidobjects.md#25), see the [Address Verification](androidobjects.md#address-verification) object.

## 7.1013.0

**New Features**

- Duplicate-Check support is now available for MoTo Sale operations, preventing double-charges when a sale is retried after a network or connectivity issue.
- Deferred Tokenization is now supported in the Android SDK, allowing integrators to tokenize a card used in a previous sale, refund, pre-authorization capture, MoTo sale or MoTo refund at a later point using the transaction's GUID. See the [REST API 2.26.0 Deferred Tokenization](pathname:///restapi/restreleasenotes) endpoint for the corresponding gateway operation.

**Improvements**

- Contactless (NFC) reading performance has been improved: the NFC reader is no longer reinitialised on every polling cycle, resulting in faster and more reliable tap detection, including quick taps.
- MoTo Sale transactions that return an UNDEFINED result can now recover the approved result via the Get Transaction Status service. Previously, MoTo Sale did not include a `transactionReference`, making status recovery impossible.

**Bug fixes**

- Fixed: Card entry type now correctly reports `CHIPFAILMAGSTRIPE` instead of `TOKENIZATION` when a chip card falls back to magnetic stripe.

## 7.1012.3
**Features**

Payments libraries have been updated to comply with latest TSYS requirements

**Bug fixes**

- Fixed an issue where, if a forced reversal failed, the system reported the reversal result instead of the original transaction result, which should always be returned.
- Fixed error due emvData was included in request when magstripe fallback and duplicate check enabled
- Amount in preauthorization reversals was not consistent with sale reversals     
- Include transactionReference in the transaction result object for MoTo failed / UNDEFINED operations

## 7.1011.0
**New Features**

- PAX A6630 model is supported now
- MOTO sales can now be performed by using a token
- MOTO partial reversals are now supported
- The Get Transaction Status service is used now also in MOTO operations

**Improvements**

- Some duplicate events scenarios have been addressed
- Some minor visual issues have been addressed

## 7.1010.8
**Fixes**

- Minor fix in payments flow to improve error handling

## 7.1010.7
**Fixes**

- Deprecated coroutines APIs have been removed to improve compatibility for integrators


## 7.1010.6
**Features**:

- `Partial Voids` (also known as Partial Reversals) are now supported for *TSYS US* acquirer. Please see [Handling Partial Voids with TSYS US](https://handpoint.atlassian.net/wiki/spaces/PD/pages/5210701825/Handling+Partial+Voids+with+TSYS+US) for further information on this.

- Support for PAX A3700 reader has been added

**Fixes**

- Processing misalignment between SDK and Gateway has been fixed


## 7.1010.5
**Features**:

A new `cardPresent` flag is supported in Integrated mode, which comes from our [REST API](/restapi/restintroduction) or its related Cloud clients [JavaScript SDK](/javascript/javascriptintroduction) and [Windows SDK](/windows/windowsintroduction). This new flag allows to indicate the payments flow that a Reversal operation will imply an actual present card. Please see [Handling card present reversals with Elavon acquirers](https://handpoint.atlassian.net/wiki/spaces/PD/pages/5104533505/Handling+card+present+reversals+with+Elavon+acquirers) for further information on the purpose of this flag.


## 7.1010.3
**Fixes**:

Some timeout-ed authorization requests in the reader were still reaching the gateway. This was causing double charges.


## 7.1010.2
**Fixes**:

Network stability has been improved


## 7.1010.1
**Features**:

"Cash" and "Other" transaction types now have a Transaction ID

**Fixes**:

- A scenario where double charges could happen has been fixed

- The customer receipt now is fully in the card's language (when the language tag is available)

- Some Fiserv and Elavon certification issues have been addressed


## 7.1009.5
**Features**:

We're excited to announce the latest update to our Android SDK, featuring support of ***Tokenized Payments Operations***, as well as supporting a new PAX card readers model: **IM25**. This new Tokenized Payments Operations feature is an expansion of our former Tokenize and Modify feature, fully replacing and complementing it.

**Tokenized Payments Operations** enable merchants to securely capture a customer's card information (without storing the raw card details) and use that token to immediately perform a payment-related operation. This streamlines loyalty flows, subscriptions, refunds, or reversals while keeping card data safe and PCI-compliant.

Thanks to our new Tokenize Payments Operations feature, integrators can now first tokenize card, and right after this, apply their own bussiness logic before resuming the operation to decide how the final operation will be according to customer's loyalty points, current discount policy, or some other particular use cases.

There are two main modes for how this works, depending on integration needs: Standalone or Cloud.

- [Standalone Tokenized Payments Operations](androidtransactions.md#standalone-tokenized-payments-operations). In this mode, Android SDK integrators can directly use the methods this SDK offers in the app they are building on top of it, to implement their loyalty, subscriptions or related uses logic.

- [Cloud Tokenized Payments Operations](androidtransactions.md#cloud-tokenized-payments-operations). In this mode, Tokenized Payments Operations methods and flows of the Android SDK are commanded via our Cloud clients, which can be either [REST API](/restapi/restintroduction), [JavaScript SDK](/javascript/javascriptintroduction) or [Windows SDK](/windows/windowsintroduction). This allows to execute all operations programmatically, offering seamless integration with their existing workflows.


**Fixes**:

- Several EMV certification issues have been addressed

- Transaction Result was not being delivered in some cases. Now it is working properly in all use cases.

- Refunds and Reversals didn't include the transactionReference field. This has been fixed.


## 7.1008.6
**Fixes**:

- Some translations have been corrected, as well as error messages from our Gateway


## 7.1008.4
**Fixes**:

- Several minor stability issues have been fixed 


## 7.1008.3
**Features**:

- In account type selection, the order is first "Credit" and then "Debit" now.

**Fixes**:

- An issue with the remove card event has been addressed


## 7.1008.1
**Fixes**:

- Several certification issues have been addressed


## 7.1008.0
**Features**:

- Brightness level control is offered as a public method now

- Internal payments libraries of PAX devices have been updated

**Fixes**:

- Some EMV related issues have been solved

- Volume controls were accessible during payment signature screen in some use cases where the shouldn't


## 7.1006.3
**Fixes**:

- Signature was missing in receipts in some use cases


## 7.1006.2
**Fixes**:

- Several minor stability issues have been fixed 


## 7.1006.1
**Fixes**:

- Fix for language selection menu (only for Interac cards)


## 7.1006.0
**Features**:

- Now just "CARD" in shown in receipts when the card brand is not in the language library

**Fixes**:

- Tokenize and Modify: A second "remove card" was being displayed after providing phone number

- Some EMV related issues have been solved


## 7.1005.4
**Fixes**:

- The RRN was missing in the ReceiptDataKeeper object 


## 7.1005.3
**Fixes**:

- Several minor stability issues have been fixed 


## 7.1005.2
**Fixes**:

- Operations with 0 amount and/or tip supported

- Receipt uploaded event's behavior has been fixed

- Transactions corrections

- Minor fixes in tokenization


## 7.1005.1
**Fixes**:

- Several minor stability issues have been fixed


## 7.1005.0
**Features**:

- Speed improvements: We're excited to announce the release of Handpoint Android SDK version **7.1005.0**, focused on delivering significant improvements in transaction processing speeds. This update empowers your app to handle transactions quicker and more efficiently, enhancing the overall user experience for your customers.

- Enhanced Cloud Mode Performance: Cloud initialization will now be faster, leading to quicker overall transaction processing. Cloud transactions will benefit from these optimizations as well.

:::caution
**Cloud Mode** users: There might be a short delay in accessing your receipt after a transaction is completed in Cloud Mode. While the transaction itself will process successfully, the receipt URL you receive might return a 404 error message for a few seconds after the transaction finishes.
:::

## 7.1004.2
**Features**:

Automatic Refunds. These new methods empowers users to seamlessly process refunds without the need for any physical card or card details.

- [Automatic Refund](androidtransactions.md#automatic-refund), users can effortlessly initiate a refund transaction without requiring the cardholder to dip, tap, or swipe their card.  Users only need to pass the Original Transaction ID (GUID) to the Automatic Refund function. The system will automatically process the refund, and the refunded amount will mirror the original sale amount, simplifying the entire refund process.


- [Automatic Partial Refunds](androidtransactions.md#automatic-partial-refund). This operation allows you to PARTIALLY refund a card automatically without requiring the cardholder to dip/tap/swipe his card. In its simplest form you only have to pass the amount, currency and the Original Transaction ID (GUID).


 By eliminating the need for physical card involvement, Automatic Refund streamlines the refund process, saving time for both merchants and customers. This efficiency boost enhances overall transaction management, contributing to a more seamless and customer-centric experience.


**Fixes**:

- Inconsistency when formatting currencies using Slovenian as the locale.


## 7.1004.1
**Features**:

We're excited to announce the latest update to our Android SDK, featuring support of Mastercard MoneySend fields for money remittance merchants. In order to use this functionality, we provide you with an object called [Money Remittance Options](androidobjects.md#money-remittance-options) which must be sent for all Mastercard transactions.

The supported operations are Sale, Sale & Tokenize, Refund, Linked Refunds, Reversals, MoTo Sale, MoTo Refund. For Linked Refunds and Reversals, Money Remittance fields should be taken from the original Sale/MoTo/Refund when using the field `originalTransactionID`.

***Please note**: Money Remittance is available only for some acquirers and geographies. Please check with your Handpoint relationship manager about the availability of this functionality for your merchants.

## 7.1004.0
**Features**:

We are introducing a new transaction type called [Pre-Authorization](androidtransactions.md#pre-auth). A pre-authorization charge, also known as a pre-auth or authorization hold, is a temporary hold placed on a customer's payment card. It's used to verify that the account is valid and has sufficient funds to cover a pending transaction, without actually debiting the cardholder's account upfront. 

A pre-authorized transaction can be increased or decreased ([Pre-Auth Increase](androidtransactions.md#pre-auth-increasedecrease)), for example if a tab was opened and the consumer is adding new orders going above the initial pre-authorized amount.  

A pre-authorized transaction can be captured ([Pre-Auth Capture](androidtransactions.md#pre-auth-capture)) to actually debit the cardholder's account. Depending on the merchant category code, the capture needs to happen between 7 and 31 days after the original pre-authorization. If not captured the funds will be automatically released by the issuing bank. 

A pre-authorized transaction can be fully released ([Pre-Auth Reversal](androidtransactions.md#pre-authcapture-reversal)), for example when renting a car, the pre-auth reversal allows the merchant to release the funds if the car was not damaged

We are also introducing the [Tokenize And Modify](androidtransactions.md#tokenize-and-modify) operation. A tokenize and modify operation allows you to start a financial operation for an initial amount, tokenize the card being dipped/tapped/swiped and modify the amount before the transaction is sent for processing. This feature allows you to bring your own loyalty engine and apply for example an instant discount at the point of sale for loyal customers.  


## 7.1002.0
**Features**:

We are introducing a new feature called [Get Transaction Status](androiddevicemanagement.md#getTransactionStatus). This new feature allows you to query the Handpoint Gateway for the status of a transaction at any given time. For example, in case of an app crash, timeout, or connection problem, you are now able to use the [transaction reference](androidobjects.md#OperationStartResult) returned at the start of a financial operation to get the status of a transaction in real time. You can use this feature to track the progress of your payments and troubleshoot any issues that may arise. This feature is available for all payment methods and currencies.

- Cloud integrations: A new parameter called `transactionReference` has been added to the [transactionStarted](androideventlisteners.md#transactionStarted) method. This means that when implementing this method in a class, you need to update the method signature to include the new parameter.

Added Estonian language 🇪🇪


## 7.1001.0
**Features**:

 We are introducing a new feature called [Transaction Metadata](androidobjects.md#metadata). This new feature helps the customer to persist and echo back some data that belongs to the customer business domain at transaction time. The Transaction Metadata is sent in the request and echoed back in the response from the gateway. In addition, customers will be able to use the Transaction Metadata to search matching transactions from our Transaction Feed API.*****

The Transaction Metadata feature will be available when the Handpoint Android SDK **v7.1001.0** or higher is used. 

***Please note**: Transactions will be available in TXN Feed API only if the request has reached the gateway.

- German language support.
- Support for PAX A800 devices.

**Fixes**:
- Bug related to automatic printing.
- Log improvements.

## 7.0.2

**Features**:
- Norwegian and Italian language support.

**Fixes**:
- Card reader capabilities identification.
- Kiosk mode management.
- Log improvements for support purposes.

## 7.0.1
 
- Removed the `Events.Required` interface and divided it into [3 different interfaces](androidmigrationguide.md#1-new-integration-interfaces)
- All [financial operations](androidmigrationguide.md#3) will now be returning an [OperationStartResult](androidobjects.md#operation-start-result) object instead of a boolean to indicate that the operation was successfully sent to the payment terminal.
- Introducing a new feature called **duplicate payment check**. 
- The `deviceCapabilities` event has been renamed to `supportedCardBrands`
- For more information please check our [migration guide](androidmigrationguide.md).

## 6.7.4

- `customerReference` correctly populated when card is removed in the middle of a transaction
- MOTO: Correct handling of expired access and refresh tokens
- CLOUD: Channel connection/subscription handling

## 6.7.3

**Fixes**:
- MOTO: Linked Refund only with GUID.
- Correctly populated transaction result the `originalEFTTransactionID` on Linked Refunds.
- Correctly populated on transaction result amounts on "Already reversed" operations.
- Crashes identified in the field.


## 6.7.2

**Fixes**:
- MOTO: Retry token and configuration download if missing for MoTo transactions
- CLOUD: device status moving terminals between merchants.
- CLOUD: REST-API transaction result delivery.
- `requestedAmount` field in Transaction Result correctly populated.


## 6.7.0

**Features**
- A35 support added
- Swedish language support
- Field customerReference added to TransactionResult

**Fixes**:
- Cloud client shows "Unable to process your request" while the request reach the device
- Contactless card tokenization fixed
- CVM fixed in receipts for MOTO transactions
- Amount fields are now populated in case of FAILURE and DECLINE
- Interact/AMEX certification fixes
- Fix minor issues and app crashes

## 6.6.7
**Fixes**:
- SCA scenarios on PAX A80
- CLOUD: receipt printing
- Deadman mechanism for not completed trx. App dies in the middle of a trx, will be auto cancelled in the restart

## 6.6.3

**Fixes**:
- DATECS: Stop reconnection loop on api.disconnect()

## 6.6.0

**Features**:
 - MoTo (Mail Order Telephone Order)

**Fixes**:
 - CLOUD: Connection stability.
 - AID parsing for Discover cards.
 - PIN input on physical keyboards.


## 6.5.0

**Features**:
 - Card brand display: 2 new events deviceCapabilities (supportedCardBrands) and readCard to show the supported card brands and card used during a transaction respectively.
 - Update webview for devices that do not support co-branding.

**Fixes**:
 - Correct handling of stopCurrentTransaction operation result for cloud operations.
 - Pin bypass for contactless transactions.
 - Automatic reconnection logic for android Datecs devices.

## 6.4.1

**Fixes**:
- Automatic Cancellation parameters.



## 6.4.0

**Features**:
- Populate operation timeout on CLOUD operations.
- Max attempts on Cancellation retries.
- Generic screen to show text messages.

**Fixes**:
- Base amount handling in TipDialog
- Cancellation service max retry window
- Verification method on transaction result object
- Correct population of MessageReasonCode
- Error message multi-language translation
- Cardholder name for contact operations
- Amount presentation in transactions report
- Analytics and Cloud services stability moving terminals between merchants

**Refactor**:

- Deprecated jcenter repository
- Improved structure of cryptography module
- Legacy code removal

## 6.3.0

 **Features**:

- Print Report v2.
- PAXA80 physical keyboard full support.
- Deadman mechanism for not completed trx.
- Addition of customer reference on transaction result for cancelled of timed out trx

**Fixes**:

- Certification scenarios.
- Unification of sdk dialogs styles.
- Card reading during tokenizations.
- Contactless light thread handling.
- Xml parsing.
- Printing html using uncommon characters.
- Monospace font for printing.
- SCA cases on contact.
- PAX A80 Pin bypass handling.
- Receipts for partial approvals.
- Correct message on empty config update.

 **Refactor**:

- Internal Emv Classes to improve performance.
***

## 6.2.2

**Fixes**:

- Compatibility issues with Android 11 devices.
- CLOUD: Improved logic to wake up device and start trx during device sleep mode.
***

## 6.2.1

**Fixes**:

- Improved bluetooth connection logic (Datecs)
***



## 6.2.0

**Features**:

- New Tip Dialog.
- Multi-mid Phase 2.
- Physical Keyboard PAX-A80.
- Visa debit US app selection.
- cardHolderName filed in Transaction Result object

**Fixes**:

- Temporarily block during consecutive operations (Datecs devices).
- Translations.
- Compatibility with Android 11.
***


## 6.1.1   

**Fixes**:

- Translations
***



## 6.1.0

**Features**:

- End of the day report.
- New printing framework.
- Transaction limit exceeds event.
- Multi-language in Status and End of Transaction → Transaction Result new fields: multiLanguageStatusMessages and multiLanguageErrorMessages.
- Support for MerchantAuth and Bypass options for Cloud + REST-API.

**Fixes**:

- Receipt adjustments for mobile wallets.
- Receipt adjustments for empty tags.
- Fields in TransactionResult.
- Contactless lights after card reading error.
- REST-API ACK.
- Translations
- Error handling prior connecting to device
