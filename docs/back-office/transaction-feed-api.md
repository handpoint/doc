---
title: Transaction Feed API
sidebar_position: 2
description: Query processed card-present transactions for a merchant — search by date, terminal and field filters, page through large results, keep a reporting system in sync, look up by ID or reference.
---

# Transaction Feed API

:::info Available with any integration path
The Transaction Feed API works alongside **any** card-present integration: Cloud API, Android SDK, iOS SDK, Windows
SDK or Cordova. It also works for merchants who use the Handpoint Payments App on its own (Standalone mode). It is a
server-side API. No terminal or SDK is needed at query time.
:::

The Transaction Feed API returns every transaction the Handpoint gateway processed for a merchant: sales, refunds and
reversals, approved and declined, whichever way they were started. It is **read-only reporting**. It can't start,
reverse or change a transaction.

## Base URL

| Environment | Base URL |
|---|---|
| Production | `https://txnfeed.handpoint.com` |
| Staging | `https://txnfeed.handpoint.io` |

## Authentication

Send the merchant's API key in the `AnalyticsApiKey` header:

```http
AnalyticsApiKey: MERCHANT_API_KEY
```

- **One key per merchant.** The key covers that merchant and every terminal assigned to it.
- **It is the same value as the merchant's Cloud API key** (`ApiKeyCloud`). Only the header name and the host differ.
  If you add the Cloud API later, you use the same key.
- Keys are issued by Handpoint or your partner onboarding team.
- **If you serve several merchants, keep your own `merchant → API key` mapping** and query each merchant with its own
  key.
- Keep the key on your server. Never put it in a browser or mobile app.

To list the terminals a key covers, use the Cloud API:

```bash
curl 'https://cloud.handpoint.com/devices' \
  --header 'ApiKeyCloud: MERCHANT_API_KEY'
```

```json
[
  { "merchant_id_alpha": "dem20261006202338650", "serial_number": "1240913735", "terminal_type": "PAXA80" },
  { "merchant_id_alpha": "dem20261006202338650", "serial_number": "VT000000041593", "terminal_type": "VT" }
]
```

## Search transactions

`POST /transactions` with a JSON body. It returns all operation types. Two narrower endpoints take the same body:
`POST /transactions/payouts` (sales only) and `POST /transactions/refundsandreversals`.

```bash
curl 'https://txnfeed.handpoint.com/transactions' \
  --header 'AnalyticsApiKey: MERCHANT_API_KEY' \
  --header 'Content-Type: application/json' \
  --data '{
    "startDate": "20261029080000",
    "endDate": "20261029120000",
    "dummy": "NO",
    "terminalSerialNumbers": ["1240913735"],
    "orderBy": [{ "value": "serverDateTime", "order": "asc" }],
    "limit": 1000
  }'
```

### Request body

