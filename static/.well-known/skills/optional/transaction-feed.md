---
# Transaction Feed API — optional skill

Load this skill when the task involves reporting, reconciliation, syncing transactions into another system, transaction
history queries, `UNDEFINED` transaction recovery, or reading raw transaction data.

Full page: https://developer.handpoint.com/back-office/transaction-feed-api

## When to use

| Situation | Use |
|---|---|
| Build a reporting or reconciliation feature | Sync the feed with `bulkTimestamp` (see "Stay in sync") |
| `finStatus: UNDEFINED` received — did the transaction process? | Check the status endpoint first, then query the feed by terminal + time window |
| Lost `transactionResultId` before polling | Query the feed and match on `transactionReference` |
| Payments taken in Standalone mode | Reconcile from the feed: https://developer.handpoint.com/reference/standalone-fallback-reconciliation |

The feed is **read-only**. It can't start, reverse or change a transaction.

## Request

```http
POST https://txnfeed.handpoint.com/transactions
AnalyticsApiKey: MERCHANT_API_KEY
Content-Type: application/json

{
  "startDate": "20261213000000",
  "endDate": "20261213235959",
  "dummy": "NO",
  "limit": 1000,
  "orderBy": [{ "value": "serverDateTime", "order": "asc" }]
}
```

- Staging: `https://txnfeed.handpoint.io`.
- Auth: header `AnalyticsApiKey`. **Not** `Authorization: Bearer`. The value is the merchant's Cloud API key
  (`ApiKeyCloud`). One key per merchant; it returns that merchant's transactions from all its terminals. Keep it
  server-side.
- Method: **POST with a JSON body**. There are no query parameters such as `tid`, `from`, `to` or `finStatus`.
- `startDate` / `endDate`: exactly 14 digits, `yyyyMMddHHmmss`, **UTC**, both inclusive. Other lengths → `422`.
  `endDate` before `startDate` → 0 rows, no error.
- `dummy`: **always send it**. `"NO"` for live merchants, `"INCLUDE"` while testing on a DEMO merchant
  (ViscusDummy). If you leave it out, DEMO rows can be returned.
- `terminalSerialNumbers`: `["1240913735"]` to limit to terminals.
- `filters`: `[{ "field": "currCode", "value": "EUR" }]`. `value` is one string (`values` or a number → `422`).
  Exact, case-sensitive match (`"Sale"` works, `"SALE"` returns nothing), combined with AND. No wildcards.
  `amount`, `tipAmount` and `status` match as numbers (`"3.5"` = `"3.50000"`, major units).
- **Silent zero rows:** a field name with `.keyword`, a misspelled or unknown field, `serverDateTime`, `@timestamp`
  or `referenceObject.status` as a filter field returns 0 rows with HTTP 200. Use the plain field name.
- `referenceObject.guid` filter = all follow-ups (refunds, reversals, cancellations, tip adjustments) of one original.
- `limit`: 1–10,000, default 10,000. Use 1,000–2,000.

Response: `{ "totalAmount", "batchSize", "lastSortGuid", "results": [...], "ecommerceResults": [...] }`.
`totalAmount` is the **number of matches**, not money. `lastSortGuid` is present only when `orderBy` is sent.
`ecommerceResults` is empty for card-present transactions.

Errors: `400` = `limit` not an integer 1–10,000, `searchAfter` without `orderBy`, unknown `orderBy` field, or bad
`dummy` value. `403` = `AnalyticsApiKey` missing or not valid. `422` = body not valid.

## Paging

1. Send `orderBy` with one field, ascending (`serverDateTime`, or `@timestamp` with `bulkTimestamp`).
2. Next page = same body + `"searchAfter": "<that field's value in the last row>"` +
   `"searchAfterGuid": "<lastSortGuid>"`.
3. Stop when `batchSize < limit`.

**Do not page with `initPosition`.** When `initPosition` + `limit` > 10,000 it returns HTTP 200 with an empty page and
no error, so the loop ends early and silently drops rows. Always send `searchAfterGuid`, or rows sharing the same second at a page
boundary can be skipped or repeated.

