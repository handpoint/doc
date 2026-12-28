---
title: Transaction Feed API
sidebar_position: 2
description: Query processed card-present transactions for a merchant — search by date, terminal and field filters, page through large results, keep a reporting system in sync, look up by ID or reference.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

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

- **One key per merchant.** The key returns all the transactions processed for that merchant, on any of its terminals.
- **It is the same value as the merchant's Cloud API key** (`ApiKeyCloud`). Only the header name and the host differ.
  If you add the Cloud API later, you use the same key.
- Keys are issued by Handpoint or your partner onboarding team.
- **If you serve several merchants, keep your own `merchant → API key` mapping** and query each merchant with its own
  key.
- Keep the key on your server. Never put it in a browser or mobile app.

To list the merchant's terminals, use the Cloud API:

```bash
curl 'https://cloud.handpoint.com/devices' \
  --header 'ApiKeyCloud: MERCHANT_API_KEY'
```

```json
[
  { "merchant_id_alpha": "dem20261006202338650", "serial_number": "1240913735", "ssk": "MERCHANT_SHARED_SECRET_KEY", "terminal_type": "PAXA80" },
  { "merchant_id_alpha": "dem20261006202338650", "serial_number": "VT000000041593", "ssk": "MERCHANT_SHARED_SECRET_KEY", "terminal_type": "VT" }
]
```

`ssk` is the merchant's shared secret key, so it is the same on every entry. Reporting doesn't need it: don't store or log it.

## Search transactions

