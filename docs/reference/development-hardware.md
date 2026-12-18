---
title: Development hardware
sidebar_position: 3
description: Hardware requirements and testing guidance for Handpoint SDK integrations.
---

# Development hardware

All Handpoint integrations require a **physical device** — there is no simulated or virtual payment terminal. We recommend the development team keeps the device with them after live deployment for ongoing troubleshooting and future feature development.

---

## Android SDK — PAX terminals (REST API or native on-terminal) {#android-sdk--pax-devices-rest-api-or-native-on-terminal}

For card-present integrations using a PAX terminal (via REST API or Android SDK native), you can use either a **production terminal** or a **debug terminal**.

### Debug terminal (recommended for development) {#pax-debug-device-recommended-for-development}

PAX production firmware **rejects unsigned APKs**. A debug terminal accepts unsigned builds and connects to the Handpoint **staging environment** for testing.

1. **Request a debug terminal from your referring partner.** Your referring partner is the entity that onboarded you to Handpoint — contact them to arrange hardware.
2. **Build your APK using RC candidates provided by the Handpoint Integration Support team.** Do not build against the production SDK release; use the release candidate builds supplied by your integration contact.
3. Install via ADB: `adb install app-debug.apk`
4. The debug terminal connects to the Handpoint **staging environment** automatically.

:::info Debug vs production terminals
See the full guide on debug terminal injection and behaviour differences:
[Manual key injection — debug terminals](/reference/manual-injection)
:::

:::caution
Do not install unsigned APKs on production PAX terminals — this will fail and may trigger security alerts on the terminal.
:::

### Production terminal {#production-pax-device}

A production terminal can also be used for development. It processes real transactions against the configured acquirer. Use test PANs and low amounts during development, and ensure the merchant account is set up for testing with your acquirer.

---

## Android SDK / iOS SDK — HiLite (DATECS) devices

HiLite devices connect via Bluetooth. Request a HiLite device from your **referring partner**.

:::info HiLite vs PAX capabilities
HiLite supports a subset of PAX terminal operations. See [HiLite vs PAX — Capability Comparison](/reference/hilite-vs-pax) for the full matrix of what's available per SDK path and how back-office operations can fill the gaps.
:::

HiLite devices connect via **Bluetooth** to the native Android or iOS SDK — they do not use the REST API. There is no staging path for HiLite; testing is done against a **TEST/DEMO merchant** configured in production, which uses ViscusDummy to mock real acquirer responses.

When the merchant goes live, new unique credentials are issued for the live merchant account. The HiLite device continues to connect to the same production environment — the merchant type changes from DEMO to live.

**iOS:** Requires a provisioning profile that includes the `com.datecs.pinpad` external accessory protocol.

---

## Cordova

Cordova wraps the native Android SDK (PAX + HiLite) and iOS SDK (HiLite). Hardware requirements are the same as the respective native platforms above.

---

## DEMO merchants and ViscusDummy {#demo-merchant}

A **DEMO merchant** is a Handpoint merchant account provisioned against **ViscusDummy**, which simulates acquirer responses without moving funds. DEMO merchants are available in both the staging (`cloud.handpoint.io`) and production (`cloud.handpoint.com`) environments.

| | DEMO merchant |
|---|---|
| **Card requirements** | Any physical card — chip, contactless, or magstripe. **Interac cards are not supported** (ViscusDummy has no Interac routing) |
| **Test PANs** | None needed — response is determined by the **amount** alone |
| **Funds movement** | None — approvals are simulated and do not settle |
| **Environment** | Both staging and production support DEMO merchants |
| **Acquirer** | ViscusDummy (not a real acquirer) |

Contact your Handpoint Integration Engineer to provision a DEMO merchant for your development account.

