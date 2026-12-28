---
title: Self-validation kit — Android SDK on PAX
sidebar_position: 12
visibility: internal
description: Run Handpoint's integration validation yourself before go-live. Build checks, a runtime test matrix with demo-acquirer trigger amounts, recovery tests with adb recipes, the mistakes we see most, and the results file to send Handpoint.
---

:::caution Draft
Internal draft (branch `docs/isv-self-validation`). It's built from real validation rounds and grows after each one. Not published yet.
:::

Your Android app runs the Handpoint SDK on a PAX terminal and takes the payments itself. Handpoint validates every such app before it goes
live. This kit lets you run the same checks first. If you send us a complete results file, our check becomes a short review of your
transaction IDs in our records plus a quick production run on your release build. That's usually the difference between a round of
findings and going live.

**How to use it**

1. Run the [build checks](#1-build-checks) on the exact APK you'll submit.
2. Run the [runtime tests](#2-runtime-tests) on staging, with your demo merchant and the trigger amounts below.
3. Record every result with the SDK's `transactionID` (the full GUID) and a screenshot.
4. Send us the [results file](#5-send-us-your-results).

A test only counts as passed when the `transactionID` you recorded shows the same amount and outcome in Handpoint's records. "It worked"
without an ID can't be verified.

## 0. Before you start

| You need | Notes |
|---|---|
| A PAX terminal with Handpoint keys, assigned to your **staging** demo merchant | Ask your Handpoint contact. The demo acquirer approves any real card; the amount decides the outcome |
| The merchant's shared secret, delivered the way production will deliver it | Each merchant has its own secret. See build check B4 |
| The **RC** SDK on staging, the **stable** SDK for production | Mixing them fails initialisation (B3) |
| `adb` on a computer connected to the terminal | Used for logs, screen recording and the recovery tests |
| A contactless card you can leave on the reader | Makes the runtime tests repeatable |
| The oldest Android version in your merchants' fleet | Test on it (B8) |

Keep `adb logcat` and `adb shell screenrecord` running during every session. They're your evidence when a result looks wrong.

## 1. Build checks

Run these on the release APK before any payment test. Half of the issues we find are visible here.

| ID | Check | How | Pass rule | Why it matters |
|---|---|---|---|---|
| B1 | `versionName` format | `aapt2 dump badging app.apk` | Exactly three numeric parts: `^\d{1,3}\.\d{1,3}\.\d{1,6}$`, e.g. `1.0.261106`. Keep build counters in `versionCode` | On PAX the SDK reports your version to the gateway as `"20." + versionName`. Anything else is rejected, the terminal never gets its configuration, and every sale fails with "Operation is not authorised and updated" |
| B2 | Release build | `aapt2 dump badging`: no `application-debuggable` | Not debuggable; no dev-client libraries | |
| B3 | SDK matches the environment | Your Gradle dependency | RC SDK only with staging credentials; stable SDK only with production | A stable SDK with a staging secret (or the reverse) never initialises |
| B4 | No shared secret in the app | Decompile (e.g. `jadx -d out app.apk`) and search `BuildConfig` and resources for 64-character hex strings | None found. The secret comes from your backend at enrolment, per merchant | Every merchant has its own shared secret, so a compiled-in secret means one build per merchant, and anyone with the APK can read it. Keep a merchant → secret mapping on your backend, store the secret encrypted with the Android Keystore, and pass it to `HandpointCredentials` |
| B5 | Release log level | Search your code for `setLogLevel`; after one sale run `adb logcat \| grep -c CrKeyCloud` | No `LogLevel.Debug` in release; count is 0 | At Debug level the SDK prints the terminal's Cloud key to the device log, and device logs leave the terminal |
| B6 | No cleartext traffic | Manifest and network security config | `usesCleartextTraffic` is false or absent | |
| B7 | One SDK instance; currency from the merchant | Your SDK wrapper | A single `Hapi` for the app's lifetime; currency not hardcoded if you serve more than one market | Two instances compete for the reader and the result callbacks |
| B8 | Oldest fleet device | Install and launch on it | Installs, launches, completes a sale | Cross-platform frameworks often need a higher Android version than they declare |

## 2. Runtime tests

Use your **staging** demo merchant. Amounts are in minor units (`3757` = $37.57). Any amount not listed below is approved.

| Amount | Demo acquirer result | `finStatus` |
|---|---|---|
| `3779` | Refer to issuer (01) | `DECLINED` |
| `3784` | Not authorised (05) | `DECLINED` |
| `3793` | Pick up card (04) | `DECLINED` |
| `3768` | Host timeout | `FAILED` |
| `3741` | Processing error | `FAILED` |
| `3757` | Partially approved | `PARTIAL_APPROVAL` |

`3768` returns `FAILED`, not `UNDEFINED`. To get an unknown result, cut the network for real ([section 3](#3-recovery-recipes)).

### 2.1 Start-up and cancel

| ID | Test | Expected |
|---|---|---|
| A1 | Start a sale immediately after a fresh install, and again right after an app restart | No sale starts before the SDK reports `InitialisationComplete`; the operator sees "setting up", not an error |
| A2 | Tap your cancel button while the terminal waits for the card | `stopCurrentTransaction()` is called; the sale ends cancelled; the order is kept |
| A3 | Try to cancel after the card is read | Your cancel button is hidden or disabled once `cancelAllowed` is false. If a cancel is refused, the app waits for the real result instead of showing "cancelled" |

### 2.2 Outcomes

| ID | Test | Expected |
|---|---|---|
| C1 | Approved sale, contactless (and with tip, if you offer tips) | Paid; the amount you show = the `totalAmount` Handpoint records |
| C2 | Declines `3779`, `3784`, `3793` | Declined with a readable reason; nothing booked; no approval code on screen |
| C3 | Host timeout `3768`, processing error `3741` | Failed, nothing charged, retry offered |
| C4 | Partial approval `3757` (US merchants only), operator **accepts** | A balance-due screen: the approved part is booked, and the operator collects the rest another way or reverses the approved part (a reversal linked to the sale). On the demo acquirer that reversal is reported at the requested amount; the real acquirer reverses the approved amount |
| C5 | Partial approval `3757`, nobody answers the terminal's prompt | The SDK reverses the approved part after its timeout; the app shows nothing charged |
| C6 | Every result screen | The outcome in your own text for each `finStatus`. On `DECLINED`, `FAILED` and `CANCELLED` also show the result's `statusMessage` as the reason ("Do not honor", "User input timeout"): it's already translated into the card's language, so show it as it is. Don't read the reason from `issuerResponseCode`, which the result currently always reports as "00". If `statusMessage` looks like a key (capitals and underscores, no spaces, e.g. `TEXT_...` or `DUPLICATE_CHECK_SCREEN:_TIMEOUT`), show your own text. "Nothing was charged" only when that's true |

### 2.3 Recovery

These are the tests integrations fail most. Every app must survive them without losing or duplicating a charge.

A payment is final only when `endOfTransaction` / `transactionResultReady` delivers a final `finStatus`: `AUTHORISED`, `PARTIAL_APPROVAL`,
`DECLINED`, `FAILED`, `CANCELLED`, `PROCESSED`, `REFUNDED` or `CAPTURED`. `UNDEFINED` or no result is not final. Use
`getTransactionStatus(transactionReference)` only to recover a missing or `UNDEFINED` result, never to close a payment the terminal is
still working on: while a partial-approval or duplicate-payment prompt is on screen, the status reads `AUTHORISED` or `IN_PROGRESS`,
and becomes `CANCELLED` if the cardholder refuses.

| ID | Test | Expected |
|---|---|---|
| R1 | Cut the network after the authorisation request leaves | The SDK returns `UNDEFINED`. The app shows "result unknown", never "failed", blocks new sales on that order, and asks Handpoint with `getTransactionStatus(transactionReference)`. It asks again when the network returns and when the app restarts, until the answer is final. Once online it books the real outcome without a new row. An `UNDEFINED` order must never stay pending |
| R2 | Kill the app after the authorisation request leaves, then reopen it | On start the app finds the pending payment, **connects the SDK and waits for `InitialisationComplete`**, then calls `getTransactionStatus`. It books the outcome without operator guesswork, exactly as if `endOfTransaction` had arrived: an approved payment shows as paid and can be voided or refunded. Don't file a recovered final result as "needs review". Calling it before connecting returns an error (HTTP 401 in the log) |
| R3 | While R1 or R2 is unresolved, try to start another sale | Blocked until the pending payment is resolved |
| R4 | If you let the operator decide (e.g. "received" / "not charged"), choose the **wrong** answer | Wrong "not charged": the app keeps checking and, when Handpoint says charged, records the sale and offers a reversal. Wrong "received" can't be undone once the customer has left, so don't offer it while a status check can still answer |
| R5 | Repeat the same card and amount right after an approval; leave the duplicate prompt unanswered | Handpoint asks the cardholder to confirm a suspected duplicate (keep `SaleOptions.checkDuplicates` on). The app waits for `endOfTransaction`: after about 2 minutes it's `CANCELLED`, shown as not charged |

### 2.4 Operations you offer

Skip the rows for operations your app doesn't have. List them as out of scope in your results file.

| ID | Test | Expected |
|---|---|---|
| O1 | Refund | Linked to the original with `originalTransactionID`; never more than was charged |
| O2 | Reversal (void) | `saleReversal` with `originalTransactionID`; the sale shows as reversed in your history |
| O3 | Refund, then try a full void of the same sale | Blocked. A refunded sale must not also be fully reversed |
| O4 | Tip collected in your own screen | Send the order total as the amount and the tip in `SaleOptions.tipConfiguration.amount`, so the tip appears on receipts and in Handpoint's records |

### 2.5 Receipts and history

| ID | Test | Expected |
|---|---|---|
| P1 | Print a receipt | Prints; `printReceipt` returning `false` is handled (offer email or SMS) |
| P2 | Receipt content | Merchant name and address, masked card, entry mode, CVM, auth code, GUID, and the EMV block (AID, TVR, ARC). See [receipt compliance](/reference/receipt-compliance) |
| P3 | History vs Handpoint | Every `transactionID` from your session appears in your history with the same amount and status |

## 3. Recovery recipes

Cutting the network at the right moment is the hard part. On a PAX A920Pro the gateway usually answers 1–2 s after the request, and
`svc wifi disable` takes 2–3 s to take effect. Run the cut **on the terminal in the same shell as the tap**; triggering it from your computer is too slow.

```bash
# R1: start the charge (tap your pay button at X,Y) and drop Wi-Fi in the same on-device shell
adb shell "input tap X Y; svc wifi disable"
# restore after you've seen the "unknown" screen
adb shell svc wifi enable

# R2: kill the app ~2 s after the tap, then reopen it
adb shell "input tap X Y; sleep 1.9; am force-stop your.package.name"
adb shell monkey -p your.package.name -c android.intent.category.LAUNCHER 1
```

A miss is just another approved sale on the demo merchant. Adjust the timing and run it again. Check the log for the authorisation request
followed by no response: that's a valid R1 or R2 run.

Some terminals refuse `svc wifi disable` from adb (`SecurityException: CHANGE_WIFI_STATE`). There, route the terminal through a proxy on
your computer (`adb reverse` plus `settings put global http_proxy 127.0.0.1:<port>`) and stop forwarding once the request has gone out.
Set `http_proxy :0` and restart your app when you're done. Test amount `3768` is not a recovery test: it returns `FAILED` straight away.

### What a network cut looks like

Handpoint cut the terminal's network at each moment below on the demo acquirer. **In every case the SDK returned the same result:**
`UNDEFINED` with the `statusMessage` "transaction not found" (in the card's language), about 50 seconds after the card read. That
text does **not** mean "not charged". Only `getTransactionStatus`, called once the network is back, tells the cases apart:

| Case | At the gateway | `getTransactionStatus` after the network returns | What your app must do |
|---|---|---|---|
| A. Cut after the request was sent, approved | Approved | `AUTHORISED` + `transactionID` | Book as **paid**, with void and refund available |
| B. Cut after the request was sent, `3784` | Declined (05) | `FAILED` (the status reports issuer declines as `FAILED`) | Not charged; allow a retry with a new reference |
| C. Cut after the request was sent, `3768` | Failed | `FAILED` | Not charged; allow a retry |
| D. Network down before the request was sent | Nothing | `UNDEFINED`, no `transactionID`, also 31 s later | Not charged; allow a retry with a new reference |

Case D needs no tools: turn the terminal's Wi-Fi off while it asks for the card, then present the card. Cases A–C need the cut in the
second between request and answer: use the proxy above, and stop forwarding as soon as the authorisation request has gone out.

## 4. Mistakes we see most

| Mistake | Caught by |
|---|---|
| `versionName` with four parts or a suffix, so the terminal never gets its configuration | B1 |
| Shared secret compiled into the app; one build per merchant | B4 |
| `LogLevel.Debug` left on in release | B5 |
| Status check run before the SDK is connected after a restart, so an approved sale stays "unknown" | R2 |
| `UNDEFINED` shown as "failed", so the customer pays twice | R1 |
| `UNDEFINED` parked for review and never checked again, so a charged payment stays unpaid in the POS | R1 |
| A recovered approval filed as "needs review" with a failure icon, so it can't be voided or refunded and the operator charges again | R2 |
| Receipt entry mode taken from `cardEntryType`, which says ICC for contactless; use `paymentScenario` | P2 |
| Operator asked to decide "received / not charged" while the app could still check | R2, R4 |
| No balance-due flow on a partial approval | C4 |
| Refund not linked, so the sale can still be fully voided | O1, O3 |
| Sale started before `InitialisationComplete`, or `operationStarted` not checked | A1 |
| A "void" button that only cancels the order, or a "did not reach the bank" message for payments that did | C6 |
| Decline reason read from `issuerResponseCode` ("00" today), so every decline shows no reason; show `statusMessage` | C2, C6 |
| Payment closed from a `getTransactionStatus` read while the terminal still showed a prompt | R5, C4 |
| SDK's "transaction not found" after a network cut read as "not charged" | R1 |
| Tip added into the amount, so it's missing from receipts and records | O4 |

## 5. Send us your results

Send one file per build, with:

- App: package, `versionName`, `versionCode`, SHA-256 of the APK
- Handpoint SDK version
- Terminal model, serial and Android version; staging merchant ID
- One row per test:

| ID | Pass / Fail / Out of scope | `transactionID` (full GUID) | Amount | Screenshot | Notes |
|---|---|---|---|---|---|
| C1 | Pass | `00000000-0000-11f1-0000-000000000000` | 11.50 | c1.png | 15% tip |

We look up every `transactionID` in our records. When they match, we run a short production check on your release build, then you can
publish to PAXSTORE.