## Stay in sync (reporting systems)

- Send `"bulkTimestamp": true` and `"orderBy": [{ "value": "@timestamp", "order": "asc" }]`. The window then applies
  to when the record was stored in the feed (a few seconds after the transaction), so with overlapping windows no
  record falls between two polls.
- Poll every 1–5 minutes with overlapping windows. **Upsert on `guid`.** Persist the last window end, so a restart
  doesn't skip records.
- A refund, reversal, cancellation or tip adjustment doesn't change the original record: it is a new record pointing
  to the original in `referenceObject.guid`.
- Backfill: one day per request with `orderBy` `serverDateTime`, one request after the other.
- One request at a time per key. Client timeout ≥ 30 s; retry timeouts and `5xx` with back-off.

## Sync loop — reference code

Tested against production. Python 3.9+ with `requests`. A Node.js 18+ version with the same structure (built-in
`fetch`, no packages) is on the full page under "Code example". Key from env `TXNFEED_API_KEY`, server-side only.
Pass `dummy="INCLUDE"` while testing on a DEMO merchant, and extra body fields (for example `filters`) as keyword
arguments.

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

## Key response fields

| Field | Meaning |
|---|---|
| `guid` | Handpoint transaction ID (unique). Use it for reversals and refunds, and as your key |
| `transactionReference` | The value your POS/app sent; generated by the terminal/SDK otherwise. Can be missing (e.g. cancellations) |
| `referenceObject` | On refunds/reversals: `{ "guid", "action", "status" }` of the original. `{}` on originals and unlinked refunds |
| `name` | `EMV Sale`, `MSR Sale`, `Declined EMV Sale`, `EMV Refund`, `Sale Reversal`, `Sale Cancellation`, `Refund Reversal`, `Tip Adjustment`, `Card Not Present Sale`… A failed cancellation is `Declined Cancellation` |
| `type`, `action` | `Sale` / `AUTHORIZATION_REQUEST` (or `PAYMENT_REQUEST`), `Refund` / `REFUND_REQUEST`, `Reversal` / `REVERSAL_REQUEST`, `Cancellation` / `CANCELLATION_REQUEST`, `Tip Adjustment` / `TIP_ADJUSTMENT_REQUEST` |
| `status` | String. `"200"` approved, `"403"` declined, other values (e.g. `"400"`, `"404"`, `"408"`, `"409"`, `"500"`) = not completed, don't count as paid. There is **no `finStatus`** in the feed |
| `amount` | **Major units**, decimal string (`"3.50000"`). Includes a tip entered **during** the sale |
| `tipAmount` | Tip part of `amount` (`"0.00"`); can be `null`; missing on refunds and cancellations |
| `currCode` | ISO 4217 alphabetic (`EUR`). There is no `currency` field to filter on |
| `cardTypeId` | `Visa`, `MasterCard`, `American Express`, `Maestro`… (not `cardSchemeName`) |
| `maskedCardNumber` | First 6 + last 4, e.g. `535419******4149` |
| `terminalSerialNumber`, `merchantId` | Handpoint terminal and merchant |
| `acquirerMid`, `acquirerTid`, `approvalCode`, `issuerRetrievalReferenceNumber` | Acquirer MID/TID, auth code, RRN |
| `serverDateTime` | Gateway time, `yyyyMMddHHmmss`, UTC |

The feed has no receipt text, no EMV data, no `statusMessage` and no `finStatus`. RRN is not unique on its own: match
acquirer reports on `acquirerMid` + RRN. A reversal can carry the same RRN as its sale.

**Net amounts:** a reversed or refunded sale keeps `EMV Sale` / `"200"`. Subtract its approved reversals,
cancellations and refunds (by `referenceObject.guid`), but only when the follow-up's `referenceObject.status` is
`"200"`: a `Sale Cancellation` often points to a sale that timed out (`"408"`), which was never paid. Subtract approved
unlinked refunds (`referenceObject` `{}`) on their own. A `Tip Adjustment` record has `amount` = sale amount
**without** tip and `tipAmount` = the new tip; each one replaces the previous tip, so add only the **latest** approved
one's `tipAmount`.

