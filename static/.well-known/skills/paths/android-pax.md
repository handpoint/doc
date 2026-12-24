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

Both lines must use the IDENTICAL version string. RC builds (e.g. `7.1015.0-RC.112`) for development; stable builds (e.g. `7.1015.0`) for production PAXStore. This skill describes SDK 7.1015.0. Add Nexus repo to `settings.gradle.kts` — credentials from Handpoint support.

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

        // Use positional args. The shared secret is converted to uppercase by the SDK.
        val credentials = HandpointCredentials(
            "0102030405060708091011121314151617181920212223242526272829303132",  // sharedSecret
            "YOUR_CLOUD_API_KEY"  // required for MOTO and getTransactionStatus(); omit for card-present only
        )
        val settings = com.handpoint.api.Settings().apply {
            automaticReconnection = true
        }
        hapi = HapiFactory.getAsyncInterface(this, this, credentials, settings)
        // SDK 7.1015.0+ credential-less alternative (PAX only): the shared secret and Cloud API key
        // are loaded from the terminal's remote configuration once it connects.
        // hapi = HapiFactory.getAsyncInterface(this, this, settings)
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
        when (statusInfo.status) {
            StatusInfo.Status.InitialisationComplete -> { /* safe to call hapi.sale() etc. now */ }
            // SDK 7.1015.0+: the terminal was moved to another merchant in TMS. The transaction in
            // flight ends FAILED. If you initialised with a shared secret, later operations are
            // refused until you re-initialise with the new merchant's credentials. Credential-less
            // init follows the new merchant automatically.
            StatusInfo.Status.MerchantChanged -> { /* re-initialise the SDK */ }
            else -> {}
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
    // Events.CardRead (SDK 7.1015.0+) — cardRead(CardReadData) as soon as a chip, contactless or
    //   swiped card is read, before the transaction goes online. CardReadData: bin (first 8 digits,
    //   or 6 for a card number shorter than 16 digits), lastFourDigits, maskedPan, cardBrand,
    //   entryMode (CHIP/CONTACTLESS/MAGSTRIPE), applicationLabel, aid. Never the full card number.
    // Events.CardBrandDisplay — supportedCardBrands(list) + readCard(usedCard)
    //   (readCard is deprecated in 7.1015.0 — use Events.CardRead; still sent)
}
```

## Sale

```kotlin
// All request amounts in MINOR UNITS (BigInteger): 1000 = $10.00
// SDK 7.1015.0+: pass the BASE amount. The SDK charges base + tip + fee + tax
// (fee = options.fee, tax = taxInformation.taxAmount; see "Fee mitigation" below).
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

Refunds (all `refund` overloads, `motoRefund`, `automaticRefund`) do not start when the options set
`surchargeAmount`, `fee`, `taxAmount` or `taxInformation`, even with a zero value (SDK 7.1015.0+):
`operationStarted = false` and a FAILED `endOfTransaction` with *"Refunds do not accept surcharge or
tax amounts: send the refund total as the amount"*. Send the refund total as the amount.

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

SDK 7.1015.0+: `preAuthorization` (and `motoPreauthorization`) sends the base amount (plus tip) only —
no surcharge, fee, tax or Level II data. Set those on the capture. The `preAuthorizationCapture`
amount is sent **as given**, so it must already include the fee and the tax.