`POST /transactions` with a JSON body. It returns all operation types.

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
| `dummy` | string | `"NO"`: leave out [DEMO merchant](#demo-merchants) transactions. `"INCLUDE"`: real and DEMO. `"ONLY"`: DEMO only. **Always send it**: if you leave it out, the response can include DEMO transactions. Use `"INCLUDE"` while you test on a DEMO merchant |
| `terminalSerialNumbers` | string[] | Only these terminals. Omit to get all of the merchant's terminals |
| `onlySuccessful` | boolean | `true` returns approved transactions only |
| `filters` | object[] | Field filters (see [Filters](#filters)) |
| `currencyOpts` | object | `{ "currency": "EUR", "nullCurrency": false }`. An object, not an array. Both properties are required |
| `limit` | number | Rows per request, 1–10,000. Default 10,000. We recommend 1,000–2,000 |
| `orderBy` | object[] | `[{ "value": "serverDateTime", "order": "asc" }]`. `order` is `asc` or `desc`. Default `serverDateTime desc` (`@timestamp desc` with `bulkTimestamp`). Needed for `searchAfter` |
| `searchAfter` | string | Paging cursor: the `orderBy` field's value in the last row of the previous page (see [Paging](#paging)) |
| `searchAfterGuid` | string | Paging tiebreaker: the `lastSortGuid` of the previous response. Always send it with `searchAfter` |
| `bulkTimestamp` | boolean | `true`: the date window applies to the time the record was stored in the feed (`@timestamp`), not the time of the transaction. Use it to [stay in sync](#stay-in-sync) |
| `initPosition` | number | Offset. Works only while `initPosition` + `limit` is 10,000 or less (see [Paging](#paging)). Prefer `searchAfter` |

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
| `ecommerceResults` | Empty for card-present transactions. Ignore it |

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
| Boolean | `isSingleEmvMessage`, `storeAndForward`, `fee.applied` | `"true"` or `"false"` | `"false"` |

- `value` is one string. A filter with `values`, or with a value that isn't a string, gets `422`.
- Send the plain field name (`terminalSerialNumber`). A name with `.keyword`, a misspelled name or a field that
  doesn't exist returns **0 rows and no error**. So do the date fields (`serverDateTime`, `@timestamp`) and
  `referenceObject.status`: use `startDate` and `endDate` for time.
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
| `referenceObject.guid` | text | `guid` of an original: returns its refunds, reversals, cancellations and tip adjustments |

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
When `initPosition` + `limit` is more than 10,000, the API returns **HTTP 200 with an empty page and no error**, so
an offset loop stops early and misses rows without telling you. Use `searchAfter`.
:::

Always send `searchAfterGuid`. Many transactions share the same second, and without the tiebreaker the rows at a page
boundary can be skipped or repeated.

## Stay in sync

To keep a reporting system up to date, poll for records by the time they were **stored in the feed** (`@timestamp`),
not by the time of the transaction. A record is stored a few seconds after the gateway processes it, so a window on
transaction time can close before all its records are stored. With windows on stored time that overlap, no record
falls between two polls.

1. Send `"bulkTimestamp": true` and `"orderBy": [{ "value": "@timestamp", "order": "asc" }]`.
2. Poll every 1 to 5 minutes. Start each window a few minutes before the end of the previous one, so the windows
   overlap.
3. **Store records as an upsert on `guid`.** The overlap returns the same `guid` again.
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

A refund, reversal, cancellation or tip adjustment doesn't change the original record. It is a new record that
points to the original in `referenceObject.guid`.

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
| `400` | `limit` not an integer from 1 to 10,000, `searchAfter` without `orderBy`, an `orderBy` field that doesn't exist, or a `dummy` value that isn't `NO`, `INCLUDE` or `ONLY` |
| `403` | `AnalyticsApiKey` missing or not valid |
| `422` | Body not valid: usually a date that isn't 14 digits, `currencyOpts` sent as an array or without both properties, or a filter that isn't `{ "field", "value" }` with a string `value` |

An `endDate` before `startDate` returns 0 rows, not an error.

## Code example

This example puts [Paging](#paging), [Stay in sync](#stay-in-sync) and [Load and errors](#load-and-errors) together.
It keeps a store up to date by polling every 2 minutes, and it can backfill history one day at a time. It was tested
against the production API.

- Set the environment variable `TXNFEED_API_KEY` to the merchant's API key. Keep the key on your server.
- Replace `store` with your database table, with `guid` as the primary key.
- Save the last end time with your data, and load it at start-up. Then a restart carries on where it stopped.
- While you test on a [DEMO merchant](#demo-merchants), set `dummy` to `"INCLUDE"`. Keep the default `"NO"` for live
  merchants.
- To add fields to the request body, pass them as the extra arguments. For example, to read one terminal only, add
  `"filters": [{ "field": "terminalSerialNumber", "value": "0821000000" }]`.

<Tabs groupId="txnfeed-language">
<TabItem value="python" label="Python 3.9+" default>

```python
"""Keep a reporting store in sync with the Handpoint Transaction Feed API.

Requires Python 3.9+ and `pip install requests`.
"""
import os
import time
from datetime import datetime, timedelta, timezone

import requests

BASE_URL = "https://txnfeed.handpoint.com"
API_KEY = os.environ["TXNFEED_API_KEY"]  # the merchant's API key; keep it on your server
PAGE_SIZE = 1000
OVERLAP = timedelta(minutes=5)


def fmt(dt):
    """UTC datetime -> yyyyMMddHHmmss, the only date format the API accepts."""
    return dt.astimezone(timezone.utc).strftime("%Y%m%d%H%M%S")


def post_transactions(body, attempts=4):
    """POST /transactions. Retries timeouts and 5xx with back-off; raises on 4xx."""
    for attempt in range(attempts):
        try:
            r = requests.post(
                f"{BASE_URL}/transactions",
                json=body,
                headers={"AnalyticsApiKey": API_KEY},
                timeout=30,
            )
            if r.status_code < 500:
                r.raise_for_status()  # 400 / 403 / 422: fix the request, don't retry
                return r.json()
        except (requests.Timeout, requests.ConnectionError):
            pass
        time.sleep(2 ** attempt)
    raise RuntimeError("Transaction Feed API unavailable")


def iter_transactions(start, end, by_stored_time, dummy="NO", **extra):
    """Yield every transaction in [start, end], following searchAfter pages.

    by_stored_time=True filters and sorts on the time the record was stored in the
    feed (@timestamp): use it for incremental sync. False uses the transaction time
    (serverDateTime): use it for backfills.
    """
    sort_field = "@timestamp" if by_stored_time else "serverDateTime"
    body = {
        "startDate": fmt(start),
        "endDate": fmt(end),
        "dummy": dummy,  # "INCLUDE" while you test on a DEMO merchant
        "bulkTimestamp": by_stored_time,
        "limit": PAGE_SIZE,
        "orderBy": [{"value": sort_field, "order": "asc"}],
        **extra,
    }
    while True:
        page = post_transactions(body)
        rows = page.get("results", [])
        yield from rows
        if len(rows) < PAGE_SIZE:
            return
        # Next page: the sort value of the last row plus the guid tiebreaker.
        # Never page with initPosition: past 10,000 rows it returns an empty page.
        body["searchAfter"] = rows[-1][sort_field]
        body["searchAfterGuid"] = page["lastSortGuid"]


def sync_once(store, last_end, **extra):
    """Read records stored since last_end (minus an overlap). Returns the new last_end."""
    end = datetime.now(timezone.utc)
    for txn in iter_transactions(last_end - OVERLAP, end, by_stored_time=True, **extra):
        store[txn["guid"]] = txn  # upsert on guid: overlaps and updates repeat a guid
    return end


def backfill(store, first_day, last_day, **extra):
    """Load history one UTC day per request, one day after the other."""
    day = first_day
    while day <= last_day:
        start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
        end = start + timedelta(days=1) - timedelta(seconds=1)
        for txn in iter_transactions(start, end, by_stored_time=False, **extra):
            store[txn["guid"]] = txn
        day += timedelta(days=1)


if __name__ == "__main__":
    store = {}  # replace with your database table, keyed on guid
    # Save last_end with your data and load it at start-up, so a restart
    # carries on where it stopped. The first run starts one hour back.
    last_end = datetime.now(timezone.utc) - timedelta(hours=1)
    while True:
        last_end = sync_once(store, last_end)
        print(f"{len(store)} transactions stored")
        time.sleep(120)  # poll every 1 to 5 minutes
```

</TabItem>
<TabItem value="node" label="Node.js 18+">

```javascript
// Keep a reporting store in sync with the Handpoint Transaction Feed API.
// Requires Node.js 18+ (built-in fetch). No packages needed.

const BASE_URL = "https://txnfeed.handpoint.com";
const API_KEY = process.env.TXNFEED_API_KEY; // the merchant's API key; keep it on your server
const PAGE_SIZE = 1000;
const OVERLAP_MS = 5 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Date -> yyyyMMddHHmmss in UTC, the only date format the API accepts.
const fmt = (d) => d.toISOString().replace(/[-:T]/g, "").slice(0, 14);

// POST /transactions. Retries timeouts and 5xx with back-off; throws on 4xx.
async function postTransactions(body, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/transactions`, {
        method: "POST",
        headers: { AnalyticsApiKey: API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      if (res.ok) return await res.json();
      if (res.status < 500) {
        // 400 / 403 / 422: fix the request, don't retry
        throw Object.assign(new Error(`HTTP ${res.status}: ${await res.text()}`), { fatal: true });
      }
    } catch (err) {
      if (err.fatal) throw err; // otherwise a timeout or network error: retry
    }
    await sleep(2 ** attempt * 1000);
  }
  throw new Error("Transaction Feed API unavailable");
}

// Yield every transaction in [start, end], following searchAfter pages.
// byStoredTime = true filters and sorts on the time the record was stored in the feed
// (@timestamp): use it for incremental sync. false uses the transaction time
// (serverDateTime): use it for backfills.
async function* iterTransactions(start, end, byStoredTime, dummy = "NO", extra = {}) {
  const sortField = byStoredTime ? "@timestamp" : "serverDateTime";
  const body = {
    startDate: fmt(start),
    endDate: fmt(end),
    dummy, // "INCLUDE" while you test on a DEMO merchant
    bulkTimestamp: byStoredTime,
    limit: PAGE_SIZE,
    orderBy: [{ value: sortField, order: "asc" }],
    ...extra,
  };
  while (true) {
    const page = await postTransactions(body);
    const rows = page.results ?? [];
    yield* rows;
    if (rows.length < PAGE_SIZE) return;
    // Next page: the sort value of the last row plus the guid tiebreaker.
    // Never page with initPosition: past 10,000 rows it returns an empty page.
    body.searchAfter = rows[rows.length - 1][sortField];
    body.searchAfterGuid = page.lastSortGuid;
  }
}

// Read records stored since lastEnd (minus an overlap). Returns the new lastEnd.
async function syncOnce(store, lastEnd, dummy = "NO", extra = {}) {
  const end = new Date();
  const start = new Date(lastEnd.getTime() - OVERLAP_MS);
  for await (const txn of iterTransactions(start, end, true, dummy, extra)) {
    store.set(txn.guid, txn); // upsert on guid: overlaps and updates repeat a guid
  }
  return end;
}

// Load history one UTC day per request, one day after the other.
async function backfill(store, firstDay, lastDay, dummy = "NO", extra = {}) {
  for (let day = new Date(firstDay); day <= lastDay; day.setUTCDate(day.getUTCDate() + 1)) {
    const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
    const end = new Date(start.getTime() + 86_400_000 - 1000);
    for await (const txn of iterTransactions(start, end, false, dummy, extra)) {
      store.set(txn.guid, txn);
    }
  }
}

export { fmt, postTransactions, iterTransactions, syncOnce, backfill };

// Run directly: node txnfeed-sync.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const store = new Map(); // replace with your database table, keyed on guid
  // Save lastEnd with your data and load it at start-up, so a restart
  // carries on where it stopped. The first run starts one hour back.
  let lastEnd = new Date(Date.now() - 60 * 60 * 1000);
  while (true) {
    lastEnd = await syncOnce(store, lastEnd);
    console.log(`${store.size} transactions stored`);
    await sleep(120_000); // poll every 1 to 5 minutes
  }
}
```

</TabItem>
</Tabs>

## Look up specific transactions

| Request | Returns |
|---|---|
| `GET /transactions/{guid}` | One transaction by Handpoint transaction ID |
| `GET /transactions/guids?listOfGuids=a,b` | Several transactions by ID |
| `GET /transactions/customer-reference/{customerReference}` | Transactions carrying that `customerReference` |
| `GET /transactions/customer-references?listOfCustomerReferences=a,b` | Several, by `customerReference` |

All of these use the `AnalyticsApiKey` header too. They need no dates, and they return DEMO transactions too.
`GET /transactions/{guid}` returns `404` when the transaction doesn't exist or belongs to another merchant.

## Key fields in a transaction

| Field | Description |
|---|---|
| `guid` | Handpoint transaction ID. Unique. Use it as your key |
| `transactionReference` | Reference of the operation. When your POS or app sent one, it is that value. Otherwise it is generated by the terminal or SDK. Can be missing, for example on cancellations |
| `referenceObject` | On refunds and reversals: `{ "guid", "action", "status" }` of the original transaction. `{}` on original transactions and on refunds not linked to a sale |
| `customerReference` | Free-text reference from the request, if one was sent |
| `name` | What happened, e.g. `EMV Sale`, `Declined EMV Sale` (see [Transaction names](#transaction-names)) |
| `type`, `action` | Operation type, e.g. `Sale` / `AUTHORIZATION_REQUEST` |
| `status` | A string. `"200"` approved, `"403"` declined. Any other value (for example `"400"`, `"404"`, `"408"`, `"409"`, `"500"`) means the transaction did not complete: don't count it as paid. Use `status`, not `name`, to decide the outcome |
| `amount` | Amount in **major units** as a decimal string, e.g. `"3.50000"`. **Includes a tip entered during the sale.** A tip added later is a separate `Tip Adjustment` record (see [Transaction names](#transaction-names)) |
| `tipAmount` | The tip part of `amount`, as a decimal string, e.g. `"0.00"`. The amount before tip is `amount − tipAmount`. Can be `null`, and is missing on refunds and cancellations |
| `currCode` | ISO 4217 alphabetic currency code, e.g. `EUR` |
| `cardTypeId`, `maskedCardNumber` | Card scheme (e.g. `Visa`, `MasterCard`) and masked PAN (first 6 and last 4 digits) |
| `cardTokenProvider` | Card tokenization provider set up for the merchant, if any, e.g. `cygma_production`. Not a wallet indicator |
| `terminalSerialNumber` | Terminal that processed the transaction |
| `merchantId` | Handpoint merchant ID, e.g. `dem20261006202338650` |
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
| `MSR Sale` | Approved magnetic-stripe (swipe) sale | No |
| `Declined EMV Sale` | Sale that did not complete. Check `status`: `403` is an issuer decline, other values are failures | No |
| `EMV Refund` | Refund to a card | Yes if made from the original sale, otherwise `referenceObject` is `{}` |
| `Sale Reversal` | Sale voided on the terminal or by your POS. Net effect is zero | Yes |
| `Sale Cancellation` | Sale cancelled by the terminal or the gateway, for example after a timeout. The original is often a sale that didn't complete (`referenceObject.status` `"408"`): then there is nothing to subtract | Yes |
| `Refund Reversal` | Refund voided | Yes |
| `Card Not Present Sale` | Remote Sale: card details keyed in, card not present | No |
| `Tip Adjustment` | Tip set after the sale. `amount` is the sale amount **without** the tip. `tipAmount` is the new tip: each adjustment replaces the tip before it. The sale record keeps its own `tipAmount` | Yes |

An operation that didn't complete gets a `Declined …` name, for example `Declined EMV Refund` or
`Declined Sale Reversal`. A failed cancellation is `Declined Cancellation`. Pre-authorizations, captures and card
tokenizations have their own names.

:::note The original record doesn't change
A reversed or refunded sale keeps `name` `EMV Sale` and `status` `"200"`. To get net amounts:

- Subtract the sale's approved reversals, cancellations and refunds (find them by `referenceObject.guid`). Do this only
  when the follow-up's `referenceObject.status` is `"200"`. Any other value means the original didn't complete, so
  there is nothing to subtract.
- Subtract an approved unlinked refund (`referenceObject` is `{}`) on its own.
- If the sale has approved tip adjustments, add the `tipAmount` of the **latest** one only.
:::

## DEMO merchants {#demo-merchants}

A [DEMO merchant](/reference/development-hardware#demo-merchant) processes on ViscusDummy, a mock acquirer. Its
transactions are in the feed, but:

- They are left out when you send `"dummy": "NO"`. To get them, send `"INCLUDE"` or `"ONLY"`. If you leave `dummy`
  out, the response can include them.
- The outcome depends on the amount ([trigger amounts](/reference/development-hardware#trigger-amounts)), not on the
  card.
- **Acquirer fields are fixed or empty**, so they don't look like a real acquirer's:

| Field | DEMO merchant (ViscusDummy) | Live merchant |
|---|---|---|
| `approvalCode` | `123456` on every approval | Issuer's code, different per transaction |
| `issuerResponseCode` | `00` on approvals. Empty on refunds | Issuer's response code |
| `responseText` | `Successful` on approvals | Acquirer's text, e.g. `Approved or completed successfully` |
| `acquirerTid` | Usually the text `ACQUIRER_TID` | The real TID |
| `acquirerMid` | Usually a placeholder such as `12345678` | The real MID |
| `issuerRetrievalReferenceNumber` | 13 digits on sales. **Empty on refunds and reversals** | The acquirer's RRN on every transaction that reached it |
| `batchNum` | `123` or empty | Depends on the acquirer |

EMV data isn't in the feed. On a DEMO terminal, the EMV data the host sends back to the terminal is fixed too.

Use a DEMO merchant to test your API calls, paging, parsing, and the links between transactions (`guid`,
`referenceObject.guid`). Don't use it to test matching on RRN, approval code, MID or TID against acquirer reports: do
that with the first live transactions.

---

To reconcile payments taken in Standalone mode with your POS, see
[Standalone Fallback & Reconciliation](/reference/standalone-fallback-reconciliation).
