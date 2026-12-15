# SDK Operations → TXN Feed / Analytics Mapping

End-to-end developer reference: for every Handpoint SDK operation, this document shows the exact method call per platform, the V2T action it produces, and the fields that appear in the **TXN Feed API** (queen-api-dev) and **analytics** (Keen.IO / cardstream-analytics-dev).

For the internal pipeline detail (V2T → TxnType → logstash name logic), see `TRANSACTION_MAPPING.md`.

> **Verified 2026-12-15** against queen-api 2.12.0 (prod) and production data: §3 (fields), §4 (lookups), §5 (status), §8 (names) and the TXN Feed results in §2. The SDK method names and the analytics (Keen.IO) sections were not re-checked. The public reference is `docs/back-office/transaction-feed-api.md`.

---

## 1. Pipeline Overview

Which SDK connects to which pipeline and which TXN Feed index to query:

| SDK / Integration | Gateway | OpenSearch index | TXN Feed `transactionStreams` |
|---|---|---|---|
| Android SDK (Bluetooth) | viscus-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| Android SDK (Cloud / PAX) | viscus-dev via cloudapi-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| iOS SDK | viscus-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| Windows C# SDK | viscus-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| JS Cloud SDK | cloudapi-dev → viscus-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| Cordova Plugin | viscus-dev (V2T) | `txn_feed` | `["handpoint"]` (default) |
| PHP Online Payments SDK | CardStream gateway | `txn_cardstream` | `["ecommerce"]` — must be explicit |
| Web checkout (CardStream) | CardStream gateway | `txn_cardstream` | `["ecommerce"]` — must be explicit |

**Analytics (Keen.IO):** All card-present + MOTO transactions (via viscus-capture → analytics-sender-dev). Not exposed externally. ECOM is not in Keen.IO.

---

## 2. Cross-Platform Operation Matrix

Method names for each transaction operation across all device SDKs.

> Amount is always in **minor units** (integer): €12.50 → `1250`. Currency is ISO 4217.

### Sale

| Platform | Method | Key Parameters |
|---|---|---|
| **Android** | `api.sale(amount, currency)` | `BigInteger amount`, `Currency currency`, optional `SaleOptions` |
| **iOS** | `[client saleWithAmount:currency:cardholder:reference:]` | `NSInteger amount`, `HPACurrency`, cardholder name, reference |
| **Windows C#** | `hapi.Sale(amount, currency)` | `BigInteger amount`, `Currency currency`, optional `Dictionary<string,string> map` |
| **JS Cloud** | `handpoint.sale(amount, currency, options, statusCb)` | `Number amount`, `String currency`, returns `Promise<TransactionResult>` |
| **Cordova** | `cordova.plugins.Handpoint.sale(config, success, error)` | `config.amount`, `config.currency` |

**V2T action:** `PAYMENT_REQUEST` (MSR) or `AUTHORIZATION_REQUEST` (EMV chip)

In the TXN Feed an approved sale is **one record** (`action` `AUTHORIZATION_REQUEST`, `isSingleEmvMessage` `true`). Production had no two-leg sale records (`isSingleEmvMessage` `false` on an `AUTHORIZATION_REQUEST`, or `Authorization Granted`) between 2026-11-15 and 2026-12-14 on any acquirer.

**TXN Feed result:**

| `paymentScenario` | `name` | `type` | `status` |
|---|---|---|---|
| `CHIP` (approved) | `"EMV Sale"` | `"Sale"` | 200 |
| `CHIPCONTACTLESS` (approved) | `"EMV Sale"` | `"Sale"` | 200 |
| `MAGSTRIPE` (approved) | `"MSR Sale"` | `"Sale"` | 200 |
| `CHIP` (declined) | `"Declined EMV Sale"` | `"Sale"` | 403 (issuer decline), 400 / 408 / 500 (not completed) |
| `MAGSTRIPE` (declined) | `"Declined MSR Sale"` | `"Sale"` | as above |

`status` is a JSON **string** (`"200"`). A `Declined …` name with `408` is a timeout, not an issuer decline: use `status` for the outcome.

---

### Sale and Tokenize

