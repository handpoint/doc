---
# Android SDK — PAX on-device path skill

Use this path when your Android application runs **directly on the PAX terminal**. The SDK communicates with the Handpoint Payments App on the same terminal.

Also load your acquirer skill: `acquirers/{acquirer}.md`

Full object/enum reference: https://developer.handpoint.com/reference/android-objects-reference
Full events interface reference: https://developer.handpoint.com/reference/android-events-reference

## Gradle setup

```kotlin
// app/build.gradle.kts
dependencies {
    implementation("com.handpoint.api:sdk:VERSION") {
        exclude(group = "com.handpoint.api", module = "paymentsdk")
    }
    implementation("com.handpoint.api:paymentsdk:VERSION")
}
```

Both lines must use the IDENTICAL version string. RC builds (e.g. `7.1014.0-RC.72-SNAPSHOT`) for development; stable builds (e.g. `7.1012.3`) for production PAXStore. Add Nexus repo to `settings.gradle.kts` — credentials from Handpoint support.

Latest stable version: https://developer.handpoint.com/release-notes/release-notes

## Initialization

```kotlin
class MainActivity : AppCompatActivity(), Events.SmartposRequired {
    // Use Events.SmartposRequired for PAX on-device.
    // Use Events.MposRequired for HiLite BT path.
    // Use Events.PosRequired to support both in one delegate.

    private lateinit var hapi: Hapi

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // HandpointCredentials is a Java class — use positional args, not named args
        val credentials = HandpointCredentials(
            "0102030405060708091011121314151617181920212223242526272829303132",  // sharedSecret
            "YOUR_CLOUD_API_KEY"  // required for MOTO and getTransactionStatus(); omit for card-present only
        )
        val settings = com.handpoint.api.Settings().apply {
            automaticReconnection = true
        }
        hapi = HapiFactory.getAsyncInterface(this, this, credentials, settings)
        // SDK 7.1015.0+ on PAX: credentials are optional. HapiFactory.getAsyncInterface(this, this, settings)
        // takes the shared secret and Cloud API key of the merchant the terminal is assigned to in TMS.
        // Then watch StatusInfo.Status.MerchantChanged: a TMS reassignment moves payments to the new merchant.
        // REQUIRED in SDK 7.1014.0+: explicitly register delegate BEFORE connect()
        hapi.registerEventsDelegate(this)
        val device = Device("PAX A920", "localhost", "", ConnectionMethod.ANDROID_PAYMENT)
        hapi.connect(device)
    }

    // Fires when any card-present operation completes (sale, refund, reversal, pre-auth, etc.)
    override fun endOfTransaction(result: TransactionResult, device: Device) {
        val status = result.finStatus           // FinancialStatus enum
        val txId   = result.transactionID       // store — needed for reversal/refund
        val token  = result.cardToken           // present if tokenization enabled
    }

    // Fires when hapi.getTransactionStatus() returns (UNDEFINED recovery)
    override fun transactionResultReady(result: TransactionResult, device: Device) { }

    // SDK status callback — wait for InitialisationComplete before starting transactions
    override fun currentTransactionStatus(statusInfo: StatusInfo, device: Device) {
        if (statusInfo.status == StatusInfo.Status.InitialisationComplete) {
            // Safe to call hapi.sale() and other financial operations now
        }
    }

    override fun connectionStatusChanged(status: ConnectionStatus, device: Device) { }

    // Optional interfaces — add to this class and re-register:
    // Events.Log — onMessageLogged(level, message) + deviceLogsReady(logs, device)
    // Events.ReceiptEvent — receiptIsReady(guid, merchantReceipt, customerReceipt) ~1.5s after EOT
    // Events.ReceiptUploadingEvent — receiptsUploaded(guid, merchantUrl, customerUrl) ~4-8s after EOT
    // Events.MessageHandling — showMessage(msg, dismissible, duration) / hideMessage(msg)
    // Events.SignatureRequired — signatureRequired(request, device); call hapi.signatureResult(true)
    //                            PAX ignores signatureResult(); safe to implement for HiLite compat
    // Events.CardBrandDisplay — supportedCardBrands(list) + readCard(usedCard)
}
```

## Sale