```kotlin
// Create pre-auth — holds funds on the card (base amount only)
hapi.preAuthorization(BigInteger("10000"), Currency.USD)

// Capture — completes the pre-auth (can capture different amount than held)
hapi.preAuthorizationCapture(BigInteger("10000"), Currency.USD, "transactionID-from-preauth")

// Capture with a fee: hold 100.00, capture 103.00 (amount already includes the fee)
hapi.preAuthorizationCapture(BigInteger("10300"), Currency.USD, "transactionID-from-preauth",
    PreAuthorizationCaptureOptions().apply {
        fee = Fee(BigInteger("300"), FeeMitigationProgram.SURCHARGE)
    })

// Capture with Level II data (@HapiExperimental) — use PreAuthorizationCaptureOptions,
// not the deprecated Options overload. Needs @OptIn(HapiExperimental::class) on the enclosing
// declaration, or the compiler emits a warning. Amount already includes the 1.00 tax.
hapi.preAuthorizationCapture(BigInteger("1100"), Currency.USD, "transactionID-from-preauth", PreAuthorizationCaptureOptions().apply {
    taxInformation = TaxInformation(BigInteger("100"), false)
    purchaseOrderNumber = "PO4711" // required alongside taxInformation; alphanumeric only, max 25 chars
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
// Returns Boolean directly (not OperationStartResult) — but the outcome still arrives in
// endOfTransaction (taxInformation included, when sent), like other financial operations.
// A tip adjustment to zero (removing a tip) is accepted.
val accepted: Boolean = hapi.tipAdjustment(BigInteger("200"), Currency.USD, "transactionID-from-sale")
// true = the request started (not the approval); false = it did not start.
// The outcome (AUTHORISED, DECLINED or FAILED) arrives in endOfTransaction.

// With Level II tax data (@HapiExperimental, SDK 7.1015.0+) — TipAdjustmentOptions has
// taxInformation only, no purchaseOrderNumber field. The (…, Options) overload is deprecated.
// Needs @OptIn(HapiExperimental::class) on the enclosing declaration, or the compiler emits a warning.
hapi.tipAdjustment(BigInteger("200"), Currency.USD, "transactionID-from-sale", TipAdjustmentOptions().apply {
    taxInformation = TaxInformation(BigInteger("50"), false)
})
```

Do not call for emerchantpay / Paystrax — include tip in SaleOptions.tipConfiguration at sale time.

## Batch operations (experimental, SDK 7.1015.0+)

`batchClose`, `batchSummary` and `batchDetails` are `@HapiExperimental`: annotate the caller with
`@OptIn(HapiExperimental::class)`; the API may change. There is no `endOfDay()` method. The call
returns `true` when the request was accepted; the outcome arrives on a registered delegate.

```kotlin
@OptIn(HapiExperimental::class)
fun closeBatch(hapi: Hapi) {
    hapi.registerEventsDelegate(object : Events.CloseBatchEvent {
        override fun batchClosedSuccessfully() { /* closed */ }
        override fun errorClosingBatch(batchNumber: String, error: BatchError) { /* BATCH_DOES_NOT_EXIST, CLOSE_BATCH_FAILED, CLOSE_BATCH_UNDEFINED_STATUS */ }
    })
    hapi.batchClose(BatchNumber("42"))
}
// Events.BatchSummaryEvent: batchSummaryRetrievedSuccessfully(BatchSummary: transactionsCount, netAmount)
//   / errorRetrievingBatchSummary(batchNumber, BatchRetrievalError)  — from hapi.batchSummary(BatchNumber(..))
// Events.BatchDetailsEvent: batchDetailsRetrievedSuccessfully(BatchDetails: batchStatus OPEN/CLOSED, transactions)
//   / errorRetrievingBatchDetails(batchNumber, BatchRetrievalError)  — from hapi.batchDetails(BatchNumber(..))
// BatchRetrievalError: BATCH_DOES_NOT_EXIST, UNKNOWN_ERROR
```

- Only for acquirers whose Functionalities page lists Batch Operations (check your acquirer skill). EmerchantPay and Paystrax settle automatically: do not call.
- `BatchNumber` comes from `TransactionResult.batchNumber`.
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

// With Level II data (@HapiExperimental) — MoToSaleOptions (extends MoToOptions), not the
// deprecated motoSale(…, MoToOptions) overload. Needs @OptIn(HapiExperimental::class) on the
// enclosing declaration, or the compiler emits a warning. Pass the BASE amount: charges 11.00.
hapi.motoSale(BigInteger("1000"), Currency.USD, MoToSaleOptions().apply {
    taxInformation = TaxInformation(BigInteger("100"), false)
    purchaseOrderNumber = "PO4711" // required alongside taxInformation; alphanumeric only, max 25 chars
})

