---
title: Android PAX — Cloud API integrated mode
sidebar_position: 3
description: How to enable Cloud API (integrated mode) on a PAX terminal — wiring the SDK so your terminal accepts both card-present and Cloud API–initiated transactions at the same time.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Android PAX — Cloud API integrated mode {#android-sdk-pax--cloud-api-integrated-mode}

:::info Related
[Android PAX — Integration Guide](/reference/android-pax-integration-guide) — card-present baseline.  
[Cloud API — Integration Guide](/reference/cloud-api-integration-guide) — server-side initiated transactions (no SDK required).
:::

## What is integrated mode?

In **integrated mode**, a PAX terminal accepts transactions from two sources at the same time:

- **Card-present** — your on-terminal POS app calls `hapi.sale()` / `hapi.refund()` / … as usual
- **Cloud API** — your back-office server (or a separate POS system) sends a transaction request via the [Handpoint Cloud API](/reference/cloud-api-integration-guide) and the terminal prompts the cardholder

Both flows deliver their result through the same `endOfTransaction` callback. From the SDK's perspective, they are identical once the transaction starts. You do not need separate code paths for each.

:::tip Distinguishing the source in `endOfTransaction`
If you need to know which path triggered a given result, check `result.transactionOrigin`:

- `TransactionOrigin.STANDALONE` — initiated from the on-terminal app (`hapi.sale()` / `hapi.refund()` / …)
- `TransactionOrigin.CLOUD` — triggered by the Cloud REST API

This is useful for analytics, logging, or suppressing UI prompts that only apply to one path (for example, asking for a tip after a card-present sale but not after a server-triggered charge).
:::

## When to use it

| ✅ Good fit | ❌ Not a good fit |
|---|---|
| Your POS runs on the same PAX terminal **and** a back-office server also needs to trigger transactions | Your POS only ever initiates from the terminal — use the [standalone PAX path](/reference/android-pax-integration-guide) |
| You want a server to trigger a tip amount or card capture from a restaurant bill / appointment system | The server is the only payment initiator — use the [Cloud API path](/reference/cloud-api-integration-guide) alone (no SDK required) |
| You need the terminal to remain available for card-present walk-ins while also listening for server-driven charges | |

## Architecture

```
On-terminal app                Back-office server / POS system
┌────────────────────┐         ┌─────────────────────────────┐
│ Your Android app   │         │ Your server                 │
│   hapi.sale() …    │         │   POST /transactions        │
└────────┬───────────┘         └────────────┬────────────────┘
         │ IPC (on-device)                  │ HTTPS
         ▼                                  ▼
┌─────────────────────────────────────────────────────────────┐
│ Handpoint Payments App (PAX)                                │
│   ┌────────────────┐   ┌─────────────────────────────────┐ │
│   │ Standalone     │   │ Cloud channel (Pusher)          │ │
│   │ card-present   │   │ receives server transactions    │ │
│   └────────┬───────┘   └────────────────┬────────────────┘ │
└────────────┼────────────────────────────┼────────────────────┘
             │                            │
             └──────────┬─────────────────┘
                        ▼
               endOfTransaction(result)
```

There is one SDK session. The cloud channel (Pusher) is opened automatically after `InitialisationComplete`, using the terminal's serial number and the shared secret. Transactions from either path converge at `endOfTransaction`.

## Credentials {#additional-credentials-required}

| Credential | What it is used for |
|---|---|
| `sharedSecret` | Authenticates the terminal, including the cloud channel. |
| `cloudApiKey` | Remote Sale, Remote Refund and Remote Pre-Authorization (`motoSale`, `motoRefund`, `motoPreauthorization`), whether your app starts them or the Cloud API requests them. Without it, the SDK does not set up these operations. |

Obtain your `cloudApiKey` from Handpoint Integration Support or, if you manage your own TMS enrollment, via `GET /devices` on the Cloud API after terminal enrollment.

:::tip Initialisation without credentials (SDK 7.1015.0+)
You can call `HapiFactory.getAsyncInterface(delegate, context, settings)` without `HandpointCredentials`. The SDK then loads the shared secret and the Cloud API key from the terminal's remote configuration once it connects, and opens the cloud channel with them. If the terminal is later moved to another merchant, the SDK follows the new merchant without re-initialisation.
:::

## SDK wiring — what changes vs standalone

### 1. Pass `cloudApiKey` to `HandpointCredentials`

```kotlin
val credentials = HandpointCredentials(
    sharedSecret = "YOUR_SHARED_SECRET",  // 64-char hex
    cloudApiKey  = "YOUR_CLOUD_API_KEY"   // required for Remote operations
)
```

Or initialise without credentials (SDK 7.1015.0+) and let the SDK load both from the terminal's remote configuration.

### 2. Use an empty string for the device address

For `ConnectionMethod.ANDROID_PAYMENT`, the SDK connects to the Handpoint Payments App on the **same physical terminal** via IPC — there is no remote address. Pass `""` (empty string) as the address:

```kotlin
val device = Device(
    name             = "My POS Terminal",
    address          = "",    // must be empty — SDK uses IPC, not TCP/BT
    port             = "",
    connectionMethod = ConnectionMethod.ANDROID_PAYMENT
)
hapi.connect(device)
```

:::danger Common mistake
Passing the terminal's serial number as the address does not work for `ANDROID_PAYMENT`. The SDK ignores this field for IPC connections, but some SDK versions may fail to route correctly if it is non-empty. Always use `""`.
:::

### 3. Implement `Events.TransactionStarted`

Cloud API–initiated transactions fire `transactionStarted()` when the operation starts, before its status events and `endOfTransaction`. Implement this interface to know the moment a server-triggered transaction starts.

Since SDK 7.1015.0, `transactionStarted()` is sent **only when the operation really starts**:

- A request refused before it starts (card reader not connected, device busy, Remote Sale disabled) sends no event to your app, so your UI no longer stays on "Processing". The Cloud caller still gets one FAILED result with its transaction reference.
- A request refused with a result (for example, invalid options) gives a FAILED `endOfTransaction` without a `transactionStarted()`.
- A request that starts sends `transactionStarted()` first, then the status events and `endOfTransaction`, also when it fails at once.
- Tokenized refunds, refund reversals and sale reversals send `transactionStarted()` when the request arrives, before your app resumes the operation through [`Events.DependantOperationEvent`](/reference/android-events-reference#eventsdependantoperationevent).

The SDK delivers events on a thread pool, so two adjacent events can still reach your app in the opposite order.

```kotlin
class MyHapiDelegate : Events.SmartposRequired, Events.TransactionStarted {

    // Fires for Cloud API–initiated transactions when they arrive on the terminal.
    // Card-present transactions do NOT fire this — watch currentTransactionStatus for those.
    override fun transactionStarted(
        type: TransactionType,
        amount: BigInteger,
        currency: Currency,
        transactionReference: String
    ) {
        // Update UI: "Transaction incoming from POS…"
    }

    override fun endOfTransaction(result: TransactionResult, device: Device) {
        // Same as standalone — handles both card-present and cloud-initiated results
    }

    override fun currentTransactionStatus(info: StatusInfo, device: Device) { }
    override fun connectionStatusChanged(status: ConnectionStatus, device: Device) { }
    override fun transactionResultReady(result: TransactionResult, device: Device) { }
}
```

Then register the delegate with the SDK:

```kotlin
hapi = HapiFactory.getAsyncInterface(
    delegate    = myDelegate,
    context     = applicationContext,
    credentials = credentials,
    settings    = Settings()
)
hapi.registerEventsDelegate(myDelegate)  // required from SDK 7.1010.x onward
```

#### When a Cloud API request does not start (SDK 7.1016.0 and later) {#when-a-cloud-request-does-not-start-sdk-710160-and-later}

Sometimes the SDK does not start a request that the Cloud API sent, for example when MOTO is disabled for the merchant. The request then gets no `transactionStarted()`, and the POS gets a `FAILED` result with the reason in `errorMessage`. To show the reason on the terminal too, implement the optional `Events.TransactionNotStarted`:

- A refusal that already sends a `FAILED` `endOfTransaction()`, for example an invalid amount, still sends it. Keep your `endOfTransaction()` handling.
- If `transactionStarted()` already went out, the request ends with `endOfTransaction()` and gets no `transactionNotStarted()`.

```kotlin
class MyHapiDelegate : Events.SmartposRequired, Events.TransactionStarted, Events.TransactionNotStarted {

    // Fires once for each financial operation that the SDK does not start.
    override fun transactionNotStarted(data: TransactionNotStartedData) {
        // data.errorCode: for your app logic, for example TransactionNotStartedCode.MOTO_DISABLED
        // data.errorDetail: the same reason as translated text, for the merchant
        // data.transactionReference: the reference of the request that did not start (can be empty)
        showMessage(data.errorDetail)
    }
}
```

| `TransactionNotStartedCode` | Meaning |
|---|---|
| `TERMINAL_BUSY` | Another operation runs on the terminal. |
| `TERMINAL_NOT_CONNECTED` | The card reader is not connected, or its configuration is not ready. |
| `MERCHANT_CHANGED` | The terminal was moved to another merchant. |
| `NO_NETWORK` | The terminal has no network connection. |
| `OPERATION_NOT_AVAILABLE` | The terminal does not offer this operation now, for example in Store and Forward mode. |
| `APP_NOT_IN_FOREGROUND` | The operation needs the app in the foreground, for example for a manual card entry. |
| `MOTO_DISABLED` | MOTO is disabled for the merchant. |
| `INVALID_REQUEST` | A value of the request is not valid, for example the amount or the currency. |

:::note
If a sale already runs on the terminal, the event can belong to another request. Do not close the screen of the running sale because of it.
:::

### 4. Handle two separate readiness events

Standalone and cloud initialization complete at different times and fire through different callbacks:

| Event | Callback | Timing |
|---|---|---|
| `InitialisationComplete` | `currentTransactionStatus` | Within ~1 s of `hapi.connect()` — card-present ready |
| `CloudConnected` | `connectionStatusChanged` | ~3 s later — REST `/init` + Pusher connect + channel subscribe |

Both must fire before the terminal is fully operational in integrated mode.

The cloud channel can close and reopen while the SDK runs. When it closes (the card reader disconnects, the SDK is reconfigured, or the cloud channel restarts after a configuration update, signalled by `UpdateConfigFinished`), the SDK sends `ConnectionStatus.CloudDisconnected`. Treat the terminal as not reachable from the Cloud API until the next `CloudConnected`. Before 7.1015.0, `CloudDisconnected` was not sent when the SDK stopped the cloud channel itself.

:::info How to tell them apart in `connectionStatusChanged`
`Connected` (standalone IPC established) arrives with `device.address == "PAXA920"`.  
`CloudConnected` arrives with `device.address == ""` (empty string).  
Filter on `status == ConnectionStatus.CloudConnected` — do not rely on the address alone.
:::

```kotlin
override fun connectionStatusChanged(status: ConnectionStatus, device: Device) {
    when (status) {
        ConnectionStatus.Connected -> {
            // IPC session established — initializing…
        }
        ConnectionStatus.CloudConnected -> {
            // Cloud channel open — terminal is now reachable via Cloud REST API
            markCloudReady()
        }
        ConnectionStatus.CloudDisconnected -> {
            // Cloud channel closed — wait for the next CloudConnected
            markCloudNotReady()
        }
        ConnectionStatus.Disconnected -> {
            // Both channels down — reconnect
        }
        else -> {}
    }
}

override fun currentTransactionStatus(info: StatusInfo, device: Device) {
    if (info.status == StatusInfo.Status.InitialisationComplete) {
        // Card-present is ready. Cloud may still be negotiating.
        markStandaloneReady()
    }
}
```

:::tip Timeout pattern
If `CloudConnected` does not fire within ~15 seconds of `InitialisationComplete`, the cloud channel has likely failed (credential mismatch, connectivity issue, or enrollment problem). Surface an error to the operator rather than waiting indefinitely. The SDK keeps retrying in the background (first after 30 s, then at growing intervals of up to 5 minutes, for about two hours), so keep listening for `CloudConnected` after the error.
:::

## Full initialization sequence

```kotlin
class MyHapiManager : Events.SmartposRequired, Events.TransactionStarted {

    private var standaloneReady = false
    private var cloudReady = false

    fun initialize(context: Context, ssk: String, apiKey: String) {
        val credentials = HandpointCredentials(
            sharedSecret = ssk,
            cloudApiKey  = apiKey
        )
        val hapi = HapiFactory.getAsyncInterface(
            delegate    = this,
            context     = context.applicationContext,
            credentials = credentials,
            settings    = Settings()   // no extra flags needed
        )
        hapi.registerEventsDelegate(this)

        val device = Device("My Terminal", "", "", ConnectionMethod.ANDROID_PAYMENT)
        hapi.connect(device)

        // Start a 15 s timeout for cloud channel
        Handler(Looper.getMainLooper()).postDelayed({
            if (!cloudReady) showError("Cloud channel not established — Cloud API transactions unavailable")
        }, 15_000)
    }

    override fun currentTransactionStatus(info: StatusInfo, device: Device) {
        if (info.status == StatusInfo.Status.InitialisationComplete) {
            standaloneReady = true
            updateStatus("Card-present ready — Cloud connecting…")
        }
    }

    override fun connectionStatusChanged(status: ConnectionStatus, device: Device) {
        when (status) {
            ConnectionStatus.CloudConnected -> {
                cloudReady = true
                updateStatus("Ready — card-present and Cloud API")
            }
            ConnectionStatus.CloudDisconnected -> {
                cloudReady = false
                updateStatus("Card-present ready — Cloud reconnecting…")
            }
            ConnectionStatus.Disconnected -> {
                standaloneReady = false
                cloudReady = false
            }
            else -> {}
        }
    }

    // Cloud API transaction arriving — fires before currentTransactionStatus
    override fun transactionStarted(
        type: TransactionType,
        amount: BigInteger,
        currency: Currency,
        transactionReference: String
    ) {
        updateUI("Incoming $type for ${amount}…")
    }

    override fun endOfTransaction(result: TransactionResult, device: Device) {
        // transactionOrigin distinguishes how the transaction was triggered
        val isCloud = result.transactionOrigin == TransactionOrigin.CLOUD

        when (result.finStatus) {
            FinancialStatus.AUTHORISED       -> {
                chargeCard(result)
                if (!isCloud) offerTipAdjustment(result) // tip prompt only for card-present
            }
            FinancialStatus.DECLINED         -> showDeclined()
            FinancialStatus.CANCELLED        -> showCancelled()
            FinancialStatus.PARTIAL_APPROVAL -> handlePartialApproval(result)
            else                             -> {}
        }
    }

    override fun transactionResultReady(result: TransactionResult, device: Device) { }
}
```

## How the terminal handles Cloud requests

The SDK runs one operation at a time. From SDK 7.1015.0:

| Situation | What happens |
|---|---|
| An operation started on the terminal is running (card prompt, or the card entry screen of a keyed operation) | The Cloud request is refused as device busy (`1001`) **before** it is acknowledged. It does not run, does not wake the screen and does not bring your app to the front. Before, it was accepted and then failed, or ran at the same time as the keyed operation. |
| The same request is delivered twice (same identifier) | It runs once. A repeat delivery after the acknowledgement gets the acknowledgement again and does not run again. |
| The request is refused before it starts (for example, card reader not connected) | Your app gets no event, or a FAILED `endOfTransaction` when the refusal has a result (for example, invalid options). The Cloud caller always gets one FAILED result with the request's transaction reference. |
| The request carries `fee`, `taxInformation` or `purchaseOrderNumber` | They are passed to the SDK for `sale`, `motoSale` and `preAuthorizationCapture`, with the same rules as on the terminal. See [Fee Mitigation](/reference/fee-mitigation) and [Level 2 Purchasing Data](/reference/level-2-purchasing-data). |
| The request sets `bypassOptions.bypassAll` | It is honoured. |
| The request carries Level II data the operation does not support, a `taxInformation` without a `purchaseOrderNumber`, an invalid `purchaseOrderNumber` (characters other than `A-Z a-z 0-9`, or longer than 25 characters), a negative `taxAmount`, or `taxExempt = true` with a non-zero `taxAmount` | The request is refused with a FAILED result. Before, unsupported Level II data was silently dropped. |
| The terminal was moved to another merchant | A transaction in flight ends FAILED with *"The terminal was moved to another merchant. Re-initialise the SDK with the new merchant's credentials."* and the SDK sends `StatusInfo.Status.MerchantChanged`. If your app initialised the SDK with a shared secret, later requests are refused with the same message until it re-initialises with the new merchant's credentials. If it initialised without credentials, later requests use the new merchant. |

## Diagnosing cloud channel failures

| Symptom | Likely cause | Fix |
|---|---|---|
| `InitialisationComplete` fires, `CloudConnected` never fires | `cloudApiKey` missing or invalid | Confirm the API key is correct; call `GET /devices` and verify your terminal serial number appears in the response |
| Logcat: `GET /init` returns 400 → `CloudConnected` never fires | SSK mismatch — the `sharedSecret` passed to `HandpointCredentials` doesn't match the SSK enrolled on the terminal | Re-fetch the SSK from `GET /devices` using a valid `ApiKeyCloud`; confirm you're using staging (`.handpoint.io`) SSK for staging and production (`.handpoint.com`) SSK for production — the two are not interchangeable |
| Cloud API returns `400 No device listening` | Terminal is not on the Pusher channel yet | Ensure app waits for `CloudConnected` before signalling readiness; do not send Cloud API transactions before `CloudConnected` has fired |
| `NotConfigured` fires | `sharedSecret` or `cloudApiKey` rejected by the on-device Payments App | Verify both credentials; staging and production values are different even for the same physical terminal |
| `CloudConnected` fires then `CloudDisconnected` immediately | Network drop or Pusher authentication failure | Check internet connectivity; confirm the shared secret is still the one enrolled for the terminal |
| `CloudDisconnected` after `UpdateConfigFinished` | The SDK restarts the cloud channel after a configuration update | Wait for the next `CloudConnected`. If it does not arrive, check connectivity and the shared secret |
| Cloud API returns device busy (`1001`) | An operation is running on the terminal, or another Cloud request is being processed | Retry when the current operation has finished |

### The SSK is the linking credential

The `sharedSecret` you pass to `HandpointCredentials` is used in two ways:

1. Authenticates the IPC session with the on-device Payments App (standalone path)
2. Derives the `CrKeyCloud` header sent to `GET /init` — a server-side HMAC that the Handpoint Cloud validates

Both use the exact same SSK value. If the SSK is even one character different from what was loaded on the terminal during enrollment, `/init` returns 400 and `CloudConnected` never fires. **The canonical source of truth is `GET /devices`** — the SSK in the response is what the Handpoint Cloud expects.

### Verifying terminal enrollment

Check whether the terminal's serial number is enrolled and the `cloudApiKey` is valid for it:

```bash
curl -H "ApiKeyCloud: YOUR_CLOUD_API_KEY" https://cloud.handpoint.io/devices
```

If the response lists your terminal's serial number, the API key is valid and the terminal is enrolled. If the terminal is absent, contact Integration Support — the terminal may not be enrolled or the API key may belong to a different merchant.

## Transaction recovery in integrated mode

Transaction recovery works identically to standalone. Persist the `transactionReference` before calling any operation; if `endOfTransaction` does not arrive within your timeout, call `getTransactionStatus()`:

```kotlin
hapi.getTransactionStatus(transactionReference)
// Result arrives in transactionResultReady()
```

For Cloud API–initiated transactions, the `transactionReference` is assigned by the server and included in the `transactionStarted` callback — save it there.

→ Full recovery guide: [Transaction recovery — Android SDK](/reference/transaction-recovery-android-sdk)

## Certification checklist

**In addition to the standard [PAX validation checklist](/reference/validate-integration-android-sdk):**

- [ ] `cloudApiKey` provided in `HandpointCredentials` (or SDK initialised without credentials), if you use Remote operations
- [ ] Device address is `""` (empty string) for `ConnectionMethod.ANDROID_PAYMENT`
- [ ] `Events.TransactionStarted` implemented — `transactionStarted()` fires for Cloud API–initiated transactions
- [ ] `CloudConnected` tracked separately from `InitialisationComplete` — app does not signal "fully ready" until both fire
- [ ] 15 s timeout implemented after `InitialisationComplete` — surface an error if `CloudConnected` does not arrive
- [ ] `CloudDisconnected` handled — app stops signalling Cloud readiness until the next `CloudConnected`
- [ ] UI does not wait for `transactionStarted()` after a refused Cloud request
- [ ] Both card-present and Cloud API–initiated transactions tested end-to-end
- [ ] `transactionReference` from `transactionStarted()` persisted for recovery
- [ ] `result.transactionOrigin` checked in `endOfTransaction` where source-specific behaviour is needed (`STANDALONE` vs `CLOUD`)