```kotlin
// All amounts in MINOR UNITS (BigInteger): 1000 = $10.00
val result = hapi.sale(BigInteger("1000"), Currency.USD) ?: return
if (!result.operationStarted) return  // SDK rejected — check result.errorMessage
val ref = result.transactionReference ?: return  // persist to durable storage immediately
// Result arrives in endOfTransaction — store result.transactionID (for reversal/refund)
// result.transactionReference (for getTransactionStatus() recovery)

// With options
val options = SaleOptions().apply {
    customerReference = "ORDER-123"
    tipConfiguration = TipConfiguration().apply {
        tipPercentages = listOf(10, 15, 20)
        isEnterAmountEnabled = true
        isSkipEnabled = true
        footer = "Thank you!"
    }
    pinBypass = false        // true = show PIN screen but allow skip (chip-enforced cards ignore)
    checkDuplicates = true   // false = disable duplicate payment check
}
hapi.sale(BigInteger("1000"), Currency.USD, options)
```

## Sale and tokenize

```kotlin
// Returns cardToken in result.cardToken alongside the normal sale result
hapi.sale(BigInteger("1000"), Currency.USD, SaleAndTokenizeOptions())
```

## Tokenize card only (no charge)

```kotlin
// No financial transaction — card is read and tokenized only
// Result: result.finStatus == PROCESSED, result.cardToken populated
hapi.tokenizeCard()
```

## Refund

```kotlin
// Linked refund — pass original transactionID
hapi.refund(BigInteger("1000"), Currency.USD, "transactionID-from-sale", RefundOptions())

// Unlinked refund (requires acquirer enablement — card interaction required)
hapi.refund(BigInteger("1000"), Currency.USD, RefundOptions())

// Automatic full refund — no card interaction, no amount needed
hapi.automaticRefund("transactionID-from-sale")
// Result: result.type == MOTO_REFUND, result.finStatus == AUTHORISED
```

## Reversal

```kotlin
// Sale reversal (saleReversal) — cancels a sale before settlement
// Use result.transactionID from the original sale (NOT transactionReference)
hapi.saleReversal(BigInteger("1000"), Currency.USD, "transactionID-from-sale")

// Refund reversal — cancels a previously issued refund
hapi.refundReversal(BigInteger("1000"), Currency.USD, "transactionID-from-refund")
```

## Pre-authorization (EPI, emerchantpay, Paystrax)

```kotlin
// Create pre-auth — holds funds on the card
hapi.preAuthorization(BigInteger("1000"), Currency.USD)

// Capture — completes the pre-auth (can capture different amount than held)
hapi.preAuthorizationCapture(BigInteger("1000"), Currency.USD, "transactionID-from-preauth")

// Capture with Level II data (@HapiExperimental, SDK 7.1015.0+ — pending release) — PreAuthorizationCaptureOptions,
// not the deprecated Options overload. Needs @OptIn(HapiExperimental::class) on the enclosing declaration,
// or the compiler emits a warning.
hapi.preAuthorizationCapture(BigInteger("1000"), Currency.USD, "transactionID-from-preauth", PreAuthorizationCaptureOptions().apply {
    taxInformation = TaxInformation(BigInteger("100"), false)
    purchaseOrderNumber = "PO4711" // required alongside taxInformation; alphanumeric only
})

// Increase — raises the held amount before capture
hapi.preAuthorizationIncrease(BigInteger("200"), Currency.USD, "transactionID-from-preauth")

// Reversal — cancels an uncaptured pre-auth (no card interaction)
hapi.preAuthorizationReversal("transactionID-from-preauth")
// Partial release (acquirer-dependent):
hapi.preAuthorizationReversal(BigInteger("500"), Currency.USD, "transactionID-from-preauth")
```

## Tip adjustment (EPI only — post-sale)

```kotlin
// Returns Boolean directly (not OperationStartResult) — but it DOES still fire endOfTransaction:
// TipAdjustmentResponseCallback builds a TransactionResult (taxInformation included, when sent) and
// delivers it via EventHandler.endOfTransaction, same as other financial operations.
val accepted: Boolean = hapi.tipAdjustment(BigInteger("200"), Currency.USD, "transactionID-from-sale")
// true = the request started (not the approval); false = it did not start.
// The outcome (AUTHORISED, DECLINED or FAILED) arrives in endOfTransaction.

// With Level II tax data (@HapiExperimental, SDK 7.1015.0+ — pending release) — TipAdjustmentOptions has
// taxInformation only, no purchaseOrderNumber field. Needs @OptIn(HapiExperimental::class) on the
// enclosing declaration, or the compiler emits a warning.
hapi.tipAdjustment(BigInteger("200"), Currency.USD, "transactionID-from-sale", TipAdjustmentOptions().apply {
    taxInformation = TaxInformation(BigInteger("50"), false)
})
```

