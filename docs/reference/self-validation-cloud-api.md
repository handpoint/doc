---
title: Self-validation kit — Cloud API (REST)
sidebar_position: 13
visibility: internal
description: Run Handpoint's Cloud API integration validation yourself before go-live. What "validated" means, the payment flow we expect, a test matrix with demo-acquirer trigger amounts, network-loss cases, how to fix each failure, and the results file to send Handpoint.
---

:::caution Draft
Internal draft (branch `docs/isv-self-validation`). It's built from real validation rounds and grows after each one. Not published yet.
:::

Your POS (on a PC, in a browser or on your server) calls the Handpoint Cloud API, and a PAX terminal running the Handpoint Payments App
takes the card. Handpoint validates every such integration before it goes live. This kit lets you run the same checks first. If you send
us a complete results file, our check becomes a review of your transaction IDs in our records plus a short run of the tests only we can
do. That's usually the difference between a round of findings and going live.

**How to use it**

1. Implement [the payment flow we expect](#2-the-payment-flow-we-expect). Most failed validations come down to it.
2. Run the [tests](#3-tests) with your Handpoint test merchant and the trigger amounts below.
3. Record every result with its `transactionReference`, the Handpoint transaction ID (`transactionID`, the full GUID) when there is
   one, and a screenshot of what the cashier saw.
4. Send us the [results file](#7-send-us-your-results).

A test only counts as passed when the ID you recorded shows the same amount and outcome in Handpoint's records. "It worked" without an
ID can't be verified.

## 1. What "validated" means

Your integration is validated when all nine points hold and every **Blocking** test passes with evidence.

| # | Rule | In short |
|---|---|---|
| 1 | No reconciliation gaps | Every transaction at the Handpoint gateway is in your POS with the same outcome and amount, and every card payment in your POS has a gateway transaction. Nothing is approved but unrecorded, recorded but not charged, reversed but still counted, refunded twice, or recorded at a different amount |
| 2 | Close a payment only on a final status | Final means the **transaction result** (`GET /transaction-result/{id}` or your callbackUrl) with `AUTHORISED`, `PARTIAL_APPROVAL`, `DECLINED`, `FAILED`, `CANCELLED`, `PROCESSED`, `REFUNDED` or `CAPTURED`. `UNDEFINED`, no result, or an error after your request was accepted is not final: recover it with the status endpoint (section 2) |
| 3 | Outcome and reason shown | The cashier sees the outcome from `finStatus`. On `DECLINED`, `FAILED` and `CANCELLED` the screen also shows the result's `statusMessage` (e.g. "Do not honor", "User input timeout"). "Card declined" is never shown for a cancellation or an unreachable terminal |
| 4 | Amount integrity | Amount charged = POS total = fiscal total, after discounts, tax, tips, surcharges or dual pricing. On a partial approval (US only) you record the approved `totalAmount` and collect the rest or reverse it |
| 5 | Voids and refunds | Each carries the original's GUID; each card of a split payment is reversed on its own; each outcome is confirmed before the receipt or stock changes; you never refund more than was charged |
| 6 | Logs | Every request and response logged with a UTC timestamp and the `transactionReference` (written before the request is sent), plus the GUID, `finStatus` and `statusMessage`. App start, crash and recovery events too. Kept 14 days or more. No secrets, no card data |
| 7 | Clear errors | Wrong credentials, terminal not reachable, POS without network, terminal busy and a cancel that came too late each get their own message with an action |
| 8 | Receipts | A card receipt has every field in the [receipt compliance guide](/reference/receipt-compliance) and the right merchant. A decline slip shows the reason and no authorisation code |
| 9 | Credentials | `ApiKeyCloud` is used only on your server: never in browser code, an app build or a log |

### Why the status endpoint doesn't close a live payment

After the gateway answers, the terminal can still show the cardholder a screen (partial-approval prompt, duplicate-payment prompt).
If the cardholder refuses it, the terminal reverses the payment. Until then the status endpoint shows an intermediate state:

- Partial approval: status read `AUTHORISED` for the approved part while the prompt was on screen. The cardholder cancelled, the
  terminal reversed it, status changed to `CANCELLED`, and the transaction result said `CANCELLED`.
- Duplicate-payment prompt: status read `IN_PROGRESS` for about 2 minutes, then `CANCELLED`.

So call the status endpoint only when the transaction result is missing after your **full wait** (6 minutes or more, when every
terminal screen has timed out). If a transaction result arrives later, it wins: correct the booking if it differs.

## 2. The payment flow we expect

```text
1. Create a new transactionReference (UUID v4) for every attempt. Save {reference, order, amount, state=PENDING}
   and log it BEFORE you call POST /transactions.
2. POST /transactions (amount in minor units) → 202 {transactionResultId}.
   - 400 {"error":1001} busy / 1002 no device listening / 1004 auth not available: the payment did NOT start.
     Show the matching message (section 6) and keep the order open.
   - Network error or timeout on this POST: unknown. Go to step 5.
3. Wait for the result: callbackUrl, or poll GET /transaction-result/{transactionResultId} every 2–5 s (204 = not ready).
   Wait at least 6 minutes before giving up: a slow card, PIN entry and chip fallback can take 4–5 minutes.
4. Final finStatus received → close the payment:
   - AUTHORISED                      → paid
   - PARTIAL_APPROVAL                → paid for totalAmount; collect the rest or reverse it
   - DECLINED / FAILED / CANCELLED   → not charged; show statusMessage
   - UNDEFINED                       → go to step 5
5. No final result (timeout, UNDEFINED, crash, reload, lost connection):
   GET https://transactions.handpoint.com/transactions/{transactionReference}/status
   - AUTHORISED (with transactionID) → paid. Book it, or reverse it if the order can't be completed.
   - DECLINED / FAILED / CANCELLED   → not charged
   - IN_PROGRESS                     → check again every 31 s (the duplicate-payment check holds up to ~2 min)
   - UNDEFINED (no transaction)      → check again after 31 s. Two UNDEFINED reads after the 6-minute wait = not charged:
                                       close it and allow a retry.
6. On start-up, run step 5 for every PENDING reference.
7. Retry only after step 5 says "not charged", and always with a NEW transactionReference.
```

- The status endpoint is on `transactions.handpoint.com`, not `cloud.handpoint.com`.
- The status endpoint reports issuer declines as `FAILED` (the transaction result says `DECLINED`). Treat both as not charged.
- Never decide "failed" from a stop reply. `1003` (cancel too late) and `1005` (nothing to cancel) only answer the cancel request;
  keep waiting for the payment's own result.
- `POST /reversal` is synchronous and can take several seconds: allow 60 s. It takes a decimal amount (`"3.07"`), while
  `POST /transactions` takes minor units (`"307"`).

See also [Transaction recovery — Cloud API](/reference/transaction-recovery-cloud-api).

## 3. Tests

Use your Handpoint test merchant (demo acquirer: no money moves, the amount decides the outcome). Amounts are in minor units. Any
amount not listed is approved. Avoid amounts whose last four digits are 0155, 0165, 1101–1119 or 6165: they force chip and PIN.

| Amount | Demo acquirer result | Transaction result |
|---|---|---|
| `3784` | Not authorised (05) | `DECLINED`, "Do not honor" |
| `3779` | Refer to issuer (01) | `DECLINED` |
| `3793` | Pick up card (04) | `DECLINED` |
| `3768` | Host timeout | `FAILED` |
| `3757` | Partially approved, $11.00 (US merchants only) | `PARTIAL_APPROVAL`, or `CANCELLED` if refused on the terminal |

`3768` returns `FAILED` straight away. It is not a lost-result test: for that, see [section 4](#4-network-loss-what-you-will-see).

**Tiers:** **B** Blocking. **X** Blocking only if your POS offers the feature. **N** Recommended.

| ID | Tier | Test | How to run | Pass |
|---|---|---|---|---|
| C1 | B | Approved sale | Any amount below the contactless CVM limit (US demo: $50) | Recorded as paid; amount = POS total = gateway amount |
| C2 | B | Decline | `3784`; also `3779`, `3793` | Not recorded as paid; shows "Card declined" + `statusMessage`; decline slip has no authorisation code |
| C3 | N | Host timeout | `3768` | `FAILED`, not recorded as paid; the message doesn't say "charged" |
| C4 | X (US) | Partial approval | `3757`. Run twice: accept on the terminal, then cancel on the terminal | Accept: $11.00 recorded as card, the rest collected or reversed. Cancel: `CANCELLED`, nothing recorded |
| C5 | B | Cancel on the terminal | Card off the reader; press Cancel on the terminal while it asks for the card | `CANCELLED` → "cancelled, no charge"; the POS can retry |
| C6 | B | PIN timeout | An amount above the CVM limit (e.g. `11200`) so the PIN pad shows; don't enter a PIN | `FAILED` "User input timeout" → closed as not charged within seconds; terminal free for the next sale |
| C7 | B | Cancel from the POS | Cancel in the POS **before** the card is read, then again **after** | Before: `stopCurrentTransaction` → `CANCELLED`. After: `1003` → the POS keeps waiting and records the real outcome |
| C8 | B | Terminal not reachable | Close the Payments App or turn the terminal off, then start a sale | `1002` → "Terminal not reachable…"; nothing recorded; after reopening, the next sale works |
| C9 | B | No result, nothing at the gateway | Network case D ([section 4](#4-network-loss-what-you-will-see)) | After your wait, two status reads = `UNDEFINED` → closed as not charged; terminal not left blocked; the late result doesn't reopen it |
| C10 | B | Result lost after approval | Network cases A and E | The POS finds the approval through the status endpoint and records it once; the late result creates no duplicate |
| C11 | B | Slow card | Card off the reader; present it after about 4 minutes | The POS is still waiting and records the outcome |
| C12 | B | Second sale while busy | Start a sale, then another on the same terminal | Second refused (`1001` or your own guard); no second charge; the first is recorded correctly |
| C13 | B | POS restart mid-payment | Reload the page or restart the POS while the terminal waits for the card; present the card about 60 s later | On restart the pending payment is recovered and recorded; no second sale is sent |
| C14 | B | Price rules | An order with discount and tax (and tip, surcharge or dual pricing if you use them) | Gateway amount = POS total = fiscal total |
| D1 | N | Duplicate check | Same card and amount twice within a few minutes; leave the duplicate prompt unanswered | The POS doesn't close on `IN_PROGRESS` (up to ~2 min); then `CANCELLED` → "not charged" |
| O1 | X | Void | Void a one-card sale and a two-card sale | Every card reversed; receipt and stock updated only after each reversal is confirmed |
| O2 | X | Linked refund | Refund part, then the rest, then try to refund again | Each refund linked to the original GUID; total refunded ≤ charged; the third attempt refused by your POS |
| C15 | B | Messages | Collect the screens from C2, C3, C5, C6, C8, C9 | Each shows its own outcome; `DECLINED`/`FAILED`/`CANCELLED` show `statusMessage` |
| L1 | B | Logs | Your log extract for C10 and C13 | Reference logged before the request; result, recovery call and final booking visible with UTC timestamps; no secrets |
| E1 | B | Wrong credentials | Send a request with a wrong `ApiKeyCloud` (answer: `403 "No valid key found in header"`) | A clear "credentials" message, not "card declined" or a stack trace |
| R1 | B | Receipt | Print or email a card receipt and a decline slip | Fields from the receipt guide, the right merchant, decline slip without an authorisation code |
| S1 | B | Secrets | Check the browser's network traffic and your logs | No `ApiKeyCloud` in the browser; no keys or card data in logs |
| C16 | B | Reconciliation | Export your POS's card payments for the test window | Every GUID you recorded matches a POS record with the same state and amount, and vice versa. Handpoint compares it with its own records |

:::note Demo acquirer quirks
These are demo-acquirer behaviours, not errors in your integration: a decline carries an approval code (`123456`); a reversal of a
partial approval without an amount is reported at the requested amount (the real acquirer reverses the approved amount); the RRN has 13
characters. Don't build logic on them.
:::

## 4. Network loss: what you will see

Handpoint cut the terminal's network at each moment below on the demo acquirer. **In every case the terminal's result was the same:**
about 50 seconds after the card read it returned `UNDEFINED` with the `statusMessage` "transaction not found" (in the card's
language). That text does **not** mean "not charged". Only the status endpoint, called after the network is back, tells the cases
apart.

| Case | What happened at the gateway | Transaction result | Status endpoint after the network returns | What your POS must do |
|---|---|---|---|---|
| A. Cut after the request was sent, approved | Approved | `UNDEFINED`, or none | `AUTHORISED` + `transactionID` | Record as **paid** (or reverse it if the order can't be completed) |
| B. Cut after the request was sent, declined (`3784`) | Declined (05) | `UNDEFINED`, or none | `FAILED` | Not charged; allow a retry with a new reference |
| C. Cut after the request was sent, host timeout (`3768`) | Failed | `UNDEFINED`, or none | `FAILED` | Not charged; allow a retry |
| D. Network down before the request was sent | Nothing | `UNDEFINED`, or none | `UNDEFINED`, no `transactionID`, also 31 s later | Not charged; allow a retry with a new reference |
| E. Terminal fine, the result can't reach your POS | Approved | None at your POS; the terminal shows approved | `AUTHORISED` + `transactionID` | As A. A late result must not create a second booking |

**How to reproduce**

- **Case D (C9), by hand:** start a sale; while the terminal asks for the card, turn the terminal's Wi-Fi off, then present the card.
  Turn Wi-Fi back on only after your POS has closed the payment.
- **Case E (C10), by hand, on your side:** right after the `202`, stop your server (or block its outbound traffic to
  `cloud.handpoint.com`, or make your callbackUrl return errors). Present the card and wait for "Approved" on the terminal, then restore
  your server. It must find the approval through the status endpoint and record it once.
- **Cases A–C:** the network has to drop in the second between "request sent" and "answer received", which can't be timed by hand.
  Handpoint runs these during the final validation with a tool that cuts the terminal's connection right after the request leaves. To
  try it yourself, switch off the terminal's router or hotspot the moment the terminal shows "Processing".

{/* Handpoint: the ISV Validator app, rebuilt on Android SDK 7.1015.0 (starts without built-in credentials), is planned to run the
A–C cuts on the terminal for Cloud API ISVs. Replace the paragraph above when it ships. */}

## 5. If a test fails: how to fix it

| Symptom | Test | What's wrong | How to fix |
|---|---|---|---|
| Terminal "locked" after a PIN timeout or a cancel; next sale refused as "unfinished payment" | C5, C6 | A final `FAILED`/`CANCELLED` was kept as "unknown" | Treat `FAILED` and `CANCELLED` as final: close as not charged and allow a retry (section 2, step 4) |
| Terminal locked when nothing reached the gateway | C9 | "No result" was never resolved | After your wait, two status reads that both return `UNDEFINED` = not charged (step 5). Don't wait for a person to fix it |
| Customer charged, POS shows unpaid or "unknown" | C10, C13 | The POS only reads the delivered result, never the status endpoint | Call the status endpoint by `transactionReference` on timeout, on reload and on restart. Don't rely on a late transaction result: in one test a result delivered 19 minutes late read `UNDEFINED`, while the status endpoint had the approval all along |
| Page reload while waiting for the card, then Pay sends a second sale | C13 | Order reopened after one `UNDEFINED` read | Keep the order locked while a reference is PENDING; keep checking until final |
| "Failed, safe to retry" after a lost connection; second sale approved too | C10, C13 | A lost connection after the card read treated as "not sent" | Only errors before the request was sent mean "not charged". Everything after it is unknown until the status endpoint answers |
| Partial approval recorded as the full amount; customer leaves short | C4 | The POS used the requested amount | Record `totalAmount` (the approved amount), not `requestedAmount`; ask for the rest |
| Void reported "not confirmed" although the gateway reversed it | O1 | Client timeout on `POST /reversal` (about 5 s) | Allow 60 s. Confirm from `issuerResponseCode "00"` and `reversalGuid`. If the answer is lost, the status endpoint on the **sale's** reference shows `CANCELLED` / `REVERSAL` |
| Void of a split payment reversed only the first card | O1 | The loop stopped after one reversal | Reverse each card's GUID separately and record each outcome; show "partly voided" until all are confirmed |
| On-terminal void returns `1002` after about 13 s | O1 | `"operation":"reversal"` sent | Use `"operation":"saleReversal"` with `originalTransactionId` |
| Refund "Missing Transaction ID", or not linked | O2 | Refund sent without the original | Send `originalTransactionId` = the original's `transactionID` (GUID), not your reference |
| Reversal amount ten times too high, or refused | O1 | Minor units sent to `/reversal` | `/transactions` takes minor units (`"307"`); `/reversal` takes a decimal string (`"3.07"`) |
| Split payment refused after a decline, then cash | C14 | The POS re-validated a stale payment group | Rebuild the payment group from the current tenders after every change |
| Charged amount ≠ receipt total | C14 | A price rule applied after the amount was sent | Compute the final total (discount, tax, tip, surcharge) first; send exactly that |
| "Card declined" with no reason | C2, C15 | Reason read from `issuerResponseCode`, which the transaction result currently always reports as "00" (a known Handpoint issue) | Show `statusMessage`: it's already translated. If you need the code, read it from the status endpoint |
| Raw text like `DUPLICATE_CHECK_SCREEN:_TIMEOUT` on screen | D1, C15 | A few results carry a raw key instead of text (a known Handpoint issue) | When `statusMessage` looks like a key (capitals and underscores, no spaces), show your own text |
| Cancelled or unreachable shown as "declined" | C5, C8, C15 | One message for every non-approval | Map each `finStatus`, and `1002`, to its own message (section 6) |
| A rejected booking blocks every later sale | C1, C16 | Your own server refused a booking and it stayed at the head of the send queue | Move a refused booking aside for review; keep the queue moving |
| `ApiKeyCloud` visible in the browser | S1 | The key is used from front-end code | Call the Cloud API from your server only |
| Another merchant's name on receipts | R1 | Receipt header from a shared template | Take the name and address from the merchant record of the account in use |
| Receipt missing AID, RRN or transaction ID | R1 | Fields not copied from the result | Copy them from the transaction result (or the status endpoint after a recovery): AID, TVR, IAD, ARC, TSI, RRN, authorisation code, `transactionID`, `transactionReference`, and the entry mode from `paymentScenario` |

## 6. Messages we recommend

| Situation | Signal | Message (example) |
|---|---|---|
| Approved | `AUTHORISED` | "Approved" |
| Partial approval (US) | `PARTIAL_APPROVAL`, `totalAmount` below `requestedAmount` | "Card approved $11.00 – $26.57 still to pay" |
| Declined | `DECLINED` | "Card declined: `statusMessage`. Try another card or payment method." |
| Failed | `FAILED` | "Payment not completed: `statusMessage`. No charge." |
| Cancelled | `CANCELLED` | "Payment cancelled on the terminal. No charge." |
| Terminal not reachable | `400 {"error":1002}` | "The terminal isn't reachable. Check it's on and the Payments App is open, then try again." |
| Terminal busy | `400 {"error":1001}` | "The terminal is busy with another payment." |
| Terminal not on this account | `400 {"error":1004}` | "This terminal isn't set up for this account. Contact support." |
| Wrong credentials | `403 "No valid key found in header"` | "Payment setup error: credentials rejected. Contact support." (log the detail) |
| POS has no network | Your own HTTP error before the request was sent | "No internet connection. The payment was not started." |
| Unknown, still checking | No final result yet | "Checking the payment with the bank… don't take payment again." |

`statusMessage` is in the card's preferred language (a Spanish card gives "La transacción falló" for a 05 decline). Show it as it is;
don't parse it.

## 7. Send us your results

Send one file per release, with:

- Product name and version; base URLs used (`cloud.handpoint.com` / `transactions.handpoint.com`, or `.io`)
- Result channel: polling or callbackUrl
- Terminal model and serial; Payments App version; test merchant ID
- One row per test:

| ID | Pass / Fail / Out of scope | `transactionReference` | `transactionID` (full GUID) | Amount | Screenshot | Notes |
|---|---|---|---|---|---|---|
| C1 | Pass | `9f6c1d2e-0000-4000-8000-000000000000` | `00000000-0000-11f1-0000-000000000000` | 11.50 | c1.png | |
| C9 | Pass | `3b7a5e10-0000-4000-8000-000000000000` | none (no gateway transaction) | 12.00 | c9.png | closed after two `UNDEFINED` reads |

- The log extract for C10 and C13 (L1), and the POS export for the test window (C16)

We look up every ID in our records. When they match, we run the network-loss cases A–C and a short check on your live setup, then you
can go live.
