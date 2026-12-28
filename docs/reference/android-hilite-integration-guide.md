---
title: Android HiLite — Integration Guide
sidebar_position: 3
description: Step-by-step guide to integrating the Handpoint Android SDK with a HiLite Bluetooth card reader — setup, device discovery, transaction flow, and certification.
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Android HiLite — Integration Guide {#android-sdk-hilite--integration-guide}

:::info AI coding agents
Fetch the integration-path skill for machine-readable setup guidance and code examples: [`/.well-known/skills/paths/android-hilite.md`](pathname:///.well-known/skills/paths/android-hilite.md)
:::

## What is this integration path?

The Android HiLite path runs your Android application on a **phone or tablet** and communicates with a HiLite Bluetooth card reader. Your POS app lives on the mobile device; the HiLite handles card reading, chip/tap/swipe, and P2PE encryption.

Choose this path when merchants need to accept payments away from a fixed counter — table-side, market stalls, field sales, or any mobile payment scenario.

## When to use it

| ✅ Good fit | ❌ Not a good fit |
|---|---|
| Your Android app runs on a phone or tablet paired with a HiLite reader | Your app runs on the PAX terminal itself — use the [Android PAX path](/reference/android-pax-integration-guide) |
| Merchants need to take payments on the move | You need a fixed counter with a networked terminal — use the [Cloud API](/reference/cloud-api-integration-guide) |
| You want a compact, battery-powered card reader | You need iOS support — use the [iOS HiLite path](/reference/ios-hilite-integration-guide) |

:::info Back-office operations are always available
[Back-office REST API](/reference/backoffice-integration-guide) operations — tip adjustment, reversals, refunds, MOTO charges, batch management, deferred tokenization — are available **alongside any integration path** you choose. They go server-side directly to the payment gateway with no terminal or SDK required. Subject only to acquirer support.
:::

## Capabilities not available on HiLite

- **Pre-authorization** — no on-device pre-authorization flow on HiLite
- **Remote sale on-terminal** — HiLite has no manual card entry keypad
- **`getTransactionStatus` polling** — currently PAX only
- **Fee mitigation and Level 2 data** — the SDK sends the reader the amount you pass, unchanged. It does not add a fee or a tax and does not send `fee`, `surchargeAmount`, `taxInformation` or `purchaseOrderNumber` to the reader. See [Fee Mitigation](/reference/fee-mitigation)
- **Initialisation without credentials** — the `HapiFactory.getAsyncInterface(...)` overloads without `HandpointCredentials` load the credentials from a PAX terminal's remote configuration. With a HiLite, always pass `HandpointCredentials`
- **PAX-only SDK features** — `Events.CardRead` (7.1014.5+), the experimental batch operations (`batchClose`, `batchSummary`, `batchDetails`), the `MerchantChanged` status and Store and Forward are not available on the HiLite path

## How it works

```
Your Android App (phone / tablet)
    │  hapi.sale() …
    ▼
Handpoint Android SDK
    │  Bluetooth
    ▼
HiLite Card Reader
    │  chip / tap / swipe + P2PE
    ▼
Acquirer / Card Network (via mobile data or Wi-Fi)
    │
    ▼
endOfTransaction(TransactionResult)
```

## Authentication

| Credential | Purpose | Provisioned by |
|---|---|---|
| `sharedSecret` | Authenticates your app to the HiLite reader | Handpoint Integration Support |

The HiLite Bluetooth path does not use a `cloudApiKey` — the reader connects directly over Bluetooth, not through the Handpoint Cloud.

The shared secret is required: it secures the link between the SDK and the reader. Since SDK 7.1015.0 the SDK converts it to uppercase, so a lowercase secret works.

## Setup

### 1. Request credentials and hardware

Contact your Handpoint Integration Support engineer for:
- A merchant `sharedSecret`
- A HiLite Bluetooth reader

### 2. Add the SDK dependency

```groovy
// build.gradle (app module)
dependencies {
    implementation 'com.handpoint.api:sdk:7.x.x'
}

// Top-level build.gradle
allprojects {
    repositories {
        google()
        mavenCentral()   // transitive dependencies only — the Handpoint SDK is not on Maven Central
        maven {
            name = "HandpointNexus"
            url = uri("https://nexus.handpoint.ninja/repository/public/")
            credentials {
                // Keep the Nexus credentials out of source control (gradle.properties or local.properties)
                username = findProperty("nexusUsername")
                password = findProperty("nexusPassword")
            }
        }
    }
}
```

**Required `build.gradle` settings:**

```groovy
android {
    defaultConfig {
        minSdkVersion 22
        multiDexEnabled true
        // No NDK abiFilters needed for HiLite-only integrations
    }
    packaging {
        jniLibs { pickFirsts += ['**/*.so'] }
    }
}
```

### 3. Update AndroidManifest.xml

```xml
<application
    android:extractNativeLibs="true"
    ...>

    <activity
        android:launchMode="singleTask"
        ...>
```

Add Bluetooth permissions (Android 12+):
```xml
<uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
```

### 4. Implement the Events interface and initialise

```kotlin
class MainActivity : AppCompatActivity(), Events.MposRequired {

    private lateinit var hapi: Hapi

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val credentials = HandpointCredentials(
            sharedSecret = "0102030405060708091011121314151617181920212223242526272829303132"
        )
        hapi = HapiFactory.getAsyncInterface(this, this, credentials, Settings())
        hapi.registerEventsDelegate(this)
    }

    // Required: fires when an operation completes
    override fun endOfTransaction(result: TransactionResult, device: Device) { }

    // Required: SDK status updates
    override fun currentTransactionStatus(statusInfo: StatusInfo, device: Device) { }

    // Required: connection state changes
    override fun connectionStatusChanged(status: ConnectionStatus, device: Device) { }

    // Required: list of discovered Bluetooth devices
    override fun deviceDiscoveryFinished(devices: List<Device>) {
        // Connect to the user-selected device
        if (devices.isNotEmpty()) {
            hapi.connect(devices.first())
        }
    }

    // Required: signature prompt (HiLite has no signature screen — always accept)
    override fun signatureRequired(signatureRequest: SignatureRequest, device: Device) {
        hapi.signatureResult(true)
    }

    override fun transactionResultReady(result: TransactionResult, device: Device) { }
}
```

## Connecting to the HiLite

### Option A — Discovery

```kotlin
hapi.searchDevices(ConnectionMethod.BLUETOOTH)
// deviceDiscoveryFinished fires with a list of nearby readers
```

### Option B — Direct connect by MAC address

```kotlin
val device = Device(
    name    = "PP0513901435",
    address = "68:AA:D2:00:D5:27",   // always UPPER CASE
    port    = "",
    connectionMethod = ConnectionMethod.BLUETOOTH
)
hapi.connect(device)
```

By default, the SDK reconnects automatically if the connection is lost. To disable it, pass a `Settings` instance at initialisation:
```kotlin
val settings = Settings().apply { automaticReconnection = false }
hapi = HapiFactory.getAsyncInterface(this, this, credentials, settings)
```

## Your first transaction

```kotlin
// Amount in smallest currency unit — £10.00 = BigInteger("1000")
// The amount is sent to the reader as given: the SDK adds no fee and no tax on this path
val op: OperationStartResult = hapi.sale(BigInteger("1000"), Currency.GBP)
// Final result arrives in endOfTransaction
```

### Reading the result

```kotlin
override fun endOfTransaction(result: TransactionResult, device: Device) {
    when (result.finStatus) {
        FinancialStatus.AUTHORISED         -> chargeCard(result)
        FinancialStatus.DECLINED           -> showDeclined()
        FinancialStatus.CANCELLED          -> showCancelled()
        FinancialStatus.FAILED             -> showError()
        FinancialStatus.PARTIAL_APPROVAL -> handlePartialApproval(result)
        else                               -> {}
    }
}
```

## Transaction recovery

HiLite does not support `getTransactionStatus`. If the result is not delivered:

1. Mark the transaction as pending in your database.
2. If a Cloud API key is available, poll `GET https://transactions.handpoint.com/transactions/{transactionReference}/status/all` from your server.
3. On `AUTHORISED` with no prior record, send a remote reversal via the Cloud API.

Always persist `transactionReference` before starting a transaction.

## Operations available

| Operation | HiLite support |
|---|---|
| **Sale** | ✅ |
| **Refund** | ✅ — send the refund total as the amount. <span class="badge badge--success">New in 7.1015.0</span> A refund whose options set `surchargeAmount`, `fee`, `taxAmount` or `taxInformation` does not start (`operationStarted = false` and a FAILED `endOfTransaction`) |
| **Reversal** | ✅ |
| **Tokenization** | ✅ |
| **Pre-authorization** | ❌ HiLite SDK — ✅\* initial requires terminal; capture/increase via back office |
| **MOTO Sale** | ❌ (no keypad) — ✅\* remote sale via back office (EPI/EMP, card token) |
| **Tip adjustment** | ✅ (EPI, Paysafe — non-Interac cards only). A tip of zero removes the tip |
| **Partial reversal** | ❌ HiLite SDK — ✅\* via back-office REST API (EPI only) |
| **stopCurrentTransaction** | ❌ (always returns `false` on the HiLite path) |
| **Get Transaction Status** | ❌ (PAX only) |

\* Available server-side via [remote sale & refund guide](/reference/moto-guide) — no reader required.

Acquirer-specific availability: see your acquirer's page for supported features: [EPI](/acquirers/epi) · [PAYSAFE](/acquirers/paysafe) · [EmerchantPay](/acquirers/emerchantpay) · [Paystrax](/acquirers/paystrax).

## Device management

Methods available on the `Hapi` instance for managing the HiLite connection and terminal state.

| Method | Signature | Notes |
|---|---|---|
| **Disconnect** | `hapi.disconnect(): Boolean` | Stops the active Bluetooth connection or reconnection attempt. Do not call mid-transaction — it ignores current state. |
| **Get paired devices** | `hapi.getPairedDevices(method: ConnectionMethod): List<Device>` | Returns all terminals paired via the specified connection type. Use `ConnectionMethod.BLUETOOTH` for HiLite. |
| **Get EMV configuration** | `hapi.getEMVConfiguration(): Boolean` | Async; fetches the EMV configuration report from the terminal. Result delivered via `Events.ReportResult`. |
| **Flash reset** | `hapi.deleteDeviceConfig()` | Sends a command to delete the terminal's stored configuration (factory-style reset). |
| **Set locale** | `hapi.setLocale(locale: SupportedLocales)` | Sets the SDK UI language and regional number/date formatting. |
| **Get manufacturer** | `hapi.getDeviceManufacturer(): Manufacturer` | Returns `Manufacturer.DATECS` for all HiLite hardware. |
| **Set log level** | `hapi.setLogLevel(level: LogLevel): Boolean` | Sets the SDK log level and sends it to the reader. Levels: `None`, `Error`, `Info` (default), `Full`, `Debug`. <span class="badge badge--success">New in 7.1015.0</span> The SDK log honours this level in every build; card data and credentials are redacted from SDK logs. |
| **Update** | `hapi.update(): Boolean` | Asks the connected HiLite to run its own update from the Handpoint server. Progress arrives in `currentTransactionStatus` as `UpdateStarted`, `UpdateProgress`, `UpdateFinished` or `UpdateFailed`. On PAX terminals `update()` only refreshes the configuration; that does not apply to the HiLite. |

:::note HiLite limitations
`stopCurrentTransaction()` always returns `false` on HiLite. `printReceipt()` is not available on the HiLite path: it returns `false` and reports `PrintError.CantConnectToPrinter` through `Events.PrinterEvents.printError`. `getTransactionStatus()` is PAX-only and is not available on HiLite.
:::

## Validation & certification

**Required for every integration:**

- [ ] Bluetooth discovery and direct connect both tested
- [ ] `signatureRequired` callback handled — always call `signatureResult(true)` and display merchant receipt for actual signature verification
- [ ] `transactionReference` persisted before each operation
- [ ] Automatic reconnection behaviour verified (or disabled intentionally)

→ Full scenario checklist: [Validate your integration](/reference/validate-integration)

→ Error codes: [Error codes](/reference/error-codes)

## See Also

- [Android Objects Reference](/reference/android-objects-reference) — full type definitions for transaction results, options, and enums
- [Android Events Reference](/reference/android-events-reference) — all SDK callback events and their payloads
