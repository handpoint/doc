---
title: Transaction result object
sidebar_position: 2
description: Complete transaction result schema per integration path — Cloud API, Android SDK, iOS SDK, and Cordova.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';
import PageFilter from '@site/src/components/PageFilter';

# Transaction result object

<PageFilter mode="reference" placeholder="Filter fields…" />

All payment operations return a transaction result asynchronously. The structure varies by integration path — select yours below.

<Tabs groupId="integration-path">

<TabItem value="cloud-api" label="Cloud API">

## Cloud API — transaction result

The result is delivered as a JSON POST to your `callbackUrl`, or retrieved via `GET /transaction-result/{transactionResultId}` if no callback URL was provided.

```json
{
  "transactionID": "9985dba0-9cbb-11f1-b018-b122502914b1",
  "efttransactionID": "9985dba0-9cbb-11f1-b018-b122502914b1",
  "efttimestamp": 1787246502000,
  "transactionReference": "5ad2dcf3-56b8-4295-b73f-0628a45d21b9",
  "transactionOrigin": "CLOUD",
  "type": "SALE",
  "finStatus": "AUTHORISED",
  "statusMessage": "Aprobado o completado con éxito",
  "errorMessage": "",
  "errorCode": null,
  "multiLanguageStatusMessages": {},
  "multiLanguageErrorMessages": {},
  "recoveredTransaction": false,

  "requestedAmount": 1002,
  "totalAmount": 1002,
  "tipAmount": 0,
  "tipPercentage": 0,
  "dueAmount": 0,
  "fee": {
    "amount": "0.30",
    "mitigationProgram": "SURCHARGE",
    "taxOnFee": "0",
    "applied": false,
    "reason": "NOT_ELIGIBLE_DEBIT"
  },
  "currency": "USD",

  "cardEntryType": "ICC",
  "paymentScenario": "CHIPCONTACTLESS",
  "tenderType": "CREDIT",
  "verificationMethod": "NOT_REQUIRED",
  "cardSchemeName": "VISA",
  "maskedCardNumber": "************0936",
  "cardTypeId": "************0936",
  "expiryDateMMYY": "1027",
  "cardHolderName": "",
  "cardLanguagePreference": "es_ES",
  "cardToken": "",
  "accountType": "",
  "unMaskedPan": "",
  "balance": null,

  "authorisationCode": "123456",
  "issuerResponseCode": "00",
  "rrn": "0000820374195",

  "aid": "A0000000031010",
  "applicationLabel": "VISA CLASICA",
  "tvr": "0000000000",
  "tsi": "",
  "iad": "06011203A00000",
  "arc": "0000",
  "chipTransactionReport": "",

  "mid": "630000026730",
  "tid": "08215994",
  "merchantName": "Postman Test1",
  "merchantAddress": "Test Address 2 10111 London",
  "customerReference": "",
  "budgetNumber": "",
  "batchNumber": "123",
  "originalEFTTransactionID": "",
  "metadata": null,
  "customFields": null,
  "customData": "",

  "customerReceipt": "https://receipts.handpoint.io/receipts/9985dba0-9cbb-11f1-b018-b122502914b1/customer.html",
  "merchantReceipt": "https://receipts.handpoint.io/receipts/9985dba0-9cbb-11f1-b018-b122502914b1/merchant.html",
  "signatureUrl": "",

  "deviceStatus": {
    "applicationName": "Payments",
    "applicationVersion": "20.4.14.0-RC.66",
    "batteryCharging": "Not Charging",
    "batteryStatus": "59",
    "batterymV": "3829",
    "bluetoothName": "PAXA920",
    "externalPower": "Unknown",
    "serialNumber": "0821599465",
    "statusMessage": ""
  }
}
```

### Core identifiers

| Field | Type | Description |
|---|---|---|
| `transactionID` | string | UUID v4 — the GUID. Store for reversals, tip adjustments, and status queries. |
| `efttransactionID` | string | Alias of `transactionID`. Same value. |
| `efttimestamp` | number | Transaction timestamp — Unix epoch in **milliseconds**. |
| `transactionReference` | string | The UUID v4 you sent in the request. Echoed back for sale, refund, saleAndTokenizeCard, and preAuthorization; system-generated (not your value) for all other operations (reversals, captures, tokenizeCard, etc.). Use to correlate with your own system. |
| `originalEFTTransactionID` | string | For refunds, reversals, captures: the `transactionID` of the original transaction. Empty on original transactions. |
| `transactionOrigin` | string | `CLOUD` when processed via Cloud API. `STANDALONE` when processed directly on terminal. |

### Status