Do not call for emerchantpay / Paystrax — include tip in SaleOptions.tipConfiguration at sale time.

## Batch close, summary and details (experimental, SDK 7.1015.0+)

Only for acquirers whose Functionalities page lists Batch Operations (currently EPI and TSYS, through the Cloud API). EmerchantPay and Paystrax settle automatically: do not call. There is no `endOfDay()` method in the Android SDK.

```kotlin
@OptIn(HapiExperimental::class)
fun closeBatch(batchNumber: String) {
    // batchNumber comes from TransactionResult.batchNumber
    hapi.batchClose(BatchNumber(batchNumber))   // true = queued; the outcome arrives on Events.CloseBatchEvent
}

// Implement on your delegate and register it:
// Events.CloseBatchEvent    — batchClosedSuccessfully() / errorClosingBatch(batchNumber, BatchError)
// Events.BatchSummaryEvent  — batchSummaryRetrievedSuccessfully(BatchSummary) / errorRetrievingBatchSummary(batchNumber, BatchRetrievalError)
// Events.BatchDetailsEvent  — batchDetailsRetrievedSuccessfully(BatchDetails) / errorRetrievingBatchDetails(batchNumber, BatchRetrievalError)
```

- `BatchSummary.netAmount` is in major units; `BatchTransactionInfo.amount` is in minor units.
- `batchDetails` returns only the first page (up to 5 most recent transactions) in 7.1015.0.
- After `errorClosingBatch`, the batch may still have closed: check `batchStatus` with `batchDetails` before retrying.
- Full reference: https://developer.handpoint.com/reference/android-events-reference#batch-events

## Remote sale / MOTO (EPI, emerchantpay, Paystrax — on-terminal)

```kotlin
// Basic MOTO sale — cardholder keys card details on the terminal keypad
val options = MoToOptions()
hapi.motoSale(BigInteger("1000"), Currency.USD, options)

// With channel and tokenization
val options = MoToOptions().apply {
    channel = MoToChannel.TO    // TO = telephone order, MO = mail order
    tokenize = true             // also tokenize the card
}

// With Level II data (@HapiExperimental, SDK 7.1015.0+ — pending release) — MoToSaleOptions (extends MoToOptions),
// not the deprecated MoToOptions overload. Needs @OptIn(HapiExperimental::class) on the enclosing declaration,
// or the compiler emits a warning.
hapi.motoSale(BigInteger("1000"), Currency.USD, MoToSaleOptions().apply {
    taxInformation = TaxInformation(BigInteger("100"), false)
    purchaseOrderNumber = "PO4711" // required alongside taxInformation; alphanumeric only
})

// MOTO refund (linked)
hapi.motoRefund(BigInteger("1000"), Currency.USD, "transactionID-from-moto-sale", MoToOptions())

// MOTO reversal
hapi.motoReversal("transactionID-from-moto-sale")

// MOTO pre-authorization (note: lowercase 'a' — motoPreauthorization, not motoPreAuthorization)
hapi.motoPreauthorization(BigInteger("1000"), Currency.USD, MoToOptions())
```

Requires MOTO enablement on the merchant account. Requires `cloudApiKey` in `HandpointCredentials`.
Load `optional/back-office.md` for back-office (card token) remote sale.

## Money remittance (emerchantpay)

```kotlin
hapi.moneyRemittance(BigInteger("1000"), Currency.EUR, MoneyRemittanceOptions())
```

## Fee mitigation (EPI only — SDK 7.1015.0+)

Surcharge, admin fee and dual pricing travel in one `Fee` object. Set it on `SaleOptions` or
`MoToOptions`, and on the pre-authorization and capture options. From 7.1016.0 the pre-authorization amount includes the fee and the tax; earlier versions drop a fee set on a pre-authorization.