| Field | Type | Description |
|---|---|---|
| `startDate`, `endDate` | string | **Required.** Exactly 14 characters, `yyyyMMddHHmmss`, in **UTC**. Both ends are inclusive |
| `dummy` | string | `"NO"`: leave out [DEMO merchant](#demo-merchants) transactions. `"INCLUDE"`: real and DEMO. `"ONLY"`: DEMO only. **Always send it.** Use `"INCLUDE"` while you test on a DEMO merchant |
| `terminalSerialNumbers` | string[] | Only these terminals. Omit to get all of the merchant's terminals |
| `onlySuccessful` | boolean | `true` returns approved transactions only |
| `filters` | object[] | Field filters (see [Filters](#filters)) |
| `currencyOpts` | object | `{ "currency": "EUR", "nullCurrency": false }`. An object, not an array |
| `limit` | number | Rows per request, 1–10,000. Default 10,000. We recommend 1,000–2,000 |
| `orderBy` | object[] | `[{ "value": "serverDateTime", "order": "asc" }]`. `order` is `asc` or `desc`. Default `serverDateTime desc`. Needed for `searchAfter` |
| `searchAfter` | string | Paging cursor: the `orderBy` field's value in the last row of the previous page (see [Paging](#paging)) |
| `searchAfterGuid` | string | Paging tiebreaker: the `lastSortGuid` of the previous response. Always send it with `searchAfter` |
| `bulkTimestamp` | boolean | `true`: the date window applies to the time the record was stored in the feed (`@timestamp`), not the time of the transaction. Use it to [stay in sync](#stay-in-sync) |
| `initPosition` | number | Offset. Works only within the first 10,000 matches (see [Paging](#paging)). Prefer `searchAfter` |

### Response

```json
{
  "totalAmount": 13726,
  "batchSize": 1000,
  "lastSortGuid": "a9d569c0-f70c-11f1-bba8-17518aac876b",
  "results": [ { "guid": "…", "amount": "3.50000", "status": "200", "…": "…" } ],
  "ecommerceResults": []
}
```

| Field | Description |
|---|---|
| `totalAmount` | **Number of matching transactions**, not a sum of money |
| `batchSize` | Number of rows in this response |
| `lastSortGuid` | `guid` of the last row. Present only when you send `orderBy`. Send it back as `searchAfterGuid` |
| `results` | The card-present transactions |

### Filters

`filters` is a list of `{ "field", "value" }` objects. **`value` is always a string.** Filters are combined with
**AND**.

```json
"filters": [
  { "field": "currCode", "value": "EUR" },
  { "field": "status",   "value": "200" }
]
```

How a value is matched depends on the field:

| Field type | Fields | How it matches | Example value |
|---|---|---|---|
| Text | Everything not listed below | **Exact and case-sensitive.** The whole value must match. No substring, prefix or wildcard (`*` is a literal character) | `"Sale"` matches, `"sale"` and `"SALE"` match nothing |
| Number | `amount`, `tipAmount`, `status` | Numeric equality | `amount`: `"3.5"` and `"3.50000"` both match €3.50. **Major units**, so `"350"` means €350.00. `status`: `"200"` |
| Boolean | `isSingleEmvMessage`, `storeAndForward` | `"true"` or `"false"` | `"false"` |

- Send the plain field name (`terminalSerialNumber`), not `terminalSerialNumber.keyword`, and `value` (one string),
  not `values`. A body in any other shape gets `422`.
- A field repeated in `filters` is an AND, so two values for one field can never both match. To get several values,
  run several queries.
- `currency` is ignored as a filter. Filter on `currCode`, or use `currencyOpts`.

### Filterable fields

| Field | Type | Example value |
|---|---|---|
| `guid` | text | `ee881d90-5911-11f1-a9af-ffa530c6e21f` |
| `transactionReference` | text | `c9a53b70-1efd-44f3-b3c0-07d9657539d9` |
| `customerReference` | text | `ORDER-1042` |
| `terminalSerialNumber` | text | `1240913735` |
| `type` | text | `Sale`, `Refund`, `Reversal`, `Card Not Present Sale`, `Card Not Present Refund` |
| `name` | text | `EMV Sale`, `Declined EMV Sale`, `EMV Refund`, `Sale Reversal` (see [Transaction names](#transaction-names)) |
| `action` | text | `AUTHORIZATION_REQUEST`, `REFUND_REQUEST`, `REVERSAL_REQUEST`, `MOTO_SALE_REQUEST`, `MOTO_REFUND_REQUEST` |
| `status` | number | `200` approved, `403` declined |
| `amount`, `tipAmount` | number | `3.5` |
| `currCode` | text | `EUR`, `USD`, `GBP` |
| `cardTypeId` | text | `MasterCard` |
| `maskedCardNumber` | text | `535419******4149` |
| `approvalCode` | text | as printed on the receipt |
| `issuerRetrievalReferenceNumber` | text | RRN |
| `batchNum` | text | batch number |
| `acquirerMid`, `acquirerTid` | text | acquirer merchant / terminal IDs |
| `storeAndForward` | boolean | `true` |

## Paging

One request returns at most `limit` rows (10,000 at most). When `totalAmount` is larger than `batchSize`, get the rest
with `searchAfter`:

1. Send `orderBy` with one field in ascending order, for example `serverDateTime` (or `@timestamp` with
   `bulkTimestamp`).
2. For the next page, send the same body plus:
   - `searchAfter`: the `orderBy` field's value in the last row, for example `"20261213154838"` for `serverDateTime`
     or `"2026-12-13T12:32:10.167Z"` for `@timestamp`.
   - `searchAfterGuid`: the `lastSortGuid` of the response.
3. Stop when `batchSize` is less than `limit`.

```json
{
  "startDate": "20261213000000",
  "endDate": "20261213235959",
  "dummy": "NO",
  "limit": 1000,
  "orderBy": [{ "value": "serverDateTime", "order": "asc" }],
  "searchAfter": "20261213154838",
  "searchAfterGuid": "a9d569c0-f70c-11f1-bba8-17518aac876b"
}
```

:::warning Don't page with `initPosition` past 10,000
`initPosition` + `limit` works only up to 10,000 matches. After that the API returns **HTTP 200 with an empty page and
no error**, so an offset loop stops early and misses rows without telling you. Use `searchAfter`.
:::

Always send `searchAfterGuid`. Many transactions share the same second, and without the tiebreaker the rows at a page
boundary can be skipped or repeated.

## Stay in sync

To keep a reporting system up to date, poll for records by the time they were **stored in the feed**, not by the time
of the transaction. This also picks up records that arrive late (for example offline or store-and-forward
transactions) and records that change after they are first stored.

1. Send `"bulkTimestamp": true` and `"orderBy": [{ "value": "@timestamp", "order": "asc" }]`.
2. Poll every 1 to 5 minutes. Start each window a few minutes before the end of the previous one, so the windows
   overlap.
3. **Store records as an upsert on `guid`.** The overlap, and records that change, return the same `guid` again.
4. Page through each window as described in [Paging](#paging).

```json
{
  "startDate": "20261215100000",
  "endDate": "20261215101500",
  "bulkTimestamp": true,
  "dummy": "NO",
  "limit": 1000,
  "orderBy": [{ "value": "@timestamp", "order": "asc" }]
}
```

A transaction usually reaches the feed within seconds of the gateway processing it.

For history (a backfill), query one day per request with `orderBy` `serverDateTime`, and run the days one after the
other.

## Load and errors

- Send **one request at a time per key**. Don't run requests in parallel.
- Keep date windows small. Each search also counts every match in the window, so a large window is slow even with a
  small `limit`.
- Work out totals from the records you store, rather than querying long periods again and again.
- Set your client timeout to at least 30 seconds. On a timeout or a `5xx`, retry with back-off.

| HTTP status | Cause |
|---|---|
| `400` | `limit` out of range, or `searchAfter` without `orderBy` |
| `403` | `AnalyticsApiKey` missing or not valid |
| `422` | Body not valid: usually a date that isn't 14 characters, `currencyOpts` sent as an array, or a filter that isn't `{ "field", "value" }` |

## Look up specific transactions

| Request | Returns |
|---|---|
| `GET /transactions/{guid}` | One transaction by Handpoint transaction ID |
| `GET /transactions/guids?listOfGuids=a,b` | Several transactions by ID |
| `GET /transactions/customer-reference/{customerReference}` | Transactions carrying that `customerReference` |
| `GET /transactions/customer-references?listOfCustomerReferences=a,b` | Several, by `customerReference` |

All of these use the `AnalyticsApiKey` header too.

## Key fields in a transaction

| Field | Description |
|---|---|
| `guid` | Handpoint transaction ID. Unique. Use it as your key |
| `transactionReference` | Reference of the operation. On sales your POS started, it is the UUID your POS sent. Otherwise it is generated by the terminal or SDK |
| `referenceObject` | On refunds and reversals: `{ "guid", "action", "status" }` of the original transaction. `{}` on original transactions and on refunds not linked to a sale |
| `customerReference` | Free-text reference from the request, if one was sent |
| `name` | What happened, e.g. `EMV Sale`, `Declined EMV Sale` (see [Transaction names](#transaction-names)) |
| `type`, `action` | Operation type, e.g. `Sale` / `AUTHORIZATION_REQUEST` |
| `status` | A string. `"200"` approved, `"403"` declined. Any other value (`"400"`, `"404"`, `"408"`, `"500"`) means the transaction did not complete and no money moved. Use `status`, not `name`, to decide the outcome |
| `amount` | Total amount, **tip included**, in **major units** as a decimal string, e.g. `"3.50000"` |
| `tipAmount` | The tip part of `amount`. The amount before tip is `amount − tipAmount`. Can be `null` |
| `currCode` | ISO 4217 alphabetic currency code, e.g. `EUR` |
| `cardTypeId`, `maskedCardNumber` | Card scheme (e.g. `Visa`, `MasterCard`) and masked PAN (first 6 and last 4 digits) |
| `cardTokenProvider` | Wallet or token provider, if any |
| `terminalSerialNumber` | Terminal that processed the transaction |
| `merchantId` | Handpoint merchant ID |
| `acquirerMid`, `acquirerTid` | Merchant ID and terminal ID at the acquirer |
| `approvalCode` | Authorization code from the issuer |
| `issuerRetrievalReferenceNumber` | Retrieval reference number (RRN) from the acquirer. See the note below |
| `serverDateTime` | Gateway processing time, `yyyyMMddHHmmss` in UTC |

:::note Matching with acquirer reports by RRN
The RRN is **not unique on its own**: the same RRN can appear at two merchants. Match on `acquirerMid` + RRN, and add
`acquirerTid` and the date if you can. A follow-up can carry the same RRN as its original (for example a reversal and
its sale), so use `name` and `referenceObject.guid` to tell them apart. A transaction declined before it reached the
acquirer has no RRN.
:::

:::note Fee mitigation
On merchants enrolled in fee mitigation, transactions carry a `fee` object: `amount`, `mitigationProgram`, `taxOnFee`,
`applied` and `reason`. Other merchants' transactions have no `fee` object. See
[Fee Mitigation](/reference/fee-mitigation).
:::

### Transaction names

The most common `name` values for card-present payments:

| `name` | What it is | Linked to an original? |
|---|---|---|
| `EMV Sale` | Approved chip or contactless sale. One sale gives one record | No |
| `Declined EMV Sale` | Sale that did not complete. Check `status`: `403` is an issuer decline, other values are failures | No |
| `EMV Refund` | Refund to a card | Yes if made from the original sale, otherwise `referenceObject` is `{}` |
| `Sale Reversal` | Sale voided on the terminal or by your POS. Net effect is zero | Yes |
| `Sale Cancellation` | Sale cancelled automatically, for example after a timeout. Net effect is zero | Yes |
| `Refund Reversal` | Refund voided | Yes |
| `Card Not Present Sale` | Remote Sale: card details keyed in, card not present | No |

Each of these can also come with a `Declined …` name. Pre-authorization, capture and tip adjustment have their own
names.

## DEMO merchants {#demo-merchants}

A [DEMO merchant](/reference/development-hardware#demo-merchant) processes on ViscusDummy, a mock acquirer. Its
transactions are in the feed, but:

- They are left out unless you send `"dummy": "INCLUDE"` or `"ONLY"`.
- The outcome depends on the amount ([trigger amounts](/reference/development-hardware#trigger-amounts)), not on the
  card.
- **Acquirer fields are fixed or empty**, so they don't look like a real acquirer's:

| Field | DEMO merchant (ViscusDummy) | Live merchant |
|---|---|---|
| `approvalCode` | Always `123456` | Issuer's code, different per transaction |
| `issuerResponseCode` | Fixed (`00` on approvals). Empty on refunds | Issuer's response code |
| `responseText` | `Successful` | Acquirer's text, e.g. `Approved or completed successfully` |
| `acquirerTid` | The text `ACQUIRER_TID` | The real TID |
| `acquirerMid` | A placeholder such as `12345678` | The real MID |
| `issuerRetrievalReferenceNumber` | 13 digits on sales. **Empty on refunds and reversals** | The acquirer's RRN on every transaction that reached it |
| `batchNum` | Always `123` | Depends on the acquirer |
| EMV data returned by the host | Fixed values | From the issuer |

Use a DEMO merchant to test your API calls, paging, parsing, and the links between transactions (`guid`,
`referenceObject.guid`). Don't use it to test matching on RRN, approval code, MID or TID against acquirer reports: do
that with the first live transactions.

---

To reconcile payments taken in Standalone mode with your POS, see
[Standalone Fallback & Reconciliation](/reference/standalone-fallback-reconciliation).