| Field | Type | Description |
|---|---|---|
| `finStatus` | string | **Primary result indicator.** See [finStatus values](#finstatus-values) below. |
| `type` | string | Transaction type. See [type values](#type-values) below. |
| `statusMessage` | string | Human-readable status in the **cardholder's card language** (`cardLanguagePreference`), not the terminal's configured language. For example, a Spanish-issued Visa card returns `"Aprobado o completado con éxito"` even if the terminal is configured in English. |
| `errorMessage` | string | Error detail if `finStatus` is `FAILED` or `DECLINED`. Empty on success. |
| `errorCode` | string \| null | Gateway error code when the gateway refused the request (e.g. `"4066"` for a reversal above the original amount). `null` when not applicable. REST API 2.33.2+. |
| `multiLanguageStatusMessages` | object | Map of locale code → localised status message. May be empty. |
| `multiLanguageErrorMessages` | object | Map of locale code → localised error detail. May be empty. |
| `issuerResponseCode` | string | ISO 8583 response code from the issuer. `"00"` = authorized. |
| `authorisationCode` | string | 6-character authorization code from the acquirer. Present on authorized transactions. |
| `recoveredTransaction` | boolean | `true` if this result was delivered via the terminal recovery loop (callback was retried after a network failure). |

### Amounts

The integer amounts are in **minor units** (cents for USD/EUR/GBP, etc.). The amounts in `fee`, and the
deprecated `taxAmount` and `surcharge.amount` from a terminal on Android SDK 7.1015.0, are strings in
**major units**. Each row states its unit.

The Cloud API passes the terminal result without change, so `taxAmount` and `surcharge` take the form
that the SDK on the terminal sends.

| Field | Type | Description |
|---|---|---|
| `requestedAmount` | integer | Amount originally requested, in minor units. May differ from `totalAmount` on partial approvals or tip adjustments. |
| `totalAmount` | integer | Total amount charged, including tip, in minor units. |
| `tipAmount` | integer | Tip amount, in minor units. `0` if no tip. |
| `tipPercentage` | number | Tip as a percentage of the base amount. |
| `dueAmount` | integer | Outstanding amount after partial payment (if applicable), in minor units. |
| `taxAmount` | string or integer | **Deprecated, use `taxInformation`.** Tax amount from the gateway response (App 4.14.0 / REST API 2.28.0+). From a terminal on Android SDK 7.1015.0 (App 4.15.0): a string in **major units** (`"8.00"`), absent when there is no tax. From a terminal on 7.1014.x (App 4.14.x): an integer in **minor units** (`800`), `null` when there is no tax. It is never `0` for "no tax". |
| `taxInformation` | object | Level 2 tax of the request: `taxAmount` (string, **minor units**) and `taxExempt` (boolean). Absent when the request carried no Level 2 data (Android SDK 7.1015.0+). |
| `purchaseOrderNumber` | string | Purchase order number of the request. Absent when the request carried none. Same versions as `taxInformation`. |
| `surcharge` | object | **Deprecated, use `fee`.** The surcharge result from the gateway (App 4.14.0 / REST API 2.28.0+), with `amount`, `applied` and `reason`. You calculate the surcharge and send it; the gateway decides whether to apply it. See [fee mitigation](fee-mitigation.mdx). `amount` has the same form as `taxAmount`: a string in major units from Android SDK 7.1015.0 (the same value as `fee.amount`), an integer in minor units from 7.1014.x. |
| `fee` | object | The fee result: what the gateway answered about the fee of the payment. Absent when the transaction has no fee. See [`fee`](#fee) below. |
| `currency` | string | ISO 4217 currency code: `"USD"` `"GBP"` `"EUR"` etc. |

#### `fee`

:::note Coming soon
The Cloud API does not send a `fee` on `POST /transactions` yet. Fee mitigation is available in
Android SDK 7.1015.0 on a PAX terminal.
:::


`GET /transactions/{transactionReference}/status` returns the fee result with the same JSON shape as `TransactionResult.fee` in the Android SDK. Read [fee mitigation](fee-mitigation.mdx) for the programs and the rules.

**The amounts in `fee` are strings in major units** (`"3.54"` is 3.54 USD). They are not integers in minor units like `requestedAmount`, `totalAmount`, `tipAmount` and `dueAmount`.

| Field | Type | Description |
|---|---|---|
| `amount` | string | The fee, without the tax on fee. `"0"` when the gateway sends no amount. |
| `mitigationProgram` | string | `SURCHARGE` `ADMIN_FEE` `CASH_DISCOUNT` `DUAL_PRICING`. Absent when the gateway reports a program that the Cloud API does not know. |
| `taxOnFee` | string | The tax on fee. It is part of the tax amount, not part of `amount`. `"0"` when the gateway did not apply the fee. |
| `applied` | boolean | `true` when the gateway charged the fee. |
| `reason` | string | `APPLIED` `NOT_ELIGIBLE_DEBIT` `NOT_ELIGIBLE_PREPAID` `PROGRAM_NOT_ENABLED` `PROGRAM_NOT_SUPPORTED` `UNKNOWN`. |

When the gateway does not apply the fee, `requestedAmount` is the amount without the fee and without the tax on fee, and `dueAmount` is `0`.

### Card

| Field | Type | Description |
|---|---|---|
| `cardEntryType` | string | How the card was read. See [cardEntryType values](#cardentrytype-values). |
| `paymentScenario` | string | Detailed entry path. See [paymentScenario values](#paymentscenario-values). |
| `tenderType` | string | `CREDIT` `DEBIT` `PREPAID` `NOT_SET` (MOTO and canceled transactions) |
| `verificationMethod` | string | How the cardholder was verified. See [verificationMethod values](#verificationmethod-values). |
| `cardSchemeName` | string | Card network as emitted by terminal firmware (always uppercase): `"VISA"` `"MASTERCARD"` `"AMEX"` etc. |
| `maskedCardNumber` | string | PAN masked as `"************1234"`. |
| `cardTypeId` | string | Alternative masked PAN representation (same format). |
| `expiryDateMMYY` | string | Card expiry date in `MMYY` format, e.g. `"1027"` = October 2027. |
| `cardHolderName` | string | Cardholder name as read from the card. May be empty. |
| `cardLanguagePreference` | string | Language preference from the card chip (IETF tag, e.g. `"es_ES"`). |
| `cardToken` | string | Card token. Non-empty only when `tokenizeCard` or `saleAndTokenizeCard` was used. |
| `accountType` | string | Account type selected by the cardholder (e.g. `"CHEQUE"` `"SAVINGS"`). |
| `unMaskedPan` | string | Full PAN. Empty in standard operation — only populated in specific acquirer configurations. |
| `balance` | object\|null | Balance returned by the issuer (e.g. for prepaid or debit cards). `null` if not provided. |

### EMV fields

Present on chip (ICC) and contactless chip transactions. Empty on swipe (MSR) or card-not-present (CNP).

| Field | Type | Description |
|---|---|---|
| `aid` | string | EMV Application Identifier (tag 9F06), e.g. `"A0000000031010"` for Visa. |
| `applicationLabel` | string | Human-readable application name from the card chip, e.g. `"VISA CLASICA"` `"MASTERCARD"`. |
| `tvr` | string | Terminal Verification Results (tag 95). 5-byte hex string. |
| `tsi` | string | Transaction Status Information (tag 9B). 2-byte hex string. |
| `iad` | string | Issuer Application Data (tag 9F10). |
| `arc` | string | Authorization Response Code (tag 8A), e.g. `"0000"` = authorized. |
| `chipTransactionReport` | string | Full chip transaction data report. May be empty. |

### Merchant & terminal

| Field | Type | Description |
|---|---|---|
| `mid` | string | Merchant ID assigned by the acquirer. |
| `tid` | string | Terminal ID assigned by the acquirer. |
| `merchantName` | string | Merchant name configured on the terminal. |
| `merchantAddress` | string | Merchant address configured on the terminal. |
| `rrn` | string | Retrieval reference number — acquirer-assigned reference for this transaction. |
| `customerReference` | string | Echoed-back value from `customerReference` in the request, if sent. |
| `budgetNumber` | string | Budget/installment number (South African acquirers). |
| `batchNumber` | string | Batch number returned by the acquirer (App 4.14.0 / REST API 2.28.0+). Empty string if not yet available or acquirer does not return it. |
| `metadata` | object\|null | Custom metadata echoed from the request, if used. |
| `customFields` | array\|null | Key-value pairs for acquirer-specific data. Present on automatic reversals — see [Automatic reversals](/reference/terminal-reversals) for the `messageReasonCode` values. `null` otherwise. |

### Receipts

| Field | Type | Description |
|---|---|---|
| `merchantReceipt` | string | Merchant receipt. Three possible forms: (1) a `https://receipts.handpoint.io/...` URL when successfully uploaded to cloud storage; (2) raw HTML if S3 upload failed or for MOTO on-terminal (check `startsWith("<")`); (3) empty string `""` if the SDK lost connection before receiving a response or if `finStatus` is `UNDEFINED`. Always handle all three cases. |
| `customerReceipt` | string | Customer receipt. Same three forms as `merchantReceipt` — URL, raw HTML, or empty string `""`. Always handle all three cases. |
| `signatureUrl` | string | Captured signature image. Two possible forms: (1) `https://` URL when successfully uploaded to Handpoint's servers (normal case); (2) raw base64-encoded image binary if the upload failed and the terminal could not reach Handpoint servers. Always check `value.startsWith("http")` to determine which form you received before displaying. Empty string `""` if no signature CVM was used. |

### Terminal {#device}

| Field | Type | Description |
|---|---|---|
| `deviceStatus.applicationName` | string | Name of the payment app on the terminal. |
| `deviceStatus.applicationVersion` | string | Version of the payment app. |
| `deviceStatus.batteryStatus` | string | Battery level as a percentage string, e.g. `"79"`. |
| `deviceStatus.batteryCharging` | string | `"Charging"` or `"Not Charging"`. |
| `deviceStatus.batterymV` | string | Battery voltage in millivolts. |
| `deviceStatus.externalPower` | string | Power source: `"USB"` `"AC"` `"None"`. |
| `deviceStatus.bluetoothName` | string | Bluetooth device name of the terminal. |
| `deviceStatus.serialNumber` | string | Terminal serial number. |
| `deviceStatus.statusMessage` | string | Terminal status message. |

---

### `finStatus` values

| Value | Meaning |
|---|---|
| `AUTHORISED` | Authorized by the issuer. Funds captured (or held, for pre-authorization). |
| `DECLINED` | Declined by the issuer or gateway. |
| `CANCELLED` | Canceled by the cardholder at the terminal, or reversed automatically by the terminal after host approval. For automatic reversals, inspect `customFields.messageReasonCode` for the specific cause — see [Automatic reversals](/reference/terminal-reversals). |
| `FAILED` | Technical failure — check `errorMessage`. |
| `UNDEFINED` | No result received from the gateway. Query `/status` endpoint — see [transaction recovery](/reference/transaction-recovery). |
| `PARTIAL_APPROVAL` | Partial approval — `totalAmount` is less than `requestedAmount`. **Not final when returned from `GET /transaction-result/{id}`.** The terminal presents an accept/decline prompt to the merchant/cardholder; if they decline, the SDK automatically reverses the transaction and the final outcome changes. Wait at least 60 seconds or until the final `transaction-result` is delivered before treating as settled. US acquirers only. |
| `REFUNDED` | Transaction was subsequently refunded. Returned on status queries for original transactions that have been fully refunded. |
| `PROCESSED` | Operation processed — used for non-financial operations such as `tokenizeCard`, Start of Day, and Host Init. |
| `CAPTURED` | Pre-authorization was captured. |
| `IN_PROGRESS` | Transaction is still being processed — not a final state. Keep polling. Also returned by `GET /transaction-result/{id}` while in progress. |

---

### `type` values

| Value | Description |
|---|---|
| `SALE` | Card-present sale |
| `REFUND` | Refund (linked or unlinked) |
| `REVERSAL` | Full reversal |
| `PRE_AUTHORIZATION` | Pre-authorization hold |
| `PRE_AUTHORIZATION_INCREASE` | Pre-authorization increase |
| `PRE_AUTHORIZATION_CAPTURE` | Pre-authorization capture |
| `MOTO_SALE` | MOTO sale |
| `MOTO_REFUND` | MOTO refund |
| `MOTO_REVERSAL` | MOTO reversal |
| `TOKENIZE_CARD` | Card tokenization only |
| `SALE_AND_TOKENIZE_CARD` | Sale + tokenize |
| `TIP_ADJUSTMENT` | Tip adjustment on an existing sale |
| `VOID_SALE` | Full reversal (`saleReversal()`). Tag string: `"SALE VOID"`. Also used for Interac / TNS void. |
| `TRANSACTION_STATUS` | Status query result |
| `UNDEFINED` | Unknown |

---

### `cardEntryType` values

| Value | Description |
|---|---|
| `ICC` | Chip insert — contact EMV. |
| `CONTACTLESS_ICC` | Contactless chip (NFC tap) — EMV over the air. |
| `MAG_STRIPE` | Magnetic stripe swipe. Also emitted as `MSR` on some terminal firmware versions — treat both as equivalent. |
| `CNP` | Card-not-present — MOTO / back-office keyed entry. |
| `UNDEFINED` | Unknown card entry. Common on reversals and canceled transactions where no card was presented. |

---

### `paymentScenario` values

| Value | Description |
|---|---|
| `CHIP` | Card inserted, EMV chip processed. |
| `CHIPCONTACTLESS` | Card tapped, EMV chip processed over NFC. |
| `MAGSTRIPE` | Card swiped (magnetic stripe). |
| `MAGSTRIPECONTACTLESS` | Contactless magnetic stripe (legacy contactless cards). |
| `CHIPFAILMAGSTRIPE` | Chip failed — fell back to magnetic stripe. |
| `MOTO` | Mail order / telephone order (card-not-present). |
| `SWIPED` | Swiped (alias for MAGSTRIPE on some acquirers). |
| `FALLBACK_SWIPE` | Contactless and chip failed — swiped as final fallback. |
| `UNKNOWN` | Unknown scenario. |

---

### `issuerResponseCode` values

ISO 8583 response code returned by the card network. Use `finStatus` for programmatic branching — `issuerResponseCode` provides additional context for logging and merchant display.

:::caution `"00"` does not always mean authorized
When the transaction does not reach the issuer (terminal-level decline for a disabled capability), the gateway sets `"00"` as a placeholder. Always check `finStatus` first.
:::

| Code | Meaning | Common scenario |
|---|---|---|
| `"00"` | Approved / completed successfully | Transaction authorized by issuer — or terminal-local decision (see caution above) |
| `"01"` / `"02"` | Refer to card issuer | Issuer wants voice authorization |
| `"05"` | Do not honour | Generic decline — issuer did not specify reason |
| `"12"` | Invalid transaction | Transaction type not permitted for this card |
| `"13"` | Invalid amount | Amount out of range (zero, negative, or exceeds limit) |
| `"14"` | Invalid card number | PAN does not pass Luhn check |
| `"41"` | Lost card | Card reported lost |
| `"43"` | Stolen card | Card reported stolen |
| `"51"` | Insufficient funds | Card balance or credit limit exceeded |
| `"54"` | Expired card | Card past its expiry date |
| `"55"` | Incorrect PIN | PIN entered does not match |
| `"57"` | Transaction not permitted to cardholder | Card network restriction on this transaction type |
| `"61"` | Exceeds withdrawal amount limit | Single transaction exceeds the card's per-transaction limit |
| `"62"` | Restricted card | Card restricted to specific merchant category codes |
| `"65"` | Exceeds withdrawal frequency limit | Too many transactions in the allowed period |
| `"75"` | Allowable number of PIN tries exceeded | Card locked after repeated incorrect PIN attempts |
| `"91"` | Issuer not available / card network timeout | Issuer host unreachable — may be transient |
| `"96"` | System malfunction | Issuer internal error — may be transient |

---

### `arc` values

EMV Authorization Response Code (tag 8A). Indicates the outcome of the EMV decision flow. Only meaningful when `cardEntryType` is `ICC`.

| Value | Meaning |
|---|---|
| `"0000"` | Online approval — transaction was authorized by the issuer online |
| `"0010"` | Online decline — transaction was declined by the issuer online |
| `"1000"` | Gateway error — acquirer was not reached; the terminal generated an offline decline. Also set when the terminal itself declined offline (e.g. a capability restriction prevented the transaction from going online). |
| `""` (empty) | Not applicable — MOTO, `FAILED` outcome, or EMV processing did not complete |

:::note Capability declines and `arc`
On a terminal-enforced capability decline (e.g. pre-authorization not enabled), you may see `arc: "1000"` because the terminal generated an offline decline response — even though the real reason was a configuration restriction, not an issuer or card-scheme decision.
:::

---

### `verificationMethod` values

| Value | Description |
|---|---|
| `NOT_REQUIRED` | No cardholder verification required (e.g. low-value contactless). |
| `PIN` | Offline or online PIN entered. |
| `SIGNATURE` | Signature captured. |
| `PIN_SIGNATURE` | Both PIN and signature. |
| `MOBILE_PASS_CODE` | On-device biometric / passcode ("See Phone" — Apple Pay, Google Pay). |
| `PIN_BYPASS` | PIN bypass by cardholder. |
| `CVC` | Card verification code (CNP transactions). |
| `FAILED` | Verification attempted but failed. |
| `UNDEFINED` | Unknown. |

</TabItem>

<TabItem value="android-pax" label="Android (PAX)">

## Android SDK — `TransactionResult`

The result is delivered asynchronously via the `Events.Required` interface.

```kotlin
override fun endOfTransaction(
    result: TransactionResult,
    device: Device
) {
    when (result.finStatus) {
        FinancialStatus.AUTHORISED -> {
            val id = result.transactionID       // store for reversals
            val total = result.totalAmount      // BigInteger, minor units
            val receipt = result.merchantReceipt
        }
        FinancialStatus.DECLINED -> { /* handle decline */ }
        FinancialStatus.CANCELLED -> { /* cardholder cancelled */ }
        else -> { /* handle other states */ }
    }
}
```

### Sample field values

The following shows what a `TransactionResult` looks like for a successful contactless chip sale.

```kotlin
// --- Core identifiers ---
result.transactionID            // "e6254050-65ab-11f1-a9af-ffa530c6e21f"
result.eFTTransactionID         // "e6254050-65ab-11f1-a9af-ffa530c6e21f"  (alias)
result.eFTTimestampInstant      // Instant.ofEpochMilli(1781192438000)  (SDK 7.1015.0+)
result.eFTTimestamp             // Date(1781192438000)  (deprecated, use eFTTimestampInstant)
result.transactionReference     // "cd5c85cf-e8be-4a62-ba0a-3abd7362f610"
result.originalEFTTransactionID // ""  (empty on original transactions)
result.transactionOrigin        // TransactionOrigin.CLOUD

// --- Status ---
result.finStatus                // FinancialStatus.AUTHORISED
result.type                     // TransactionType.SALE
result.statusMessage            // "Approved"
result.errorMessage             // ""
result.errorCode                // null  (or e.g. "4066" on gateway refusal — SDK 7.1015.0+)
result.issuerResponseCode       // "00"
result.authorisationCode        // "123456"
result.isRecoveredTransaction   // false

// --- Amounts (BigInteger, minor units) ---
result.requestedAmount          // BigInteger("100")   →  USD 1.00
result.totalAmount              // BigInteger("100")
result.tipAmount                // BigInteger("0")
result.tipPercentage            // 0.0
result.dueAmount                // BigInteger("0")
result.currency                 // Currency.USD

// --- Fee mitigation (BigDecimal, major units) ---
result.fee?.amount              // BigDecimal("3.60")   major units, not minor
result.fee?.mitigationProgram   // FeeMitigationProgram.SURCHARGE
result.fee?.taxOnFee            // BigDecimal("0.60")   part of taxInformation.taxAmount, not of fee.amount
result.fee?.applied             // true
result.fee?.reason              // FeeReason.APPLIED
result.fee?.reasonDetail        // null
result.surcharge                // Surcharge(amount=3.60, applied=true, reason="APPLIED")  (deprecated, use fee)
result.taxAmount                // null  (deprecated, BigDecimal major units — use taxInformation.taxAmount)

// --- Level II (SDK 7.1015.0+) ---
result.taxInformation           // null  (or TaxInformation(taxAmount=BigInteger("80"), taxExempt=false))
result.purchaseOrderNumber      // null  (or e.g. "PO12345")

// --- Card ---
result.cardEntryType            // CardEntryType.ICC
result.paymentScenario          // PaymentScenario.CHIPCONTACTLESS
result.tenderType               // TenderType.CREDIT
result.verificationMethod       // VerificationMethod.NOT_REQUIRED
result.cardSchemeName           // "VISA"
result.maskedCardNumber         // "************0936"
result.cardTypeId               // "************0936"
result.expiryDateMMYY           // "1027"
result.cardHolderName           // ""
result.cardLanguagePreference   // "es_ES"
result.cardToken                // ""  (non-empty only on tokenize operations)
result.accountType              // ""
result.unMaskedPan              // ""  (empty in standard operation)
result.balance                  // null

// --- Authorisation ---
result.rrn                      // "0000611561639"
result.transactionCounter       // ""  (transaction counter from the gateway — SDK 7.1015.0+)

// --- EMV ---
result.aid                      // "A0000000031010"
result.tvr                      // "0000000000"
result.tsi                      // "0000"
result.iad                      // "06011203A00000"
result.arc                      // "0000"
result.chipTransactionReport    // ""

// --- Merchant & terminal ---
result.mid                      // "123456789010102"
result.tid                      // "123456789010102"
result.merchantName             // "DEMO MERCHANT"
result.merchantAddress          // "7800 Congress Ave STE 112 33487 Boca Raton"
result.customerReference        // ""
result.budgetNumber             // ""
result.batchNumber              // ""  (App 4.14.0 / SDK 7.1014.0+)
result.metadata                 // null
result.applicationLabel         // "VISA CREDIT"
result.customData               // ""

// --- Receipts ---
result.merchantReceipt          // "<html>...</html>"
result.customerReceipt          // "<html>...</html>"
result.signatureUrl             // ""

// --- Device ---
result.deviceStatus.applicationName     // "Payments"
result.deviceStatus.applicationVersion  // "20.4.4.4"
result.deviceStatus.batteryStatus       // "79"
result.deviceStatus.batteryCharging     // "Not Charging"
result.deviceStatus.batterymV           // "3908"
result.deviceStatus.externalPower       // "USB"
result.deviceStatus.bluetoothName       // "PAXA920PRO"
result.deviceStatus.serialNumber        // "1850025030"
```

### Core identifiers

| Field | Type | Description |
|---|---|---|
| `transactionID` | String | UUID v4 — GUID. Store for reversals, captures, tip adjustments. |
| `eFTTransactionID` | String | Alias of `transactionID`. |
| `eFTTimestampInstant` | Instant | Transaction date and time as a `java.time.Instant`, at millisecond precision. SDK 7.1015.0+. |
| `eFTTimestamp` | Date | **Deprecated** (SDK 7.1015.0+): use `eFTTimestampInstant`. Same moment as a `java.util.Date`, still filled. |
| `transactionReference` | String | UUID v4 echoed from the request. |
| `originalEFTTransactionID` | String | Original `transactionID` for refunds, reversals, captures. Empty on original transactions. |
| `transactionOrigin` | TransactionOrigin? | `CLOUD` or `STANDALONE`. |

### Status

| Field | Type | Description |
|---|---|---|
| `finStatus` | `FinancialStatus` | **Primary result indicator.** See [`FinancialStatus`](#financialstatus-enum) below. |
| `type` | TransactionType | Transaction type. See [TransactionType](#transactiontype-enum) below. |
| `statusMessage` | String | Human-readable status in the **cardholder's card language** (`cardLanguagePreference`), not the terminal's configured language. Follow-up operations without a card (reversal without a card, pre-authorization capture, increase and reversal, tip adjustment) use the language of the **original card** (SDK 7.1015.0+). When no supported card language is known, the merchant's language is used. |
| `errorMessage` | String | Error detail on failure. |
| `errorCode` | String? | Gateway error code when the gateway refused the request (e.g. `"4066"` for reversal above original amount). `null` when the gateway did not send one. It is not linked to `errorMessage`: use it instead of `statusMessage` to handle a gateway refusal in code. SDK 7.1015.0+. |
| `multiLanguageStatusMessages` | Map&lt;SupportedLocales, String&gt; | Localised status messages map. |
| `multiLanguageErrorMessages` | Map&lt;SupportedLocales, String&gt; | Localised error details map. |
| `issuerResponseCode` | String | ISO 8583 issuer response code. `"00"` = authorized. |
| `authorisationCode` | String | 6-character authorization code from acquirer. |
| `isRecoveredTransaction` | Boolean | `true` if delivered via terminal recovery loop. |

### Amounts

The `BigInteger` amounts are in **minor units** (cents, pence, etc.). The `BigDecimal` amounts
(`fee`, and the deprecated `taxAmount` and `surcharge.amount`) are in **major units** from SDK 7.1015.0.
Each row states its unit.

| Field | Type | Description |
|---|---|---|
| `requestedAmount` | BigInteger | Amount originally requested, in minor units. |
| `totalAmount` | BigInteger | Total charged, including tip, in minor units. |
| `tipAmount` | BigInteger | Tip amount, in minor units. `BigInteger.ZERO` if none. |
| `tipPercentage` | Double | Tip as a percentage of the amount before tip (`totalAmount` − `tipAmount`), rounded to two decimals. Computed from `totalAmount` and `tipAmount`. |
| `dueAmount` | BigInteger | Outstanding amount after partial payment, in minor units. |
| `taxAmount` | BigDecimal? | **Deprecated.** Use `taxInformation.taxAmount`. Tax amount from the gateway response (App 4.14.0 / SDK 7.1014.0+). In **major units** (`8.00`) from SDK 7.1015.0. In 7.1014.x it is in **minor units** (`800`). `null` when the response has no tax. |
| `taxInformation` | TaxInformation? | Level 2 tax data the gateway recorded: `taxAmount` (BigInteger, **minor units**, like the request) and `taxExempt` (Boolean). Filled from the gateway response on card-present results, Remote (card-not-present) results, pre-authorization capture and tip adjustment. `null` when the response has none. SDK 7.1015.0+. See [Level 2 Purchasing Data](/reference/level-2-purchasing-data). |
| `purchaseOrderNumber` | String? | Level 2 purchase order number the gateway recorded. Filled on card-present results, Remote results and pre-authorization capture. `null` when the response has none. SDK 7.1015.0+. |
| `surcharge` | Surcharge? | **Deprecated.** Use `fee`. The surcharge result from the gateway (App 4.14.0 / SDK 7.1014.0+), with `amount`, `applied` and `reason`. You calculate the surcharge and send it; the gateway decides whether to apply it. See [fee mitigation](fee-mitigation.mdx). `amount` is in **major units** from SDK 7.1015.0 (the same value as `fee.amount`), and in **minor units** in 7.1014.x. `0` when the gateway sent no amount. `reason` is the gateway text, empty when it gave none. `null` when the gateway response has no surcharge. |
| `fee` | FeeResult? | Outcome of a fee mitigation input. `null` when the request carried no fee. See below. |
| `currency` | Currency | Currency enum. |

### `FeeResult`

Populated on `result.fee` (SDK 7.1015.0+) when the request carried a `Fee`. Read
[Fee mitigation](fee-mitigation.mdx) for the programs and the rules.

**These amounts are `BigDecimal` in major units**, like the deprecated `taxAmount` and
`surcharge.amount` — not `BigInteger` minor units like `totalAmount` and `taxInformation.taxAmount`.
The `Fee` you send uses minor units, so the units change between the request and the result.

| Field | Type | Description |
|---|---|---|
| `amount` | BigDecimal | The fee the gateway recorded. When `applied` is `false`, this is what you asked for, not what the customer paid. `0` when the gateway sent no amount. |
| `mitigationProgram` | FeeMitigationProgram? | `SURCHARGE` `ADMIN_FEE` `CASH_DISCOUNT` `DUAL_PRICING`. `null` when the gateway reports a program this SDK version does not recognise. |
| `taxOnFee` | BigDecimal | The part of the transaction's tax amount that is tax on the fee. It is part of the tax (`taxInformation.taxAmount`), **not** of `amount`, and is never added twice. |
| `applied` | Boolean | `true` when the gateway charged the fee. |
| `reason` | FeeReason | `APPLIED` `NOT_ELIGIBLE_DEBIT` `NOT_ELIGIBLE_PREPAID` `PROGRAM_NOT_ENABLED` `PROGRAM_NOT_SUPPORTED` `FEE_AMOUNT_MISSING` `UNKNOWN`. `UNKNOWN` when the gateway sent no reason or one this SDK version does not recognise. |
| `reasonDetail` | String? | Extra text from the gateway: its own detail when it sends one, otherwise the raw reason text when `reason` is `UNKNOWN`. Otherwise `null`. |

For a surcharge (`mitigationProgram` `SURCHARGE`) the SDK fills `result.surcharge` as well, with the
same amount (major units), so an integration written against the deprecated object keeps working. For
the other programs, `result.surcharge` is `null`.

### Card

| Field | Type | Description |
|---|---|---|
| `cardEntryType` | CardEntryType | How the card was read. `ICC` `MSR` `CNP` (MOTO/keyed entry). `UNDEFINED` on reversals and canceled transactions (no card presentation). |
| `paymentScenario` | PaymentScenario | Detailed entry path — `CHIP` `CHIPCONTACTLESS` `MAGSTRIPE` `MOTO`. `UNKNOWN` on reversals and canceled transactions. |
| `tenderType` | TenderType | `CREDIT` `DEBIT` `PREPAID` `NOT_SET` (MOTO and canceled transactions). |
| `verificationMethod` | VerificationMethod | `NOT_REQUIRED` `PIN` `SIGNATURE` `MOBILE_PASS_CODE` etc. |
| `cardSchemeName` | String | Card network (always uppercase): `"VISA"` `"MASTERCARD"` `"AMEX"` etc. |
| `maskedCardNumber` | String | Masked PAN, e.g. `"************1234"`. 15-digit schemes (Amex) use 11 asterisks. |
| `cardTypeId` | String | When populated, mirrors `maskedCardNumber` exactly. Empty for MOTO/CNP transactions. |
| `expiryDateMMYY` | String | Expiry in `MMYY` format. |
| `cardHolderName` | String | Cardholder name from chip. May be empty. |
| `cardLanguagePreference` | String | Card's preferred language (IETF tag). |
| `cardToken` | String | Token — non-empty only on tokenize operations. |
| `accountType` | String | Cardholder-selected account type. |
| `unMaskedPan` | String | Full PAN. Empty in standard operation. |
| `balance` | Balance? | Issuer-returned balance. `null` if not provided. |

### EMV fields

| Field | Type | Description |
|---|---|---|
| `aid` | String | Application Identifier (EMV tag 9F06). |
| `tvr` | String | Terminal Verification Results (tag 95). |
| `tsi` | String | Transaction Status Information (tag 9B). |
| `iad` | String | Issuer Application Data (tag 9F10). |
| `arc` | String | Authorization Response Code (tag 8A). |
| `chipTransactionReport` | String | Full chip transaction report. |

### Merchant & terminal

| Field | Type | Description |
|---|---|---|
| `mid` | String | Merchant ID. On Remote (card-not-present) results, the acquirer merchant ID returned by the gateway (SDK 7.1015.0+). May be empty on other card-less operations. |
| `tid` | String | Terminal ID. On Remote (card-not-present) results, the acquirer terminal ID returned by the gateway (SDK 7.1015.0+). May be empty on other card-less operations. |
| `merchantName` | String | Merchant name from terminal config. Empty for MOTO/cloud-processed operations. |
| `merchantAddress` | String | Merchant address from terminal config. Empty for MOTO/cloud-processed operations. |
| `rrn` | String | Retrieval reference number from acquirer. Also filled on Remote (card-not-present) results since SDK 7.1015.0. Empty when the gateway does not return one. |
| `transactionCounter` | String | Transaction counter returned by the gateway. Empty when the gateway does not return one. SDK 7.1015.0+. |
| `customerReference` | String | Echoed-back `customerReference` from request. |
| `budgetNumber` | String | Budget/installment number (SA acquirers). |
| `batchNumber` | String | Batch number (App 4.14.0 / SDK 7.1014.0+). Empty string if not yet available or acquirer does not return it. |
| `metadata` | Metadata? | Custom metadata echoed from request. |
| `moneyRemittanceOptions` | MoneyRemittance? | Present if `moneyRemittanceOptions` were sent in request. |
| `applicationLabel` | String | Application label from the card (e.g. `"VISA CREDIT"`). |
| `customData` | String | Custom data field — can be used to pass additional information. |

### Receipts

| Field | Type | Description |
|---|---|---|
| `merchantReceipt` | String | Merchant receipt. Three possible forms: (1) a `https://receipts.handpoint.io/...` URL when successfully uploaded; (2) raw HTML if S3 upload failed or for MOTO on-terminal (check `startsWith("<")`); (3) empty string `""` if connection was lost before a response arrived or if `finStatus` is `UNDEFINED`. Handle all three cases. |
| `customerReceipt` | String | Customer receipt. Same three forms as `merchantReceipt` — URL, raw HTML, or empty string `""`. |
| `signatureUrl` | String | Captured signature image. Two possible forms: (1) `https://` URL when successfully uploaded to Handpoint's servers (normal case); (2) raw base64-encoded image binary if the upload failed. Always check `value.startsWith("http")` to determine which form you received before displaying. Empty string `""` if no signature CVM was used. |

### Terminal {#device-1}

| Field | Type | Description |
|---|---|---|
| `deviceStatus` | DeviceStatus | Terminal state at time of transaction. Same sub-fields as Cloud API. |

---

### Per-operation field population

Fields behave differently depending on the operation type. The following table summarises key differences, confirmed via live tests on a PAX A920 with SDK 7.1014.0-RC.73. The `rrn` and `mid` / `tid` values of the Remote columns reflect the change in SDK 7.1015.0.

| Field | Card-present Sale | Card-present Refund (linked or unlinked) | MOTO Sale | Full reversal (`saleReversal`) | MOTO Refund / `automaticRefund` | Canceled Sale |
|---|---|---|---|---|---|---|
| `transactionID` / `eFTTransactionID` | UUID v4 | UUID v4 | UUID v4 | UUID v4 | UUID v4 | **Empty** |
| `transactionReference` | UUID v4 (SDK key) | **Empty** | UUID v4 (SDK key) | Empty | Empty | UUID v4 |
| `originalEFTTransactionID` | Empty | UUID v4 of original (linked) / empty (unlinked) | Empty | UUID v4 of the original | UUID v4 of the original | Empty |
| `type` | `SALE` | `REFUND` | `MOTO_SALE` | `VOID_SALE` | `MOTO_REFUND` | `SALE` |
| `cardEntryType` | `ICC` / `MSR` | `ICC` / `MSR` | `CNP` | `UNDEFINED` | `CNP` | `UNDEFINED` |
| `paymentScenario` | `CHIP` / `CHIPCONTACTLESS` / etc. | `CHIP` / `CHIPCONTACTLESS` / etc. | `MOTO` | `UNKNOWN` | `MOTO` | `UNKNOWN` |
| `tenderType` | `CREDIT` / `DEBIT` | `CREDIT` / `DEBIT` | `NOT_SET` | `CREDIT` | `NOT_SET` | `NOT_SET` |
| `batchNumber` | Populated | **Empty** | Populated | Populated | Populated | **Empty** |
| `rrn` | Populated | **Empty** | From the gateway (SDK 7.1015.0+) | Empty | From the gateway (SDK 7.1015.0+) | Empty |
| `mid` / `tid` | Populated | Populated | From the gateway (SDK 7.1015.0+) | Populated | From the gateway (SDK 7.1015.0+) | Populated |
| `merchantName` | Populated | Populated | **Empty** | Populated | **Empty** | Populated |
| `aid` / `tvr` / `iad` | Populated (chip/contactless) | Populated (chip/contactless) | **Empty** | **Empty** | **Empty** | **Empty** |
| `tsi` | Populated (insert only) | Populated (insert only) | **Empty** | **Empty** | **Empty** | **Empty** |
| `arc` | Populated | Populated | Empty | `"0000"` | Empty | `"0000"` |
| `issuerResponseCode` | `"00"` | `"00"` | `"00"` | `"00"` | Empty | Empty |
| `cardTypeId` | Mirrors `maskedCardNumber` | Mirrors `maskedCardNumber` | **Empty** | Mirrors `maskedCardNumber` | **Empty** | **Empty** |
| `statusMessage` | Acquirer status in card language | Acquirer status in card language | `"Successful"` | `"Approved or completed successfully"` | `"Successful"` | `"Transaction cancelled"` |

:::note[`tsi` and contactless transactions]
`tsi` (Transaction Status Information, tag 9B) is only populated for **contact chip (ICC insert)** transactions. It is empty on contactless (NFC tap) transactions even though the EMV chip is processed over the air. All other EMV fields (`aid`, `tvr`, `iad`, `arc`) are populated on both insert and tap.
:::

:::note[Linked vs unlinked refund]
Both linked (`refund(amount, currency, originalTransactionId, ...)`) and unlinked (`refund(amount, currency)`) card-present refunds return `type: REFUND`. The only field that distinguishes them is `originalEFTTransactionID` — populated on linked, empty on unlinked.

Linking is a **Handpoint gateway** concept, not an acquirer-level one. If a merchant is configured in Handpoint to require linked refunds, the gateway declines an unlinked refund before forwarding it to the processor — the acquirer never sees the request. Whether this restriction applies is determined by the merchant's onboarding configuration in Handpoint.
:::

---

### `FinancialStatus` enum

| Value | Description |
|---|---|
| `AUTHORISED` | Authorized. |
| `DECLINED` | Declined by issuer. |
| `CANCELLED` | Cardholder canceled, or reversed automatically by the terminal after host approval — see [Automatic reversals](/reference/terminal-reversals). |
| `FAILED` | Technical failure — check `errorMessage`. Run the recovery flow before retrying. |
| `UNDEFINED` | No result received — call `hapi.getTransactionStatus(transactionReference)` to recover. |
| `PARTIAL_APPROVAL` | Partially approved — `totalAmount` is less than `requestedAmount`. **Not final** — the terminal presents an accept/decline prompt; if declined, the SDK automatically reverses and the outcome changes. Wait at least 60 seconds or until the final `endOfTransaction` callback fires before treating as settled. US acquirers only. |
| `REFUNDED` | Transaction was refunded. |
| `PROCESSED` | Non-financial operation processed (e.g. `tokenizeCard`). |
| `CAPTURED` | Pre-authorization captured. |
| `IN_PROGRESS` | Transaction is still being processed — not a final state. Keep polling via `getTransactionStatus()`. |

---

### `TransactionType` enum

| Value | Tag string | SDK method |
|---|---|---|
| `SALE` | `"SALE"` | `sale()` |
| `REFUND` | `"REFUND"` | `refund()` (card-present) |
| `REVERSAL` | `"REVERSAL"` | Automatic reversal |
| `PRE_AUTHORIZATION` | `"PRE AUTHORIZATION"` | `preAuthorization()` |
| `PRE_AUTHORIZATION_INCREASE` | `"PRE AUTHORIZATION INCREMENT"` | `preAuthorizationIncrease()` |
| `PRE_AUTHORIZATION_CAPTURE` | `"PRE AUTHORIZATION CAPTURE"` | `preAuthorizationCapture()` |
| `MOTO_SALE` | `"MOTO SALE"` | `motoSale()` |
| `MOTO_REFUND` | `"MOTO REFUND"` | `motoRefund()` · `automaticRefund()` of a MOTO original |
| `MOTO_REVERSAL` | `"MOTO REVERSAL"` | `motoReversal()` |
| `TOKENIZE_CARD` | `"TOKENIZE CARD"` | `tokenizeCard()` |
| `SALE_AND_TOKENIZE_CARD` | `"SALE AND TOKENIZE CARD"` | `sale()` with `SaleAndTokenizeOptions` |
| `TIP_ADJUSTMENT` | `"TIP ADJUSTMENT"` | `tipAdjustment()` |
| `VOID_SALE` | `"SALE VOID"` | `saleReversal()` |
| `TRANSACTION_STATUS` | `"TRANSACTION STATUS"` | `getTransactionStatus()` |
| `UNDEFINED` | `"UNDEFINED"` | — |

</TabItem>

<TabItem value="android-hilite" label="Android (HiLite)">

## Android SDK — `TransactionResult` (HiLite BT)

Identical to Android (PAX) — the same `TransactionResult` class and `endOfTransaction` callback are used regardless of whether the terminal is PAX (native on-device) or HiLite (Bluetooth-connected reader).

```kotlin
override fun endOfTransaction(
    result: TransactionResult,
    device: Device
) {
    if (result.finStatus == FinancialStatus.AUTHORISED) {
        val id = result.transactionID
        val receipt = result.merchantReceipt
    }
}
```

See the **Android (PAX)** tab for the complete field reference — all fields are identical.

</TabItem>

<TabItem value="ios-hilite" label="iOS (HiLite)">

## iOS SDK — `FinanceResponseInfo`

The result is delivered via the `HeftStatusReportDelegate` protocol.

```swift
func responseFinanceStatus(_ info: (any FinanceResponseInfo)!) {
    // statusCode is the SDK communication result — EFT_PP_STATUS_SUCCESS means
    // the terminal transaction completed. Always check finStatus for the payment outcome.
    if info.statusCode == EFT_PP_STATUS_SUCCESS {
        let finStatus = info.finStatus        // "AUTHORISED", "DECLINED", etc.
        let txnId = info.eFTTransactionID     // store for reversals
        let receipt = info.merchantReceipt
    }
}
```

### `FinanceResponseInfo` properties

All fields are strings unless noted. Values are extracted from the terminal's XML response.

| Property | Type | Description |
|---|---|---|
| `statusCode` | Int | SDK communication code — `EFT_PP_STATUS_SUCCESS` (0x0001) on success. See [SDK status codes](#status-codes) below. |
| `status` | String | Raw status string from the terminal. |
| `finStatus` | String | **Primary result indicator.** See [`finStatus` values](#finstatus-values-1) below. |
| `type` | String | Transaction type: `"SALE"` `"REFUND"` `"REVERSAL"` etc. |
| `eFTTransactionID` | String | UUID v4 — GUID. Store for reversals and status queries. |
| `originalEFTTransactionID` | String | Original `eFTTransactionID` for refunds and reversals. |
| `eFTTimestamp` | String | Transaction timestamp. |
| `statusMessage` | String | Human-readable status. |
| `errorMessage` | String | Error detail on failure. |
| `authorisedAmount` | NSInteger | Authorized amount in minor units. |
| `requestedAmount` | String | Requested amount as a string. |
| `totalAmount` | String | Total charged, including tip. |
| `gratuityAmount` | String | Tip amount. |
| `gratuityPercentage` | String | Tip as a percentage string. |
| `dueAmount` | String | Outstanding amount after partial payment. |
| `currency` | String | ISO 4217 currency code. |
| `authorisationCode` | String | Acquirer authorization code. |
| `verificationMethod` | String | `"NOT_REQUIRED"` `"PIN"` `"SIGNATURE"` etc. |
| `cardEntryType` | String | `"ICC"` `"MSR"` `"CNP"` |
| `cardSchemeName` | String | Card network name. |
| `maskedCardNumber` | String | Masked PAN, e.g. `"************1234"`. |
| `expiryDateMMYY` | String | Expiry in `MMYY` format. |
| `cardToken` | String | Token — non-empty only on tokenize operations. |
| `tenderType` | String | `"CREDIT"` `"DEBIT"` |
| `paymentScenario` | String | `"CHIP"` `"CHIPCONTACTLESS"` `"MAGSTRIPE"` etc. |
| `customerLanguagePref` | String | Card language. |
| `mid` | String | Merchant ID. |
| `tid` | String | Terminal ID. |
| `merchantReceipt` | String | Merchant receipt. Three possible forms: (1) a `https://receipts.handpoint.io/...` URL when successfully uploaded; (2) raw HTML if S3 upload failed or for MOTO on-terminal (check `startsWith("<")`); (3) empty string `""` if connection was lost or if `finStatus` is `UNDEFINED`. Handle all three cases. |
| `customerReceipt` | String | Customer receipt. Same three forms as `merchantReceipt` — URL, raw HTML, or empty string `""`. |
| `customerReference` | String | Echoed-back merchant reference from request. |
| `budgetNumber` | String | Budget/installment number (SA acquirers). |
| `chipTransactionReport` | String | Full chip transaction data. |
| `balance` | String | Issuer-returned balance (prepaid/debit cards). |
| `deviceStatus` | DeviceStatus | Terminal state at transaction time. |
| `recoveredTransaction` | Bool | `true` if delivered via terminal recovery loop. |
| `xml` | NSDictionary | Raw XML from the terminal parsed into a key-value dictionary. Internal — use the named properties above instead. |

### `finStatus` values

`finStatus` is a string extracted from the terminal's XML response. The iOS SDK protocol definition (`CmdIds.h`) defines internal codes up to partial approval (0x06). Values `REFUNDED` and `CAPTURED` may appear on `/status` endpoint queries but are not part of the iOS HiLite protocol spec.

| Value | iOS protocol constant | Meaning |
|---|---|---|
| `AUTHORISED` | `EFT_FINANC_STATUS_TRANS_APPROVED` (0x01) | Authorized by the issuer. |
| `DECLINED` | `EFT_FINANC_STATUS_TRANS_DECLINED` (0x02) | Declined by the issuer or gateway. |
| `PROCESSED` | `EFT_FINANC_STATUS_TRANS_PROCESSED` (0x03) | Non-financial operation processed (e.g. `tokenizeCard`). |
| `FAILED` | `EFT_FINANC_STATUS_TRANS_NOT_PROCESSED` (0x04) | Technical failure — check `errorMessage`. |
| `CANCELLED` | `EFT_FINANC_STATUS_TRANS_CANCELLED` (0x05) | Canceled by the cardholder, or reversed automatically by the terminal after host approval — see [Automatic reversals](/reference/terminal-reversals). |
| `PARTIAL_APPROVAL` | `EFT_FINANC_STATUS_TRANS_PARTIAL` (0x06) | Partial approval — `totalAmount` is less than `requestedAmount`. **Not final** — the terminal presents an accept/decline prompt; if declined, the SDK automatically reverses and the outcome changes. Wait at least 60 seconds or until the final result callback fires before treating as settled. US acquirers only. |
| `UNDEFINED` | `EFT_FINANC_STATUS_UNDEFINED` (0x00) | No result received — query the `/status` endpoint. |
| `REFUNDED` | *(no iOS constant)* | May appear on status queries for refunded transactions. |
| `CAPTURED` | *(no iOS constant)* | May appear on status queries for captured pre-authorizations. |
| `IN_PROGRESS` | *(no iOS constant)* | Transaction still being processed — not a final state. Keep polling. |

### SDK status codes {#status-codes}

`statusCode` on `ResponseInfo` uses the `EFT_PP_STATUS_*` constants defined in `CmdIds.h`. The following are the most relevant for transaction result handling:

| Value | Constant | Meaning |
|---|---|---|
| `0x0001` (1) | `EFT_PP_STATUS_SUCCESS` | Operation successful |
| `0x0002` (2) | `EFT_PP_STATUS_INVALID_DATA` | Invalid data in request |
| `0x0003` (3) | `EFT_PP_STATUS_PROCESSING_ERROR` | Processing error |
| `0x0004` (4) | `EFT_PP_STATUS_COMMAND_NOT_ALLOWED` | Operation not allowed |
| `0x0011` (17) | `EFT_PP_STATUS_INPUT_TIMEOUT` | Cardholder input timed out |
| `0x0012` (18) | `EFT_PP_STATUS_USER_CANCELLED` | Cardholder canceled |
| `0x0013` (19) | `EFT_PP_STATUS_INVALID_SIGNATURE` | Signature rejected |
| `0x0027` (39) | `EFT_PP_STATUS_CARD_CANCELLED` | Card canceled |
| `0x0028` (40) | `EFT_PP_STATUS_CARD_BLOCKED` | Card blocked |
| `0x0035` (53) | `EFT_PP_STATUS_PARTIAL_APPROVAL` | Partial approval |

:::note
The check `info.statusCode == EFT_PP_STATUS_SUCCESS` tests whether the SDK operation itself succeeded (terminal communication, protocol). A successful SDK operation can still have `finStatus == "DECLINED"` — always check `finStatus` for the payment outcome.
:::

</TabItem>

<TabItem value="cordova" label="Cordova">

## Cordova — result callback object

The result is delivered to the success callback as a JavaScript object.

```javascript
handpoint.sale(
  { amount: 1000, currency: "USD" },
  function(result) {
    if (result.finStatus === 'AUTHORISED') {
      const id = result.EFTTransactionID;   // store for reversals
      const total = result.totalAmount;
      const receipt = result.merchantReceipt;
    }
  },
  function(error) { console.error(error); }
);
```

### Result object fields

| Field | Type | Description |
|---|---|---|
| `EFTTransactionID` | string | UUID v4 — GUID. |
| `originalEFTTransactionID` | string | Original `EFTTransactionID` for refunds/reversals. |
| `transactionReference` | string | UUID v4 echoed from request. |
| `finStatus` | string | Primary result indicator — see [`finStatus` values](#finstatus-values-2) below. |
| `type` | string | `"SALE"` `"REFUND"` `"REVERSAL"` `"PRE_AUTHORIZATION"` etc. |
| `statusMessage` | string | Human-readable status. |
| `errorMessage` | string | Error detail on failure. |
| `requestedAmount` | number | Requested amount in minor units. |
| `totalAmount` | number | Total including tip, in minor units. |
| `tipAmount` | number | Tip amount in minor units. |
| `currency` | string | ISO 4217 currency code. |
| `cardEntryType` | string | `"ICC"` `"MSR"` `"CNP"` |
| `paymentScenario` | string | `"CHIP"` `"CHIPCONTACTLESS"` `"MAGSTRIPE"` etc. |
| `tenderType` | string | `"CREDIT"` `"DEBIT"` `"PREPAID"` `"NOT_SET"` |
| `verificationMethod` | string | `"NOT_REQUIRED"` `"PIN"` `"SIGNATURE"` etc. |
| `cardSchemeName` | string | Card network name. |
| `maskedCardNumber` | string | Masked PAN. |
| `expiryDateMMYY` | string | Expiry in `MMYY` format. |
| `cardToken` | string | Token (tokenization operations only). |
| `authorisationCode` | string | Acquirer authorization code. |
| `issuerResponseCode` | string | ISO 8583 issuer response code. |
| `rrn` | string | Retrieval reference number. |
| `mid` | string | Merchant ID. |
| `tid` | string | Terminal ID. |
| `merchantName` | string | Merchant name. |
| `merchantAddress` | string | Merchant address. |
| `aid` | string | EMV Application Identifier. |
| `tvr` | string | Terminal Verification Results. |
| `tsi` | string | Transaction Status Information. |
| `iad` | string | Issuer Application Data. |
| `arc` | string | Authorization Response Code. |
| `customerReference` | string | Echoed-back merchant reference. |
| `merchantReceipt` | string | Merchant receipt. Three possible forms: (1) a `https://receipts.handpoint.io/...` URL when successfully uploaded; (2) raw HTML if S3 upload failed or for MOTO on-terminal (check `startsWith("<")`); (3) empty string `""` if connection was lost or if `finStatus` is `UNDEFINED`. Handle all three cases. |
| `customerReceipt` | string | Customer receipt. Same three forms as `merchantReceipt` — URL, raw HTML, or empty string `""`. |
| `deviceStatus` | object | Terminal state — same sub-fields as Cloud API. |
| `recoveredTransaction` | boolean | `true` if delivered via recovery loop. |

### `finStatus` values

| Value | Meaning |
|---|---|
| `AUTHORISED` | Authorized by the issuer. |
| `DECLINED` | Declined by the issuer or gateway. |
| `CANCELLED` | Canceled by the cardholder at the terminal, or reversed automatically by the terminal after host approval — see [Automatic reversals](/reference/terminal-reversals). |
| `FAILED` | Technical failure — check `errorMessage`. |
| `UNDEFINED` | No result received — query the `/status` endpoint. |
| `PARTIAL_APPROVAL` | Partial approval — `totalAmount` is less than `requestedAmount`. **Not final** — the terminal presents an accept/decline prompt; if declined, the SDK automatically reverses and the outcome changes. Wait at least 60 seconds or until the final result callback fires before treating as settled. US acquirers only. |
| `REFUNDED` | Transaction was subsequently refunded. |
| `PROCESSED` | Non-financial operation processed (e.g. `tokenizeCard`). |
| `CAPTURED` | Pre-authorization was captured. |
| `IN_PROGRESS` | Transaction is still being processed — not a final state. Keep polling. |

</TabItem>

</Tabs>