```kotlin
val options = SaleOptions().apply {
    fee = Fee(
        amount            = BigInteger("300"),  // the fee without tax, minor units
        mitigationProgram = FeeMitigationProgram.SURCHARGE,
        taxOnFee          = BigInteger("60")    // part of the tax amount, not of amount
    )
}
hapi.sale(BigInteger("10000"), Currency.USD, options)   // pass the BASE amount

override fun endOfTransaction(result: TransactionResult, device: Device) {
    val fee = result.fee ?: return          // null when no fee was sent
    if (fee.applied) { /* print a fee line */ } else { /* fee.reason says why */ }
}
```

- **Pass the base amount to the operation.** The SDK adds `fee.amount` and the tax amount to it. Never pre-add them.
- **Breaking change in 7.1014.5:** a magstripe (swipe) sale adds the surcharge and the tax to `amount`, as chip and contactless do (`fee.amount` too from 7.1015.0). Before 7.1014.5 a swipe added only the tip. An integration that pre-adds the fee or the tax on a swipe now charges them twice.
- Amount per operation: sale, sale and tokenize, MOTO sale = base amount (SDK adds tip, fee, tax; MOTO has no tip). Pre-authorization = base amount, the SDK adds the fee and the tax (7.1016.0+). Pre-authorization increase = no fee and no tax. Pre-authorization capture = base amount, the SDK adds the fee and the tax (7.1016.0+). Refund and MOTO refund = the refund total; set no `fee` and no tax. Reversal = the full amount of the original transaction (base + tip + fee + tax); the SDK uses it for an automatic reversal. Tip adjustment = the tip only. Table: https://developer.handpoint.com/reference/fee-mitigation#amount-table
- **`taxOnFee` is part of the tax amount, not of `amount`.** Include it in `taxInformation.taxAmount`.
- Total = base + tip + tax on the base + `taxOnFee` + `fee.amount`. The gateway never calculates a percentage, a tax or a rounding. On a debit or prepaid card it removes `fee.amount` and `fee.taxOnFee`.
- **Planned:** `feeCalculation` (never sent to the gateway) will choose what the percentage applies to. Today the application calculates `fee.amount` and `fee.taxOnFee` and sends them, and the SDK calculates no fee. The values: `FEE_ON_BASE`, `FEE_ON_BASE_TAX`, `FEE_ON_BASE_TIP`, `FEE_ON_BASE_TIP_TAX`, `FEE_ON_BASE_TAXED_FEE`, `FEE_ON_BASE_TIP_TAXED_FEE`. `_TAX` puts the tax inside the base of the fee. `_TAXED_FEE` taxes the fee (`taxOnFee`). The tip is never taxed. `feeCalculation` will replace `surchargeApplyToTax` and `surchargeApplyToTip`.
- Dual pricing only: `fee.paymentPath` is `ANY_CARD` (default), `DEBIT_AS_CASH` (send the cash price, no fee) or `CREDIT`. A card of the wrong type is declined with `FEE_CARD_TYPE_MISMATCH`.
- A request that carries a fee goes to the acquirer with partial approval not allowed.
- From 7.1016.0, a pre-authorization and its capture carry the fee for a surcharge and an admin fee. The pre-authorization amount includes the fee and the tax (pass the base amount; no tip). Earlier versions drop the fee on a pre-authorization. The deprecated `surchargeAmount` and `taxAmount` are not applied to a pre-authorization. **Breaking change in 7.1016.0:** the capture adds the fee and the tax (also the deprecated `surchargeAmount`/`taxAmount`) to the captured amount; pass the base amount, no tip. Before 7.1016.0 the SDK captured the amount as given, so an integration that pre-adds the fee or the tax on a capture now charges them twice. The capture total never exceeds the authorized amount; increase the hold first if it would. Increase, decrease, tip adjustment, refund and card verification carry no fee.
- A `fee` with no `amount` is refused with error `4273` `FEE_AMOUNT_MISSING` (coming soon, GW-877: today the gateway drops the fee and the transaction continues). Send no `fee` object when no fee applies. A cash discount `fee` on a card, or a dual pricing `fee` on a pre-authorization capture, is refused with error `4272`.
- A tip is allowed with every program, including dual pricing. When `feeCalculation` is built, a `_TIP` value will put it in the base of the fee. Until then, your application decides the base.
- Level II (`@HapiExperimental`, SDK 7.1015.0+ — pending release; needs `@OptIn(HapiExperimental::class)` or expect a compiler warning): `taxInformation`/`purchaseOrderNumber` are NOT on the base `Options` class — only `SaleOptions`/`SaleAndTokenizeOptions`, `MoToSaleOptions`, and `PreAuthorizationCaptureOptions` have both fields; `TipAdjustmentOptions` has `taxInformation` only (no `purchaseOrderNumber`). Set `taxInformation = TaxInformation(taxAmount: BigInteger /*minor units, 0 if taxExempt*/, taxExempt: Boolean)` on one of those classes. **`purchaseOrderNumber` is required whenever `taxInformation` is set, must be alphanumeric only** (no hyphens, spaces, or punctuation), **and must be 25 characters or fewer** — always set both together and follow these rules. Read back `result.taxInformation` / `result.purchaseOrderNumber` (both nullable; null = not sent/returned). `Options.taxAmount` and `result.taxAmount` are deprecated — use `taxInformation.taxAmount` (note: `result.taxAmount` is `BigDecimal` major units, `taxInformation.taxAmount` is `BigInteger` minor units — type and unit both change).
- Request amounts are minor units (`BigInteger`). `result.fee` amounts are major units
  (`BigDecimal`). The other result amounts (`totalAmount`, `tipAmount`, `taxInformation.taxAmount`)
  are minor units. Only the deprecated `result.taxAmount` and `result.surcharge.amount` are major
  units too (from 7.1015.0; minor units in 7.1014.x).