| Platform | Method |
|---|---|
| **Android** | `api.saleAndTokenizeCard(amount, currency)` |
| **Windows C#** | `hapi.SaleAndTokenizeCard(amount, currency)` |
| **JS Cloud** | `handpoint.saleAndTokenization(amount, currency, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.saleAndTokenizeCard(config, success, error)` |

**V2T action:** `PAYMENT_COMPLETION_REQUEST` with tokenization flag

**TXN Feed result:** Same as Sale. Card token returned in `cardToken` field of `TransactionResult`.

---

### Refund

| Platform | Method | Notes |
|---|---|---|
| **Android** | `api.refund(amount, currency)` | Standalone (unlinked) |
| **Android** | `api.refund(amount, currency, originalTransactionID)` | Linked refund |
| **iOS** | `[client refundWithAmount:currency:cardholder:reference:]` | |
| **Windows C#** | `hapi.Refund(amount, currency)` | |
| **Windows C#** | `hapi.Refund(amount, currency, originalTransactionID)` | Linked |
| **JS Cloud** | `handpoint.refund(amount, currency, originalTransactionId, options, statusCb)` | |
| **Cordova** | `cordova.plugins.Handpoint.refund(config, success, error)` | |

**V2T action:** `REFUND_REQUEST`

**TXN Feed result:**

| `paymentScenario` | `name` | `type` | `status` |
|---|---|---|---|
| `CHIP` / `CHIPCONTACTLESS` (approved) | `"EMV Refund"` | `"Refund"` | 200 |
| `MAGSTRIPE` (approved) | `"MSR Refund"` | `"Refund"` | 200 |
| `CHIP` (declined) | `"Declined EMV Refund"` | `"Refund"` | 403 / 400 / 408 / 500 |
| `MAGSTRIPE` (declined) | `"Declined MSR Refund"` | `"Refund"` | 403 / 400 / 408 / 500 |

A linked refund has `referenceObject.guid` = the sale's `guid`. An unlinked refund has `referenceObject` `{}`. On OMNIPAY a refund gets its own RRN.

> **TNS protocol exception:** On TNS terminals, refunds appear as `"Sale Reversal"` with `type: "Reversal"`. See `TRANSACTION_MAPPING.md §Special Cases`.

---

### Automatic Refund (Android only)

| Platform | Method |
|---|---|
| **Android** | `api.automaticRefund(originalTransactionID)` |
| **Android** | `api.automaticRefund(amount, currency, originalTransactionID)` (partial) |

Behaves identically to a linked refund in the TXN Feed.

---

### Sale Reversal (Void)

| Platform | Method |
|---|---|
| **Android** | `api.saleReversal(amount, currency, originalTransactionID)` |
| **iOS** | `[client reversalWithAmount:currency:cardholder:reference:originalReference:]` |
| **Windows C#** | `hapi.SaleReversal(amount, currency, originalTransactionID)` |
| **JS Cloud** | `handpoint.saleReversal(amount, currency, originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.saleReversal(config, success, error)` |

**V2T action:** `REVERSAL_REQUEST`

**TXN Feed result:** `name: "Sale Reversal"`, `type: "Reversal"`, `status: "200"`, `referenceObject.guid` = the sale's `guid`. On OMNIPAY the reversal carries the sale's RRN and `acquirerTid`.

---

### Refund Reversal (Void Refund)

| Platform | Method |
|---|---|
| **Android** | `api.refundReversal(amount, currency, originalTransactionID)` |
| **Windows C#** | `hapi.RefundReversal(amount, currency, originalTransactionID)` |
| **JS Cloud** | `handpoint.refundReversal(amount, currency, originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.refundReversal(config, success, error)` |

**V2T action:** `REVERSAL_REQUEST`

**TXN Feed result:** `name: "Refund Reversal"`, `type: "Reversal"`, `status: 200`

---

### Pre-Authorization

| Platform | Method |
|---|---|
| **Android** | `api.preAuthorization(amount, currency)` |
| **Windows C#** | `hapi.PreAuthorization(amount, currency)` |
| **JS Cloud** | `handpoint.preAuthorization(amount, currency, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.preAuthorization(config, success, error)` |

**V2T action:** `PREAUTHORIZATION_REQUEST`

**TXN Feed result:** `name: "Pre-authorization"`, `type: "Pre-authorization"`, `status: 200`

