---
title: Cordova SDK — Integration Guide
sidebar_position: 7
description: Step-by-step guide to integrating the Handpoint Cordova plugin for cross-platform Cordova and Ionic apps — setup, terminal connection, transaction flow, recovery, and certification.
---

# Cordova SDK — Integration Guide

:::info AI coding agents
Fetch the integration-path skill for machine-readable setup guidance and code examples: [`/.well-known/skills/paths/cordova.md`](pathname:///.well-known/skills/paths/cordova.md)
:::

## What is this integration path?

The Handpoint Cordova plugin (`cordova-plugin-handpoint`) brings payment capabilities to **cross-platform Cordova and Ionic applications**. It supports both PAX terminals (via Cloud) and HiLite Bluetooth readers.

Choose this path when your team is already building in Cordova or Ionic and wants payment without a separate native SDK.

## When to use it

| ✅ Good fit | ❌ Not a good fit |
|---|---|
| Your app is built with Cordova or Ionic | You're building a native Android app — use the [Android PAX](/reference/android-pax-integration-guide) or [Android HiLite](/reference/android-hilite-integration-guide) path |
| You need a single codebase for Android and iOS | You need iOS + HiLite — the [iOS HiLite path](/reference/ios-hilite-integration-guide) is the native option |
| You're targeting PAX Cloud or HiLite Bluetooth | You need advanced pre-authorization — not supported on HiLite via Cordova |

:::info Back-office operations are always available
[Back-office REST API](/reference/backoffice-integration-guide) operations — tip adjustment, reversals, refunds, MOTO charges, batch management, deferred tokenization — are available **alongside any integration path** you choose. They go server-side directly to the payment gateway with no terminal or SDK required. Subject only to acquirer support.
:::

## Capabilities not available on HiLite via Cordova

- Pre-authorization
- MOTO / remote sale on-terminal

## How it works

```
Your Cordova / Ionic App
    │  HAPI.sale({ amount, currency })
    ▼
cordova-plugin-handpoint
    │  Cloud (PAX) or Bluetooth (HiLite)
    ▼
PAX Terminal or HiLite Reader
    │  chip / tap / swipe + P2PE
    ▼
handpoint.endOfTransaction DOM event
```

## Authentication

| Credential | Purpose | Provisioned by |
|---|---|---|
| `apiKey` | Merchant API key for Cloud connection | Handpoint Integration Support |
| `sharedSecret` | For Bluetooth (HiLite) — authenticates to reader | Handpoint Integration Support |

## Setup

### 1. Request credentials

Contact your Handpoint Integration Support engineer for:
- A merchant API key (PAX Cloud) or SSK (HiLite)
- A production terminal on a DEMO merchant, or a HiLite reader

### 2. Install the plugin

**Cordova:**
```bash
cordova plugin add cordova-plugin-handpoint
```

**Ionic:**
```bash
npm install cordova-plugin-handpoint
ionic cap sync
```

### 3. Initialise

```javascript
// PAX SmartPOS (Cloud path)
handpoint.setup({
    sharedSecret:          'YOUR_SHARED_SECRET',
    automaticReconnection: true
}, successCallback, errorCallback);

// HiLite Bluetooth path
handpoint.setup({
    sharedSecret:          'YOUR_SHARED_SECRET',
    automaticReconnection: true
}, successCallback, errorCallback);
```

Call `handpoint.setup()` once on app start. Do not re-initialise per transaction.

### 4. Register event listeners

```javascript
// Transaction result
document.addEventListener('handpoint.endOfTransaction', function(event) {
    const result = event.detail.transactionResult;
    handleResult(result);
});

// Device discovery (HiLite Bluetooth path)
document.addEventListener('handpoint.deviceDiscoveryFinished', function(event) {
    const devices = event.detail.devices;
    if (devices.length > 0) {
        HAPI.connect({ deviceName: devices[0].name }, success, error);
    }
});
```

### 5. Connect to a terminal

**PAX Cloud:**
```javascript
// Connect by device name (serial-model format)
HAPI.connect({ deviceName: '0821032395-PAXA920' }, successCallback, errorCallback);
```

**HiLite Bluetooth — discovery:**
```javascript
HAPI.startMonitoring(successCallback, errorCallback);
// deviceDiscoveryFinished event fires with the list
```

## Your first transaction

```javascript
// Amount in smallest currency unit — £10.00 = 1000
HAPI.sale({
    amount:            1000,
    currency:          'GBP',
    customerReference: 'ORDER-123'
}, successCallback, errorCallback);

// Result arrives in handpoint.endOfTransaction event
```

### Reading the result

```javascript
document.addEventListener('handpoint.endOfTransaction', function(event) {
    const result   = event.detail.transactionResult;
    const status   = result.finStatus;     // 'AUTHORISED', 'DECLINED', etc.
    const txId     = result.transactionID; // store for reversals and refunds

    switch (status) {
        case 'AUTHORISED':
            db.markPaid(txId);
            break;
        case 'DECLINED':
        case 'CANCELLED':
        case 'FAILED':
            db.clearPending();
            break;
        case 'UNDEFINED':
            // Do not retry — recover via getTransactionStatus
            startBackgroundRecovery(savedTransactionReference);
            break;
    }
});
```

:::warning `UNDEFINED` means unknown — do not retry
`UNDEFINED` indicates no result was received (e.g. connection dropped after card tap). The transaction may have processed. Always recover via `HAPI.getTransactionStatus()` before retrying.
:::

## Transaction recovery

Always save a `transactionReference` you generate before starting any operation.

```javascript
const transactionReference = generateUUID();
db.savePendingTransaction(transactionReference);

HAPI.sale({
    amount:               1000,
    currency:             'GBP',
    transactionReference: transactionReference
}, success, error);
```

On `UNDEFINED` or app restart with a pending transaction reference:

```javascript
function startBackgroundRecovery(ref) {
    HAPI.getTransactionStatus(
        { transactionReference: ref },
        function(result) {
            if (result.finStatus === 'IN_PROGRESS' || result.finStatus === 'UNDEFINED') {
                // Poll again in 10 s
                setTimeout(() => startBackgroundRecovery(ref), 10_000);
                return;
            }
            // Wait 60 s before acting (covers PARTIAL_APPROVAL window)
            setTimeout(() => {
                if (result.finStatus === 'AUTHORISED') {
                    sendReversal(result.transactionID);
                }
                db.clearPending(ref);
            }, 60_000);
        },
        function(error) {
            console.error('getTransactionStatus error:', error);
        }
    );
}

// On app startup
const pending = db.getPendingTransaction();
if (pending) startBackgroundRecovery(pending.ref);
```

→ Full implementation: [Transaction recovery — Cordova SDK](/reference/transaction-recovery-cordova-sdk)

## Operations available

| Operation | Method |
|---|---|
| **Sale** | `HAPI.sale({ amount, currency, customerReference? })` |
| **Refund** | `HAPI.refund({ amount, currency, originalTransactionID? })` |
| **Reversal** | `HAPI.reversal({ originalTransactionID, amount? })` |
| **Pre-authorization** | `HAPI.preAuthorization({ amount, currency })` — PAX only |
| **Pre-authorization capture** | `HAPI.preAuthorizationCapture({ amount, originalTransactionID })` — PAX only |
| **Pre-authorization reversal** | `HAPI.preAuthorizationReversal({ originalTransactionID })` — PAX only |
| **Tip adjustment** | `HAPI.tipAdjustment({ tipAmount, originalTransactionID })` |
| **Get Transaction Status** | `HAPI.getTransactionStatus({ transactionReference })` |
| **Stop transaction** | `HAPI.stopCurrentTransaction()` |

Acquirer-specific availability: see your acquirer's page for supported features: [EPI](/acquirers/epi) · [PAYSAFE](/acquirers/paysafe) · [EmerchantPay](/acquirers/emerchantpay) · [Paystrax](/acquirers/paystrax).

## Trigger amounts {#test-amounts}

Pass amounts in **minor units** (cents / pence). Use the full trigger table — including partial approval (3757) and timeout (3768) — from [Development hardware: Testing with trigger amounts](/reference/development-hardware#trigger-amounts). Any amount not in the table approves.

## Validation & certification

**Required for every integration:**

- [ ] `transactionReference` generated and persisted before each `HAPI.sale()` call — [scoping rules](/reference/transaction-reference)
- [ ] `handpoint.endOfTransaction` listener registered before any transaction starts
- [ ] `UNDEFINED` recovery flow implemented and tested
- [ ] App-restart recovery — pending transaction reference polled on startup
- [ ] Partial approval handled — `PARTIAL_APPROVAL` detected; collect split tender or send automatic reversal ([partial approval guide](/reference/partial-approval))

→ Full scenario checklist: [Validate your integration](/reference/validate-integration)

→ Error codes: [Error codes](/reference/error-codes)

## See Also

- [Cordova Objects Reference](/reference/cordova-objects-reference) — full type definitions for transaction results, options, and enums
- [Cordova Events Reference](/reference/cordova-events) — all SDK callback events and their payloads