- Wire values of `mitigationProgram`: `surcharge`, `adminFee`, `cashDiscount`, `dualPricing`.
- `FeeResult.reason`: `APPLIED`, `NOT_ELIGIBLE_DEBIT`, `NOT_ELIGIBLE_PREPAID`,
  `PROGRAM_NOT_ENABLED`, `PROGRAM_NOT_SUPPORTED`, `UNKNOWN`. Only the first two occur today.
- `Options.surchargeAmount` and `result.surcharge` are deprecated and still work. Never set both
  `fee` and `surchargeAmount` with different amounts — the gateway returns error `4268`.
- Dual pricing: the customer sees a cash price and a higher card price. Your application applies the merchant's rule to the cash price. The gateway receives the difference as a fee and applies it when the conditions of the program are met. Only an applied surcharge prints a fee line. Admin fee and dual pricing print none: their fee is included in the amount line, so the receipt lines add up to the total.

## finStatus values

| Value | Meaning | Action |
|---|---|---|
| `FinancialStatus.AUTHORISED` | Authorized. Edge case: if card was removed mid-chip-processing, the SDK may send an automatic reversal and a subsequent `endOfTransaction` with `DECLINED` may arrive — always wait for `endOfTransaction` rather than acting on intermediate status. | Store `transactionID`, fulfil order |
| `FinancialStatus.DECLINED` | Declined | Do not retry same card |
| `FinancialStatus.CANCELLED` | Cardholder canceled | Allow retry |
| `FinancialStatus.FAILED` | Terminal error | Check `statusMessage` |
| `FinancialStatus.UNDEFINED` | No result — do not retry | Query feed for recovery |
| `FinancialStatus.PARTIAL_APPROVAL` | Partial amount approved (US only) | Fulfil at `totalAmount`; prompt for remaining balance or send reversal |
| `FinancialStatus.PROCESSED` | Non-financial operation completed | Treat as success |
| `FinancialStatus.REFUNDED` | Transaction refunded | Record refund |
| `FinancialStatus.CAPTURED` | Pre-authorization captured | Record capture |

## PAX on-device vs HiLite BT — key differences

| | PAX on-device (this skill) | HiLite BT (`paths/android-hilite.md`) |
|---|---|---|
| `HapiFactory.getHapiInstance(ctx)` | No extra args | Add `ConnectionMethod.BLUETOOTH` |
| `hapi.startMonitoring()` | Not needed | Required |
| `deviceDiscoveryFinished` | Unused | Handle to get `Device` reference |
| `hapi.sale(amount, currency, opts)` | ✅ | Pass `device` as 4th argument |
| Pre-authorization | ✅ | ❌ Not supported on HiLite |
| Remote sale on-terminal | ✅ | ❌ No manual entry keypad |