**SDK `finStatus`:** `AUTHORISED_DEFERRED` (SDK 7.1012+) or `AUTHORISED`

---

### Pre-Authorization Increase

| Platform | Method |
|---|---|
| **Android** | `api.preAuthorizationIncrease(amount, currency, originalTransactionID)` |
| **Windows C#** | `hapi.PreAuthorizationIncrease(amount, currency, originalTransactionID)` |
| **JS Cloud** | `handpoint.preAuthorizationIncrease(amount, currency, originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.preAuthorizationIncrease(config, success, error)` |

**V2T action:** `PREAUTHORIZATION_INCREASE_REQUEST`

**TXN Feed result:** `name: "Incremental Authorization"`, `type: "Incremental Authorization"`, `status: 200`

---

### Pre-Authorization Capture

| Platform | Method |
|---|---|
| **Android** | `api.preAuthorizationCapture(amount, currency, originalTransactionID)` |
| **Windows C#** | `hapi.PreAuthorizationCapture(amount, currency, originalTransactionID)` |
| **JS Cloud** | `handpoint.preAuthorizationCapture(amount, currency, originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.preAuthorizationCapture(config, success, error)` |

**V2T action:** `PREAUTHORIZATION_CAPTURE_REQUEST`

**TXN Feed result:** `name: "Pre-authorization Capture"`, `type: "Pre-authorization Capture"`, `status: 200`

**SDK `finStatus`:** `CAPTURED` or `AUTHORISED`

---

### Pre-Authorization Reversal

| Platform | Method |
|---|---|
| **Android** | `api.preAuthorizationReversal(originalTransactionID)` |
| **Windows C#** | `hapi.PreAuthorizationReversal(originalTransactionID)` |
| **JS Cloud** | `handpoint.preAuthorizationReversal(originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.preAuthorizationReversal(config, success, error)` |

**V2T action:** `REVERSAL_REQUEST` (referencing original PREAUTHORIZATION)

**TXN Feed result:** `name: "Pre-authorization Reversal"`, `type: "Reversal"`, `status: 200`

---

### Tip Adjustment

| Platform | Method |
|---|---|
| **Android** | `api.tipAdjustment(tipAmount, currency, originalTransactionID)` → returns `FinancialStatus` directly |
| **Windows C#** | `await hapi.TipAdjustment(tipAmount, originalTransactionID)` → `Task<FinancialStatus>` |
| **JS Cloud** | `handpoint.tipAdjustment(amount, guid)` → `Promise` |

> **Note:** Tip adjustment does NOT go through the normal `endOfTransaction` callback. On Android the result is the direct return value; on C# it is an awaitable Task.

**V2T action:** `TIP_ADJUSTMENT_REQUEST`

**TXN Feed result:** `name: "Tip Adjustment"`, `type: "Tip Adjustment"`, `status: 200`

---

### Tokenize Card

| Platform | Method |
|---|---|
| **Android** | `api.tokenizeCard()` |
| **Windows C#** | `hapi.TokenizeCard()` |
| **JS Cloud** | `handpoint.tokenizeCard(options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.tokenizeCard(config, success, error)` |

**V2T action:** `CARDTOKENIZATION_REQUEST`

**TXN Feed result:** `name: "Card Tokenization"`, `type: "Token"`, `status: 200`

**SDK result field:** `transactionResult.cardToken` contains the token string.

---

### Card PAN

| Platform | Method |
|---|---|
| **Android** | `api.cardPan()` |
| **JS Cloud** | `handpoint.cardPan(options, statusCb)` |

**V2T action:** `CARDPAN_REQUEST`

**TXN Feed result:** `name: "Card Pan"`, `type: "Card Pan"`, `status: 200`

---

### MOTO Sale

| Platform | Method |
|---|---|
| **Android** | `api.motoSale(amount, currency, MoToOptions)` |
| **Windows C#** | `hapi.MoToSale(amount, currency)` |
| **JS Cloud** | `handpoint.moToSale(amount, currency, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.motoSale(config, success, error)` |

`MoToOptions` / `options` includes the card number, expiry, CVV — cardholder not physically present.

**V2T action:** `MOTO_SALE_REQUEST`