// MOTO refund (linked) — refund total as amount; no fee/surcharge/tax in options
hapi.motoRefund(BigInteger("1000"), Currency.USD, "transactionID-from-moto-sale", MoToOptions())

// MOTO reversal
hapi.motoReversal("transactionID-from-moto-sale")

// MOTO pre-authorization (note: lowercase 'a' — motoPreauthorization, not motoPreAuthorization)
// Sends the base amount only — no fee, surcharge, tax or Level II data
hapi.motoPreauthorization(BigInteger("1000"), Currency.USD, MoToOptions())
```

Requires MOTO enablement on the merchant account. Requires `cloudApiKey` in `HandpointCredentials` (or credential-less init, which loads it from the terminal configuration).
Results include `rrn`, `tid` and `mid`; `receiptIsReady` fires; a gateway decline ends `DECLINED` with the issuer response code (SDK 7.1015.0+).
A keyed operation started without a foreground activity is refused before it starts.
Load `optional/back-office.md` for back-office (card token) remote sale.

## Money remittance (emerchantpay)

There is no `moneyRemittance()` method — pass `MoneyRemittanceOptions` on a sale:

```kotlin
hapi.sale(BigInteger("1000"), Currency.EUR, SaleOptions(
    moneyRemittanceOptions = MoneyRemittanceOptions(fullName = "Jane Doe", countryCode = CountryCode.ESP)
))
```

## Fee mitigation (EPI only — SDK 7.1015.0+)

Surcharge, admin fee and dual pricing travel in one `Fee` object. Set it on `SaleOptions` or
`MoToOptions`. Today (7.1016.0) the SDK drops a fee set on a pre-authorization, so set it on the capture. After SDKS-519 (wave 3 of PRODUCT-26), the pre-authorization carries the fee.

```kotlin
val options = SaleOptions().apply {
    fee = Fee(
        amount            = BigInteger("300"),  // the fee without tax, minor units
        mitigationProgram = FeeMitigationProgram.SURCHARGE,
        taxOnFee          = BigInteger("60")    // part of the tax amount, not of amount
    )
}