## Logging

Logging is required for integration validation. Use `android.util.Log` throughout.

### Set SDK log level

```kotlin
// Call before the first transaction — levels: None, Info, Warning, Full, Debug
hapi.setLogLevel(LogLevel.Debug)
```

### Log every operation before sending

```kotlin
Log.d("HandpointSDK", "sale: amount=$amount currency=$currency ref=$customerReference")
hapi.sale(amount, currency, options)
```

Apply the same pattern for refund, reversal, pre-authorization, etc.

### Log all SDK callbacks

```kotlin
// Main result callback — fires for all financial operations (sale, refund, reversal, pre-auth, etc.)
override fun endOfTransaction(result: TransactionResult, device: Device) {
    Log.d("HandpointSDK",
        "endOfTransaction | " +
        "finStatus=${result.finStatus} " +
        "txId=${result.transactionID} " +
        "amount=${result.amount} " +
        "currency=${result.currency} " +
        "card=${result.maskedCardNumber} " +
        "scheme=${result.cardSchemeName} " +
        "ref=${result.customerReference} " +
        "transactionRef=${result.transactionReference} " +
        "error=${result.errorMessage} " +
        "device=${device.name}"
    )
}

// Recovery callback — fires when hapi.getTransactionStatus() completes
override fun transactionResultReady(result: TransactionResult, device: Device) {
    Log.d("HandpointSDK", "transactionResultReady (recovery) | finStatus=${result.finStatus} txId=${result.transactionID}")
}

```

### Minimum fields to capture per result

| Field | Why |
|---|---|
| `finStatus` | Outcome — must be `AUTHORISED` to fulfil order |
| `transactionID` | Required for reversal and refund |
| `amount` | Actual authorized amount in minor units |
| `currency` | Currency |
| `maskedCardNumber` | Cardholder match for recovery |
| `cardSchemeName` | Visa / Mastercard / Amex / etc. |
| `customerReference` | Links to your order |
| `transactionReference` | Returned by the gateway in the result — store for `hapi.getTransactionStatus()` `UNDEFINED` recovery. Applies to all original operations: sale, pre-authorization, unlinked refund |
| `errorMessage` | Non-empty on `DECLINED` or `FAILED` |
| `device.name` / `device.serialNumber` | Terminal that processed the transaction |

## Partial approval — ISV requirements (US only)

`PARTIAL_APPROVAL` is **enabled by default**. Every US integration will receive it in production. You must handle it.

**Option 1 — Accept partial approvals** (required for specific MCCs — consult acquirer):
- Fulfil at `totalAmount`. Prompt cardholder for remaining `dueAmount` via a second tender.

**Option 2 — Do not support partial approvals**:
1. Call `hapi.saleReversal(result.authorisedAmount, currency, result.transactionID)` using `totalAmount` (the authorized amount — **never** `requestedAmount`).
2. Display "Insufficient funds — transaction canceled" or equivalent.
3. Log **both** transactions: the `PARTIAL_APPROVAL` sale and the reversal. Both receipts must be accessible.
4. Prompt for an alternative payment method.

Self-validation test: trigger amount `BigInteger("3757")`. Required for Handpoint certification.

## Common agent mistakes

| Mistake | Correct behaviour |
|---|---|
| Sending amounts in major units (`BigDecimal("37.57")`) | Always minor units: `BigInteger("3757")` — `BigInteger("1000")` = $10.00 / £10.00 |
| Acting on `endOfTransaction` with `UNDEFINED` before running recovery | `UNDEFINED` means unknown outcome — never show a payment result; run `getTransactionStatus` recovery first |
| Calling `hapi.sale()` before `InitialisationComplete` | Gate ALL financial operations behind the `InitialisationComplete` status event |
| Not persisting `transactionReference` before calling `hapi.sale()` | Persist the transaction reference to DB **before** the call — if the app crashes after the card is charged, it is your only way to recover |
| Reversing `requestedAmount` on a partial approval | Reverse `totalAmount` (what was authorized), never `requestedAmount` |
| Using `FinancialStatus.UNDEFINED` comparison on older SDK builds | Some SDK builds don't have `UNDEFINED` as a named constant — use `.toString() == "UNDEFINED"` instead |
| Adding the fee to the amount passed to `hapi.sale()` | Pass the base amount — the SDK adds `fee.amount` itself, so pre-adding it double-charges the fee |
| Setting `fee` on a pre-authorization before 7.1016.0 | Earlier versions drop it. From 7.1016.0 the pre-authorization amount includes the fee and the tax; never pre-add them to the amount |
| Treating `fee.applied == false` as a failure | The transaction succeeded; the gateway removed the fee. Print no fee line and settle the total that the result carries |