**TXN Feed result:** `name: "Card Not Present Sale"`, `type: "Card Not Present Sale"`, `status: 200`, `paymentScenario: "MOTO"`

---

### MOTO Refund

| Platform | Method |
|---|---|
| **Android** | `api.moToRefund(amount, currency, originalTransactionId, MoToOptions)` |
| **Windows C#** | `hapi.MoToRefund(amount, currency, originalTransactionID)` |
| **JS Cloud** | `handpoint.moToRefund(amount, currency, originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.motoRefund(config, success, error)` |

**V2T action:** `MOTO_REFUND_REQUEST`

**TXN Feed result:** `name: "Card Not Present Refund"`, `type: "Card Not Present Refund"`, `status: 200`

---

### MOTO Reversal

| Platform | Method |
|---|---|
| **Android** | `api.moToReversal(originalTransactionId, ...)` |
| **Windows C#** | `hapi.MoToReversal(originalTransactionID)` |
| **JS Cloud** | `handpoint.moToReversal(originalTransactionId, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.motoReversal(config, success, error)` |

**V2T action:** `MOTO_REVERSAL_REQUEST`

**TXN Feed result:** `name: "Card Not Present Reversal"`, `type: "Card Not Present Reversal"`, `status: 200`

---

### MOTO Pre-Authorization

| Platform | Method |
|---|---|
| **Android** | `api.motoPreauthorization(amount, currency, MoToOptions)` |
| **Windows C#** | `hapi.moToPreAuthorization(amount, currency)` |
| **JS Cloud** | `handpoint.moToPreAuthorization(amount, currency, options, statusCb)` |
| **Cordova** | `cordova.plugins.Handpoint.motoPreauthorization(config, success, error)` |

**V2T action:** `MOTO_PREAUTH_REQUEST`

**TXN Feed result:** `type` and `name` are empty strings — the logstash config has no mapping for `MOTO_PREAUTH_REQUEST`. TxnType stored as `"Preauthorization"`. See `TRANSACTION_MAPPING.md §Special Cases`.

---

### ECOM (PHP SDK / CardStream direct)

The PHP SDK does not produce V2T messages. Transactions go directly to the CardStream gateway.

```php
// Direct integration
$response = Gateway::directRequest([
    'merchantID'  => 12345,
    'action'      => 'SALE',
    'type'        => 1,
    'currencyCode'=> 978,         // EUR
    'amount'      => 1250,        // €12.50 in minor units
    'cardNumber'  => '4929...',
    'orderRef'    => 'order-001',
    'remoteAddress' => $_SERVER['REMOTE_ADDR'],
    'threeDSRedirectURL' => 'https://yoursite.com/3ds-callback',
]);
```

**Response code:** `$response['responseCode'] == 0` → success (not HTTP status — CardStream-specific).

**TXN Feed result (via cardstream-analytics-dev):**

| CardStream `action` | Success (`rc=0`) | Declined (`rc≠0`) | Canceled |
|---|---|---|---|
| `SALE` | `"Ecom Sale"` | `"Ecom Declined Sale"` | `"Ecom Canceled Sale"` |
| `REFUND` | `"Ecom Refund"` | `"Ecom Declined Refund"` | — |
| `PREAUTH` | `"Ecom Preauth"` | — | `"Ecom Canceled Preauth"` |
| `CAPTURE` | `"Ecom Capture"` | `"Ecom Declined Capture"` | — |

`paymentScenario` is always `"ECOM"`. Query with `transactionStreams: ["ecommerce"]`.

**`terminalSerialNumber`:** Synthetic — `"ecom-<merchantIdAlpha>"` (no physical device).

---

## 3. SDK TransactionResult Fields → TXN Feed API Fields

The SDK `TransactionResult` and a TXN Feed record describe the same transaction, but the field names, units and
formats differ. TXN Feed field names are the exact names returned by `POST /transactions` and used in `filters`.