:::info Interac requires a separate test merchant
ViscusDummy does not support Interac. Interac testing uses **TNSDummy**, a separately provisioned mock server — see the [Interac test cards section](#interac-test-cards) below.
:::

---

## Testing with trigger amounts {#trigger-amounts}

When testing against the **TEST/DEMO merchant** (HiLite devices) or a PAX terminal on the **staging environment**, use the following amounts (in **minor units** — cents/pence) to simulate specific gateway responses. These are powered by **ViscusDummy** in staging.

All other amounts process as authorized transactions. ViscusDummy does not validate PANs — any physical card or test card that can present chip, contactless, or magstripe to the terminal will be authorized. The outcome is determined by the amount only.

### General transaction behaviour

| Amount | Behaviour | `finStatus` | `statusMessage` |
|---|---|---|---|
| `3779` | Issuer response code `01` — Refer to issuer | `DECLINED` | `"Refer to card issuer"` |
| `3784` | Issuer response code `05` — Not authorized | `DECLINED` | `"Transaction failed"` |
| `3793` | Issuer response code `04` — Pick up card | `DECLINED` | `"Pick-up card"` |
| `3757` | Partially approved — `totalAmount` < `requestedAmount` | `PARTIAL_APPROVAL` | `"Approved or completed successfully"` |
| `3768` | Request timeout | `FAILED` | `"Error connecting to authorization provider"` |
| `3741` | Processing error / unauthorized | `FAILED` | `"Processing error"` |

### Tip adjustment

| Amount | Behaviour |
|---|---|
| `3784` | Issuer response code `05` — Not authorized |
| `3768` | Request timeout |

### SCA / Strong Customer Authentication

These amounts simulate issuer SCA challenges and withdrawal-limit responses. The test case code column maps to specific ViscusDummy test scenarios.

:::info SCA triggers do not necessarily decline the transaction
These amounts cause the mock issuer to return a challenge response code (`61`, `65`, or `70`) to the terminal. The terminal then either:
- Presents a cardholder verification prompt (PIN, contactless limit prompt, etc.) and, if completed, reports back **`AUTHORISED`** to your integration.
- Or declines if the SCA step cannot be completed.

**Monitor the terminal screen** during SCA tests — the interesting behaviour is what the terminal shows the cardholder, not just the final `finStatus`.
:::

| Amount | Test case | Response code | Description | SCA required | `actionCode` |
|---|---|---|---|---|---|
| `6165` | — | `61` | Exceeds withdrawal amount limit | No | `0065` |
| `155` | `MCD_55_01_01` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `165` | `MCD_65_01_01` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1102` | `T6_11_02` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1104` | `T6_11_04` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1110` | `T6_11_10` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1112` | `T6_11_12` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1114` | `T6_11_14` | `65` | Exceeds withdrawal frequency limit | No | `0065` |
| `1115` | `T6_11_15` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `1116` | `T6_11_16` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `1117` | `T6_11_17` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `1118` | `T6_11_18` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `1119` | `T6_11_19` | `65` | Exceeds withdrawal frequency limit | **Yes** | `0065` |
| `1101` | `T6_11_01` | `70` | Cardholder to contact issuer | **Yes** | `0070` |
| `1103` | `T6_11_03` | `70` | Cardholder to contact issuer | **Yes** | `0070` |
| `1109` | `T6_11_09` | `70` | Cardholder to contact issuer | **Yes** | `0070` |
| `1111` | `T6_11_11` | `70` | Cardholder to contact issuer | **Yes** | `0070` |

<details>
<summary>EMV fields for SCA test cases</summary>

Some SCA test cases include specific EMV fields injected by ViscusDummy into the response. These are for low-level EMV testing only — most SDK integrations do not need to inspect this data.

| Amount | Test case | `emvData` |
|---|---|---|
| `1102` | `T6_11_02` | `9F36020002910A5722F90461A4F0763141` |
| `1104` | `T6_11_04` | `9F36020002910A960352251058DF033141` |
| `1110` | `T6_11_10` | `9F36020002910A555EDC4A21F1F0723141` |
| `1112` | `T6_11_12` | `9F36020002910A809B40BB8D6FCCFA3141` |
| `1114` | `T6_11_14` | `9F36020002910A8D61FDF0BF292A3C3141` |
| `1115` | `T6_11_15` | `9F36020002910A9895847308201C433730` |
| `1116` | `T6_11_16` | `9F36020002910AA07A3E62227A64C93730` |
| `1117` | `T6_11_17` | `9F36020002910A660923D5C65E19133730` |
| `1118` | `T6_11_18` | `9F36020002910A8CEDCA1DF65591393730` |
| `1119` | `T6_11_19` | `9F36020002910A3BD9FAC2CC9AB6B23730` |
| `1101` | `T6_11_01` | `910AF820D48D879DA1DA37308A023730` |
| `1103` | `T6_11_03` | `910ACE6DB89DB783C7DD37308A023730` |
| `1109` | `T6_11_09` | `910A0427E4CB8DB1DB4A37308A023730` |
| `1111` | `T6_11_11` | `910A0427E4CB8DB1DB4A37308A023730` |

</details>

---

## Interac test cards {#interac-test-cards}

Use these PANs when testing against a **TNSDummy staging merchant** configured for Interac debit processing. They are separate from the ViscusDummy trigger amounts — the two dummy servers are provisioned independently and are not interchangeable.

| PAN | Type | Expected result |
|---|---|---|
| `001202000071200` | Interac debit | Authorized |
| `001202000071135` | Interac debit | Authorized |

### Constraints — read carefully before testing

| Constraint | Value | Reason |
|---|---|---|
| **Required acquirer** | TNS + Interac (TNSDummy) | ViscusDummy has no Interac support |
| **Card interface** | EMV chip insert only | Interac does not support contactless (NFC/tap), magnetic stripe, or MOTO/keyed-entry on these Interac test cards |
| **Trigger amounts** | None — TNSDummy always approves | There are no decline-trigger amounts for Interac test cards |
| **Currency** | CAD | Interac is a Canadian debit network |

### Provisioning

A TNSDummy Interac staging merchant is separate from the default DEMO/ViscusDummy merchant. Contact Handpoint Integration Support to provision one. Provide:

- Your acquirer account: TNS
- Network: Interac debit
- Environment: staging

### AI agent usage note

To test Interac with the Cloud API or Android/iOS SDK:

1. Use a staging `cloudApiKey` and `sharedSecret` issued against a TNSDummy **Interac** merchant — not the standard ViscusDummy DEMO merchant.
2. Set `currency` to `"CAD"`.
3. Present the test PAN via **chip insert** (EMV). Do not attempt tap or swipe — those card entries will fail or fall back to a non-Interac path.
4. Do not include a `transactionReference` on reversal, refund, or capture operations — only on the originating sale or pre-authorization. See [Transaction recovery](/reference/transaction-recovery-android-sdk) for the correct field scoping.