## Device management

```kotlin
// Connection
hapi.connect(device)          // connect or reconnect
hapi.disconnect()             // cleanly disconnect

// Transaction control
hapi.stopCurrentTransaction() // cancel in-progress operation; fires UserCancelled then CANCELLED
hapi.getTransactionStatus("transactionReference")  // UNDEFINED recovery; result in transactionResultReady()

// Printing
hapi.printReceipt(receiptHtmlOrUrl)  // prints HTML or a hosted receipt URL; returns Boolean

// Terminal management
hapi.update()                // check for and apply terminal software/config updates
hapi.setLogLevel(LogLevel.Info)  // call after InitialisationComplete
hapi.getDeviceLogs()         // fetch terminal logs; fires deviceLogsReady on Events.Log implementor
hapi.getPairedDevices(ConnectionMethod.BLUETOOTH)  // list paired BT terminals
hapi.searchDevices(ConnectionMethod.BLUETOOTH)     // discover BT terminals; fires deviceDiscoveryFinished
hapi.getTransactionsReport(ReportConfiguration(...))  // fetch transactions report
hapi.setLocale(SupportedLocales.en_US)             // set SDK UI locale
```

## Key types

| Type | Package | Description |
|---|---|---|
| `OperationStartResult` | `com.handpoint.api.shared` | Returned by every financial op. Check `operationStarted`; persist `transactionReference`. |
| `TransactionResult` | `com.handpoint.api.shared` | Full result in `endOfTransaction`. See transaction-result-object reference. |
| `StatusInfo` | `com.handpoint.api.shared` | Mid-transaction updates + InitialisationComplete. |
| `DeviceStatus` | `com.handpoint.api.shared` | Terminal state snapshot (battery, app version, serial). |
| `SaleOptions` | `com.handpoint.api.shared.options` | Options for sale/saleAndTokenize. Has Level II fields (`@HapiExperimental`). |
| `MoToOptions` | `com.handpoint.api.shared.options` | Options for MOTO operations. |
| `MoToSaleOptions` | `com.handpoint.api.shared.options` | Extends `MoToOptions`; adds Level II fields (`@HapiExperimental`) for `motoSale()`. |
| `PreAuthorizationCaptureOptions` | `com.handpoint.api.shared.options` | Options for `preAuthorizationCapture()` with Level II fields (`@HapiExperimental`). |
| `TipAdjustmentOptions` | `com.handpoint.api.shared.options` | Options for `tipAdjustment()` with `taxInformation` only (`@HapiExperimental`, no `purchaseOrderNumber`). |
| `TipConfiguration` | `com.handpoint.api.shared` | On-device tip prompt config. |
| `MerchantAuth` | `com.handpoint.api.shared.agreements` | Multi-MID credential override. |
| `Metadata` | `com.handpoint.api.shared` | Custom key-value data echoed in result. |

Full reference: https://developer.handpoint.com/reference/android-objects-reference

## See also

- Acquirer constraints: load `acquirers/{acquirer}.md`
- Android SDK setup reference: https://developer.handpoint.com/reference/android-sdk-setup
- Android objects reference: https://developer.handpoint.com/reference/android-objects-reference
- Android events reference: https://developer.handpoint.com/reference/android-events-reference
- Integration walkthrough (recovery, logging): https://developer.handpoint.com/reference/android-integration-walkthrough
- Transaction result object: https://developer.handpoint.com/reference/transaction-result-object
- Fee mitigation: https://developer.handpoint.com/reference/fee-mitigation
- Fee mitigation use cases: https://developer.handpoint.com/reference/fee-mitigation-use-cases
- Authentication: https://developer.handpoint.com/reference/authentication
- Release notes: https://developer.handpoint.com/release-notes/release-notes