override fun endOfTransaction(result: TransactionResult, device: Device) {
    val fee = result.fee ?: return          // FeeResult, null when no fee was sent
    if (fee.applied) { /* fee.amount is BigDecimal major units, e.g. 3.00 */ } else { /* fee.reason / fee.reasonDetail say why */ }
}
```

- **Pass the base amount to the operation.** The SDK adds `fee.amount` and the tax amount to it. Never pre-add them.
- **`taxOnFee` is part of the tax amount, not of `amount`.** Include it in `taxInformation.taxAmount`.
- Total = base + tip + tax on the base + `taxOnFee` + `fee.amount`. The gateway never calculates a percentage, a tax or a rounding. On a debit or prepaid card it removes `fee.amount` and `fee.taxOnFee`.
- **Planned:** `feeCalculation` (never sent to the gateway) will choose what the percentage applies to. Today the application calculates `fee.amount` and `fee.taxOnFee` and sends them, and the SDK calculates no fee. The values: `FEE_ON_BASE`, `FEE_ON_BASE_TAX`, `FEE_ON_BASE_TIP`, `FEE_ON_BASE_TIP_TAX`, `FEE_ON_BASE_TAXED_FEE`, `FEE_ON_BASE_TIP_TAXED_FEE`. `_TAX` puts the tax inside the base of the fee. `_TAXED_FEE` taxes the fee (`taxOnFee`). The tip is never taxed. `feeCalculation` will replace `surchargeApplyToTax` and `surchargeApplyToTip`.
- Dual pricing only: `fee.paymentPath` is `ANY_CARD` (default), `DEBIT_AS_CASH` (send the cash price, no fee) or `CREDIT`. A card of the wrong type is declined with `FEE_CARD_TYPE_MISMATCH`.
- A request that carries a fee goes to the acquirer with partial approval not allowed.
- Today (7.1016.0) the SDK drops the fee on a pre-authorization. After SDKS-519 (wave 3 of PRODUCT-26), a pre-authorization and its capture carry the fee for a surcharge and an admin fee. The capture total never exceeds the authorized amount; increase the hold first if it would. Increase, decrease, tip adjustment, refund and card verification carry no fee.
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

## Store and Forward declines (SDK 7.1015.0+)

Offline sales declined by the SDK (Store and Forward API from `HapiFactory.getStoreAndForwardPaymentsApi(...)`)
end FAILED with a translated `errorMessage` that states the limit as an amount: over the per-sale limit, card
limit reached, terminal limit reached (forward the stored sales, then retry), wrong currency, or a swiped card
(every swipe, incl. fallback, ends FAILED; insert or tap). Show `errorMessage` to the merchant. Guide: https://developer.handpoint.com/reference/android-store-and-forward-guide

## finStatus values

| Value | Meaning | Action |
|---|---|---|
| `FinancialStatus.AUTHORISED` | Approved. Always act on `endOfTransaction`, never on intermediate status: the SDK can send a forced reversal (declined partial approval, card decline at the second generate AC, canceled signature) | Store `transactionID`, fulfil order |
| `FinancialStatus.DECLINED` | Declined | Do not retry same card |
| `FinancialStatus.CANCELLED` | Cardholder canceled | Allow retry |
| `FinancialStatus.FAILED` | Terminal error, or refused before start | Check `errorMessage` / `statusMessage`; `result.errorCode` (7.1015.0+) holds the gateway error code (e.g. `"4066"`) when the gateway refused the request |
| `FinancialStatus.UNDEFINED` | No result — do not retry. SDK 7.1015.0+: also when a forced reversal fails without a response (`statusMessage` `TRANSACTION_STATUS_SERVICE_NOT_AVAILABLE`) — the original transaction may still be approved | Keep pending; recover with `getTransactionStatus(transactionReference)` |
| `FinancialStatus.PARTIAL_APPROVAL` | Partial amount approved (US only) | Fulfil at `totalAmount`; prompt for remaining balance or send reversal |
| `FinancialStatus.PROCESSED` | Non-financial operation completed | Treat as success |
| `FinancialStatus.REFUNDED` | Transaction refunded | Record refund |
| `FinancialStatus.CAPTURED` | Pre-authorization captured | Record capture |

## PAX on-device vs HiLite BT — key differences

| | PAX on-device (this skill) | HiLite BT (`paths/android-hilite.md`) |
|---|---|---|
| Delegate | `Events.SmartposRequired` | `Events.MposRequired` (adds `deviceDiscoveryFinished`, `signatureRequired`) |
| Device | `Device(..., ConnectionMethod.ANDROID_PAYMENT)` | `ConnectionMethod.BLUETOOTH`; `searchDevices()` / `getPairedDevices()` |
| Credential-less init | ✅ | ❌ — always pass `HandpointCredentials` |
| Pre-auth, Remote sale (MOTO) | ✅ | ❌ |
| Fee, Level II, amount composition | ✅ | ❌ — amount sent to the reader as given |
| `Events.CardRead`, batch API, `MerchantChanged`, Store and Forward | ✅ | ❌ |
| `hapi.update()` | Refreshes the configuration only | Asks the reader to run its own update |

## Logging

Logging is required for integration validation. Use `android.util.Log` throughout.

### Set SDK log level

```kotlin
// Levels: None, Error, Info (default), Full, Debug.
// SDK 7.1015.0+: honoured in every build and works on PAX; set Debug to see debug lines.
hapi.setLogLevel(LogLevel.Debug)
```

Card numbers, expiry dates, cardholder names, address verification data and credentials are redacted from SDK logs.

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
        "amount=${result.totalAmount} " +
        "currency=${result.currency} " +
        "card=${result.maskedCardNumber} " +
        "scheme=${result.cardSchemeName} " +
        "ref=${result.customerReference} " +
        "transactionRef=${result.transactionReference} " +
        "error=${result.errorMessage} " +
        "errorCode=${result.errorCode} " +
        "fee=${result.fee} " +
        "time=${result.eFTTimestampInstant} " +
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
| `totalAmount` | Actual authorized amount in minor units (`BigInteger`) |
| `currency` | Currency |
| `maskedCardNumber` | Cardholder match for recovery |
| `cardSchemeName` | Visa / Mastercard / Amex / etc. |
| `customerReference` | Links to your order |
| `transactionReference` | Returned by the gateway in the result — store for `hapi.getTransactionStatus()` `UNDEFINED` recovery. Applies to all original operations: sale, pre-authorization, unlinked refund |
| `errorMessage` | Non-empty on `DECLINED` or `FAILED` |
| `errorCode` | Gateway error code when the gateway refused the request (7.1015.0+), else `null` |
| `eFTTimestampInstant` | Transaction time as `java.time.Instant` (7.1015.0+; `eFTTimestamp` is deprecated) |
| `device.name` / `device.serialNumber` | Terminal that processed the transaction |

## Partial approval — ISV requirements (US only)

`PARTIAL_APPROVAL` is **enabled by default**. Every US integration will receive it in production. You must handle it.

**Option 1 — Accept partial approvals** (required for specific MCCs — consult acquirer):
- Fulfil at `totalAmount`. Prompt cardholder for remaining `dueAmount` via a second tender.

**Option 2 — Do not support partial approvals**:
1. Call `hapi.saleReversal(result.totalAmount, result.currency, result.transactionID)` — `totalAmount` is the authorized amount; **never** use `requestedAmount`.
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
| Setting `fee` on a pre-authorization | Today (7.1016.0) the SDK drops it. Set it on the capture, which decides what the customer pays. SDKS-519 (wave 3 of PRODUCT-26) changes this |
| Setting surcharge, fee or tax on a refund | Refused (7.1015.0+). Send the refund total as the amount |
| Reading `result.surcharge.amount` / `result.taxAmount` as minor units | Major units `BigDecimal` since 7.1015.0 — do not `movePointLeft(2)` |
| Setting `taxInformation` on `Options` / `MoToOptions` | Use `SaleOptions`, `MoToSaleOptions` or `PreAuthorizationCaptureOptions` (and set `purchaseOrderNumber`) |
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
hapi.update()                // refreshes the reader configuration only (no software/firmware update — use PAX Store)
                             // config publications are also downloaded automatically: UpdateStarted →
                             // UpdateConfigFinished / UpdateConfigFailed, then supportedCardBrands
hapi.setLogLevel(LogLevel.Info)  // SDK log level (None, Error, Info, Full, Debug)
hapi.getDeviceLogs()         // fetch terminal logs; fires deviceLogsReady on Events.Log implementor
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
| `Fee` / `FeeMitigationProgram` | `com.handpoint.api.shared` | Fee request (minor units) on `Options.fee`. |
| `FeeResult` / `FeeReason` | `com.handpoint.api.shared` | `result.fee` — `amount`, `taxOnFee` (major units), `applied`, `reason`, `reasonDetail`. |
| `TaxInformation` | `com.handpoint.api.shared` | Level II tax (`taxAmount` minor units, `taxExempt`). |
| `Level2Options` | `com.handpoint.api.shared.options` | Interface with `taxInformation` + `purchaseOrderNumber` (`@HapiExperimental`). |
| `CardReadData` | `com.handpoint.api.shared` | Payload of `Events.CardRead.cardRead` (7.1015.0+). |
| `BatchNumber` / `BatchSummary` / `BatchDetails` | `com.handpoint.api.shared.batching` | Batch API (`@HapiExperimental`, 7.1015.0+). |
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