| SDK field (`TransactionResult`) | TXN Feed field | Notes |
|---|---|---|
| `eFTTransactionID` | `guid` | The Handpoint transaction ID. Unique. `GET /transactions/{guid}` |
| `transactionReference` | `transactionReference` | Not unique: can repeat, and is empty on some acquirers' follow-ups |
| `originalEFTTransactionID` | `referenceObject.guid` | `referenceObject` = `{ guid, action, status }` of the original; `{}` on originals and unlinked refunds |
| `type` | `type`, `name`, `action` | e.g. `Sale` / `EMV Sale` / `AUTHORIZATION_REQUEST` (see §8) |
| `finStatus` | `status` | String: `"200"` approved, `"403"` declined, `"400"` / `"404"` / `"408"` / `"500"` not completed. There is no `finStatus` in the feed |
| `issuerResponseCode` | `issuerResponseCode` | |
| `statusMessage` | `responseText` | Acquirer text, e.g. `Approved or completed successfully` (not the SDK's display text) |
| `totalAmount` | `amount` | **Major units**, decimal string (`"3.50000"`), **tip included**. SDK amounts are minor units |
| `requestedAmount` | — | Not in the feed |
| `tipAmount` | `tipAmount` | Major units, string. Can be `null` |
| `taxAmount`, `surcharge` | `taxAmount`, `surchargeAmount` | Only on fee-mitigation merchants, with a `fee` object |
| `currency` | `currCode` | ISO 4217 alpha (`"EUR"`). A `currency` filter is ignored: filter on `currCode` |
| `cardSchemeName` | `cardTypeId` | `Visa`, `MasterCard`, `American Express`, `Maestro`… |
| `maskedCardNumber` | `maskedCardNumber` | First 6 + last 4 |
| `expiryDateMMYY` | `expiryDateMMYY` | |
| `cardToken` | `cardToken`, `maskedCardToken`, `cardTokenProvider` | Set when tokenization was used; provider for wallets |
| `cardEntryType` / `paymentScenario` | `paymentScenario` | `CHIP`, `CHIPCONTACTLESS`, `MAGSTRIPE`, `MOTO` |
| `mid` | `acquirerMid` (and `agreementNumber`) | Same value on OMNIPAY. DEMO merchants: a placeholder |
| `tid` | `acquirerTid` | DEMO merchants: the text `ACQUIRER_TID` |
| `authorisationCode` | `approvalCode` | DEMO merchants: always `123456` |
| `rrn` | `issuerRetrievalReferenceNumber` | Not unique across merchants: match on `acquirerMid` + RRN. DEMO: empty on refunds and reversals |
| `batchNumber` | `batchNum` | Depends on the acquirer (absent on OMNIPAY) |
| `efttimestamp` | `serverDateTime` | `yyyyMMddHHmmss`, UTC. `@timestamp` = when the record was stored in the feed |
| `merchantName` | `merchantName` | `merchantId` = Handpoint merchant ID |
| `customerReference` | `customerReference` | |
| `metadata` / `customFields` | `customFields.entry[]` | `[{ key, value }]`, e.g. key `metadata2` |
| `deviceStatus.serialNumber` | `terminalSerialNumber` | `deviceType` = terminal model, e.g. `PAXA920PRO` |
| `deviceStatus.applicationVersion` | `softwareVersion` | `sdkVersion` = SDK version |
| — | `storeAndForward` | Boolean |
| `aid`, `tvr`, `tsi`, `iad`, `arc`, `applicationLabel`, `verificationMethod`, `cardHolderName` | — | **Not in the feed** (no EMV data) |
| `merchantReceipt`, `customerReceipt`, `signatureUrl` | — | **Not in the feed** |

---

## 4. How to Look Up an SDK Transaction in TXN Feed

All requests use the header `AnalyticsApiKey: <merchant key>` (the merchant's Cloud API key). Base URL
`https://txnfeed.handpoint.com` (staging `https://txnfeed.handpoint.io`). There is no `Authorization: Bearer` header.

### By `eFTTransactionID` (GUID)

```http
GET https://txnfeed.handpoint.com/transactions/{guid}
AnalyticsApiKey: <merchant key>
```

No dates needed. Several at once: `GET /transactions/guids?listOfGuids=a,b`.

### By `transactionReference` (real-time status check)

`transactionReference` must be saved **before** the transaction completes (it is returned from `sale()` / `OperationStartResult`). Used for polling:

```javascript
// JS Cloud SDK
const status = await handpoint.getTransactionStatus(transactionReference);
```

```csharp
// Windows C#
var result = hapi.GetTransactionStatus(transactionReference);
```

This calls the Cloud API's status endpoint, which queries viscus directly — not the TXN Feed index. To find it in the
feed, filter on it: `{ "field": "transactionReference", "value": "<uuid>" }` (see below).

### By date range and terminal

```json
POST https://txnfeed.handpoint.com/transactions
{
  "startDate": "20240601000000",
  "endDate":   "20240630235959",
  "dummy": "NO",
  "terminalSerialNumbers": ["1234567890"],
  "filters": [{ "field": "name", "value": "EMV Sale" }],
  "orderBy": [{ "value": "serverDateTime", "order": "asc" }],
  "limit": 1000
}
```

- `startDate` / `endDate`: exactly 14 characters, `yyyyMMddHHmmss`, UTC, both inclusive.
- `filters`: `[{ "field", "value" }]`, `value` one string, plain field name (no `.keyword`), exact and
  case-sensitive, combined with AND.
- `orderBy`: `[{ "value", "order" }]`, not `field`.
- `dummy`: always send it (`"NO"`, `"INCLUDE"`, `"ONLY"`). When omitted, DEMO transactions are included (API-242).
- More than `limit` matches: page with `searchAfter` + `searchAfterGuid` (= the response's `lastSortGuid`).
  `initPosition` past 10,000 returns an empty 200.

### ECOM transactions

ECOM data is in a separate index. Must explicitly include `"ecommerce"` stream:

```json
{
  "startDate": "20240601000000",
  "endDate":   "20240630235959",
  "transactionStreams": ["ecommerce"]
}
```

Or to query both card-present and ECOM together (card present in `results`, ECOM in `ecommerceResults`):

```json
{ "transactionStreams": ["handpoint", "ecommerce"] }
```

---

## 5. `finStatus` → TXN Feed `status` Mapping

The SDK `FinancialStatus` does not directly appear in the TXN Feed. It maps to an HTTP status code and a viscus internal status string.

| SDK `finStatus` | Viscus internal status | TXN Feed `status` (HTTP) | Meaning |
|---|---|---|---|
| `AUTHORISED` | `Pending` or `Completed` | 200 | Approved |
| `REFUNDED` | `Pending` | 200 | Refund approved |
| `CAPTURED` | `Completed` | 200 | Pre-auth capture approved |
| `PARTIAL_APPROVAL` | `Pending` | 200 | Partial amount approved |
| `AUTHORISED_DEFERRED` | `Completed` | 200 | Pre-auth hold placed |
| `DECLINED` | `Decline` | 403 | Issuer declined |
| `FAILED` | `Error` | 408 / 500 | Comms or processing failure |
| `CANCELLED` | `Completed` (cancellation) or `Error` | 200 / 4xx | Operator cancelled or timeout |
| `PROCESSED` | `Completed` | 200 | Generic non-financial operation |
| `IN_PROGRESS` | *(not yet in DB)* | — | Transaction still processing |
| `UNDEFINED` | *(not yet in DB)* | — | Unresolved initial state |

> `status` is a JSON string in responses (`"200"`) and is filtered as a number (`"200"` in `filters`). Use `status`, not `name`: `Declined EMV Sale` also appears with `408`, `500` and `400`.
>
> **Authorization Granted:** a viscus status for the first leg of a two-message EMV flow. No such records were in the production feed between 2026-11-15 and 2026-12-14 (all acquirers), so a reporting client sees one record per sale.

---

## 6. Analytics (Keen.IO) Event Mapping

Handled by `analytics-sender-dev`. Reads from `transaction_info` table (same source as Logstash). Internal use only — not exposed via API.

| SDK operation | Keen.IO collection | Sent? | Notes |
|---|---|---|---|
| Any card-present sale | `transactions` | Yes | |
| Refund | `transactions` | Yes | |
| Reversal / void | `transactions` | Yes | |
| Pre-auth | `transactions` | Yes | |
| Pre-auth capture | `transactions` | Yes | |
| Tip adjustment | `transactions` | Yes | |
| Tokenize card | `transactions` | Yes | |
| **Double-message EMV first leg** | — | **No** | Filtered out to prevent double-counting. Only the `PAYMENT_COMPLETION_REQUEST` leg is sent. |
| MOTO | `transactions` | Yes | |
| ECOM (CardStream) | — | **No** | Handled separately by `cardstream-analytics-dev`, NOT sent to Keen.IO |

---

## 7. Connection Method → Terminal Type

The connection method determines which protocol path is used internally.

| SDK Connection | Terminal type | How identified | Internal path |
|---|---|---|---|
| `BLUETOOTH` | HiLites / Datecs | Device MAC address | Direct BT → viscus V2T |
| `ANDROID_PAYMENT` | Built-in Android POS | No separate device object | Local Android → viscus V2T |
| `CLOUD` / `CLOUD_PROXY` | PAX SmartPOS | Serial number (e.g. `"PAX-1234567"`) | JS/Cloud SDK → cloudapi-dev → viscus V2T |
| `USB` | Desktop PIN pad | USB serial | USB → viscus V2T |
| PHP / Web checkout | No physical device | Merchant ID | CardStream gateway (no V2T) |

---

## 8. Complete Operation → TXN Feed Name Quick Reference

Full lookup from operation + outcome → TXN Feed `name` and `type`:

| Operation | finStatus | paymentScenario | `name` | `type` |
|---|---|---|---|---|
| Sale | AUTHORISED | CHIP / CHIPCONTACTLESS | `"EMV Sale"` | `"Sale"` |
| Sale | AUTHORISED | MAGSTRIPE | `"MSR Sale"` | `"Sale"` |
| Sale | DECLINED / FAILED | CHIP | `"Declined EMV Sale"` (`status` 403, or 400 / 408 / 500) | `"Sale"` |
| Sale | DECLINED | MAGSTRIPE | `"Declined MSR Sale"` | `"Sale"` |
| Sale | PARTIAL_APPROVAL | any | `"MSR Sale"` / `"EMV Sale"` | `"Sale"` |
| Refund | AUTHORISED / REFUNDED | CHIP | `"EMV Refund"` | `"Refund"` |
| Refund | AUTHORISED / REFUNDED | MAGSTRIPE | `"MSR Refund"` | `"Refund"` |
| Refund | DECLINED | CHIP | `"Declined EMV Refund"` | `"Refund"` |
| Refund (TNS protocol) | AUTHORISED | any | `"Sale Reversal"` | `"Reversal"` |
| Sale Reversal | AUTHORISED | any | `"Sale Reversal"` | `"Reversal"` |
| Refund Reversal | AUTHORISED | any | `"Refund Reversal"` | `"Reversal"` |
| Sale Cancellation | CANCELLED | any | `"Sale Cancellation"` | `"Cancellation"` |
| Pre-Auth | AUTHORISED_DEFERRED | CHIP | `"Pre-authorization"` | `"Pre-authorization"` |
| Pre-Auth | DECLINED | CHIP | `"Declined Pre-authorization"` | `"Pre-authorization"` |
| Pre-Auth Increase | AUTHORISED | CHIP | `"Incremental Authorization"` | `"Incremental Authorization"` |
| Pre-Auth Capture | CAPTURED | CHIP | `"Pre-authorization Capture"` | `"Pre-authorization Capture"` |
| Pre-Auth Reversal | AUTHORISED | any | `"Pre-authorization Reversal"` | `"Reversal"` |
| Pre-Auth Capture Reversal | — | any | `"Pre-authorization Capture Reversal"` | `"Reversal"` |
| Tip Adjustment | AUTHORISED | any | `"Tip Adjustment"` | `"Tip Adjustment"` |
| Tokenize Card | AUTHORISED | any | `"Card Tokenization"` | `"Token"` |
| Card PAN | AUTHORISED | any | `"Card Pan"` | `"Card Pan"` |
| MOTO Sale | AUTHORISED | MOTO | `"Card Not Present Sale"` | `"Card Not Present Sale"` |
| MOTO Sale | DECLINED | MOTO | `"Declined Card Not Present Sale"` | `"Card Not Present Sale"` |
| MOTO Refund | AUTHORISED | MOTO | `"Card Not Present Refund"` | `"Card Not Present Refund"` |
| MOTO Reversal | AUTHORISED | MOTO | `"Card Not Present Reversal"` | `"Card Not Present Reversal"` |
| MOTO Cancellation | CANCELLED | MOTO | `"Card Not Present Cancellation"` | `"Card Not Present Cancellation"` |
| MOTO Pre-Auth | AUTHORISED | MOTO | *(empty — no logstash mapping)* | `""` |
| ECOM Sale | — | ECOM | `"Ecom Sale"` | `"ECOM SALE"` |
| ECOM Sale (declined) | — | ECOM | `"Ecom Declined Sale"` | `"ECOM DECLINED SALE"` |
| ECOM Sale (canceled) | — | ECOM | `"Ecom Canceled Sale"` | `"ECOM CANCELED SALE"` |
| ECOM Refund | — | ECOM | `"Ecom Refund"` | `"ECOM REFUND"` |
| ECOM Pre-Auth | — | ECOM | `"Ecom Preauth"` | `"ECOM PREAUTH"` |
| ECOM Capture | — | ECOM | `"Ecom Capture"` | `"ECOM CAPTURE"` |

---

## 9. Platform-Specific Notes

### Android SDK

- `OperationStartResult.transactionReference` — save this **immediately** when the operation starts, before any callbacks arrive. It is required for `getTransactionStatus()` recovery.
- `endOfTransaction(TransactionResult result)` is the primary callback. Check `result.finStatus` first; then `result.type` to identify the operation.
- `InitialisationComplete` event must fire before the first transaction can be called — calling `sale()` before the device is ready returns `OperationStartResult.Result = OPERATION_NOT_PERMITTED`.
- Store-and-forward transactions set `result.storeAndForward = "1"` — the TXN Feed name and type are identical to online transactions.

### iOS SDK

- Uses Objective-C delegate pattern: implement `responseFinanceStatus:` to receive `FinanceResponseInfo`.
- `FinanceResponseInfo` has the same field set as Android's `TransactionResult` — use `transactionID` for the Handpoint GUID.
- `isTransactionResultPending` on `HeftClient` indicates a result has not yet been retrieved after reconnecting.

### Windows C# SDK

- `Sale()` returns `OperationStartResult` synchronously; the actual result arrives asynchronously via the `Events.Required.EndOfTransaction(TransactionResult result)` interface method.
- `TipAdjustment()` is the only method that returns `Task<FinancialStatus>` directly (awaitable).
- **Express Mode** (`Express` project): simplified single-terminal wrapper for quick integrations.

### JavaScript Cloud SDK

- All transaction methods return a `Promise<TransactionResult>`.
- The `transactionStatusCallback` parameter is called with intermediate status updates (useful for displaying progress).
- `init()` must be called first — it connects to the Handpoint Pusher channel and returns the list of available devices.
- `connect(deviceName)` where `deviceName` is in the format `"deviceType-serialNumber"` (e.g. `"A920-123456789"`).
- `pendingEotCallback` passed to `init()` fires if a previous transaction completed while the app was disconnected.

### Cordova Plugin

- Event-driven: register a handler with `cordova.plugins.Handpoint.setEventHandler(fn)` before calling any operation.
- `endOfTransaction` event is fired with the `TransactionResult` JSON object.
- Supports Android, iOS, and Windows platforms from a single JS API.
- `setup(ssKey, currency, success, error)` must be called before any transaction. The `ssKey` is the terminal's Shared Secret Key.

### PHP SDK (ECOM)

- Does **not** produce V2T messages — transactions bypass viscus-dev entirely.
- 3DS flow: initial `directRequest` → ACS redirect (if `rc == 0x1010A`) → cardholder authenticates on bank page → callback POST → verify with `Gateway::verifyResponse()`.
- `signature` field = HMAC-SHA256 of sorted request params using `merchantSecret` as key. `Gateway::sign()` builds this automatically.
- Results appear in TXN Feed only after `cardstream-analytics-dev` polls CardStream (up to 60-second delay).

---

## Related Documents

| Document | Covers |
|---|---|
| `TRANSACTION_MAPPING.md` | Full internal pipeline: V2T actions → TxnType → viscus status → logstash `name` logic; special cases |
| `GLOSSARY.md` | Industry terms and Handpoint platform terms |
| `PROTOCOL_CAPABILITIES.md` | Which protocols support which operations (pre-auth, MOTO, tokenization, etc.) |
| `ACQUIRER_CREATION_GUIDE.md` | How to configure acquirers and card reader config templates in TMS |