## DEMO merchants (ViscusDummy)

Excluded with `"dummy": "NO"`; returned with `"INCLUDE"` / `"ONLY"`, and can be returned when `dummy` is left out.
The amount decides the outcome (trigger amounts). Acquirer fields are fixed or empty: `approvalCode` `123456` on every
approval, `acquirerTid` usually the text `ACQUIRER_TID`, `acquirerMid` usually a placeholder, `responseText`
`Successful` on approvals, `batchNum` `123` or empty, RRN empty on refunds and reversals, `issuerResponseCode` empty
on refunds. EMV data isn't in the feed (on the DEMO terminal it is fixed too). Test paging, parsing and `guid` / `referenceObject.guid` links on DEMO; test RRN / MID / TID
matching only with live transactions.

## UNDEFINED recovery — step by step

`UNDEFINED` means the terminal communicated with the gateway but no result was received. **Do not retry the
transaction — you may double-charge.**

**Cloud API, Android PAX, Cordova** (support `transactionReference`):
1. Mark the transaction as "pending recovery" in your system.
2. Check the status query or SDK status method first (below).
3. If still unknown, query the feed for the terminal (`terminalSerialNumbers`) and a UTC window around the original
   request. Query no sooner than 60 seconds after the request: records usually arrive within seconds, rarely later.
4. Match on the `transactionReference` you persisted before sending:
   - Found with `status: "200"` and no `Sale Reversal` / `Sale Cancellation` whose `referenceObject.guid` is its
     `guid` → processed. Do not retry. Store the `guid`.
   - Found with another `status` → not completed. Found but reversed / cancelled → not charged. Either way, safe to
     retry with a **new** `transactionReference`.
   - Not found → did not process. Safe to retry with a new `transactionReference`.

**Android HiLite, iOS HiLite** (no `transactionReference`). UNDEFINED recovery is for PAX terminals: the HiLite SDK
buffers and retries delivery itself. To check an outcome anyway:
1. Mark the transaction as "pending recovery".
2. Query the feed for the terminal and the time window.
3. Match on `amount` (major units), `currCode` and `maskedCardNumber`. There is no reference field to match on.
4. Found with `status: "200"` → processed; store the `guid`. Not found → safe to retry.

### Status endpoint (Cloud API)

```http
GET https://transactions.handpoint.com/transactions/{transactionReference}/status
ApiKeyCloud: YOUR_MERCHANT_API_KEY
```

### SDK status method (Android PAX)

```kotlin
hapi.getTransactionStatus(transactionReference)
// Result arrives in transactionResultReady callback
```

## Idempotency with `transactionReference`

Always generate a UUID v4 `transactionReference` and persist it to your database **before** sending the transaction
request. This transaction reference is your only reliable way to recover if the network drops mid-poll.

UUID v4 format: `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx` where y ∈ `{8,9,a,b}`.
Invalid format → HTTP 400 from the Cloud API.

Send `transactionReference` on originating operations only: Sale, MOTO Sale, pre-authorization, unlinked refund.
Don't send it on follow-ups (Reversal, linked refund, Pre-Auth Capture, Pre-Auth Void, Tip Adjustment): they link to
the original by `originalGuid`. Rules: https://developer.handpoint.com/reference/transaction-reference

## Fee mitigation

Merchants enrolled in fee mitigation get a `fee` object per transaction: `amount`, `mitigationProgram`, `taxOnFee`,
`applied`, `reason`. Other merchants have none. Reference: https://developer.handpoint.com/reference/fee-mitigation

## See also

- Transaction Feed API: https://developer.handpoint.com/back-office/transaction-feed-api
- Transaction recovery guide: https://developer.handpoint.com/reference/transaction-recovery
- `UNDEFINED` status: https://developer.handpoint.com/reference/error-codes#undefined-status
