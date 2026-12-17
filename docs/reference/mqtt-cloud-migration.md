---
title: "Cloud Channel Migration to MQTT"
sidebar_label: "Cloud Channel Migration to MQTT"
description: "Breaking changes of the MQTT (AWS IoT Core) cloud channel in Android SDK 7.1016.0: outbound TCP 8883, best-effort carry-over of pending results on upgrade, the foreground service and its permissions, compileSdk 35, cloud connection events, and HTTPS callback URLs."
last-reviewed: "2026-12-17"
---

# Cloud Channel Migration to MQTT

:::caution Under development
This page describes a change in Android SDK 7.1016.0, which is not released yet.
Read it to prepare your terminals, network and app, and confirm availability with your Handpoint contact.
:::

From Android SDK **7.1016.0**, the PAX terminal receives Cloud API requests over a second cloud channel: **MQTT**, through AWS IoT Core. It runs next to the existing Pusher channel. Most of the change is inside the SDK. This page lists only what you have to check or change.

| You are | What to check |
|---|---|
| Network administrator of the terminal's network | [Open outbound TCP 8883](#network) |
| Android SDK (PAX) integrator using a `cloudApiKey` | [Pending results on upgrade](#pending-results), [manifest and foreground service](#manifest), [build requirements](#build), [cloud connection events](#events), [removed public API](#removed-api) |
| Cloud API (REST) partner | [Network](#network), [pending results on upgrade](#pending-results), [HTTPS callback URL](#cloud-api) |
| Merchant using the Handpoint Payments App in integrated mode | [Network](#network), [pending results on upgrade](#pending-results), [ongoing notification](#manifest) |

## Network: open outbound TCP 8883 {#network}

The terminal connects to AWS IoT Core on **TCP port 8883**, using mutual TLS 1.2 with a device certificate it gets from the Cloud API. Allow outbound connections on port 8883 from the terminal's network.

1. There is no fallback to port 443. A firewall or proxy that only allows outbound 443 blocks the MQTT channel.
2. Keep the access the terminal already has: HTTPS to the Cloud API and Pusher. During the transition the terminal uses both channels and stays reachable while at least one of them is up.

## Pending results on upgrade {#pending-results}

The terminal keeps the result of each Cloud API transaction until it is delivered to the request's `callbackUrl`. It retries while the terminal is offline or the endpoint is down. SDK 7.1016.0 moves these results to a new store.

The first time the upgraded terminal connects to the Handpoint cloud, the SDK makes a **best effort** to carry over the results still waiting. It moves them to the new store, delivers them to their `callbackUrl` and then deletes the old store. If it can't move a result, it keeps that result in the old store and tries again the next time the terminal connects.

:::warning Limitations of the carry-over
**Dropped results.** These results are not carried over, and your server never receives them through the callback:

- **Older than 2 days:** results stored more than 2 days before the upgraded terminal first connects to the cloud. The new store keeps a result for 2 days at most.
- **No `callbackUrl`:** results of requests sent without one, such as JavaScript SDK requests. From 7.1016.0 these results are sent live and never stored.
- **Unreadable:** results the SDK can't read back, for example because the old store is damaged.

The transaction itself is not affected: an approved payment stays approved.

**Repeated results.** A result carried over can reach your `callbackUrl` more than once, for example if the terminal shuts down during the carry-over. Treat a second result for the same transaction as a duplicate.
:::

1. **Before the upgrade:** make sure the terminal is online and your callback endpoint is reachable, so pending results are delivered first and none of them depends on the carry-over. Upgrade terminals while no Cloud API transaction is in progress.
2. **Right after the upgrade:** connect the terminal to the cloud. The carry-over runs then, and a result that has passed 2 days by that time is dropped.
3. **Afterwards:** recover the result of any Cloud API transaction your server has no result for through the [transaction recovery flow](/reference/transaction-recovery), using its `transactionReference`.

## Android manifest and foreground service {#manifest}

The SDK now merges these entries into your app's manifest:

```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />

<service
    android:name="com.handpoint.api.cloud.infrastructure.aws.mqtt.MqttService"
    android:exported="false"
    android:foregroundServiceType="specialUse">
    <property
        android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
        android:value="Keeps the payment terminal connected to the Handpoint cloud so it can receive payment requests" />
</service>
```

The service holds the MQTT connection, so the terminal stays connected while your app is in the background.

1. While the service runs, the app shows an ongoing, low-importance notification titled **"Connected to Handpoint cloud"**, on the **"Cloud connection"** channel. On Android 13 and later the notification is only visible if your app holds `POST_NOTIFICATIONS`; the service runs either way.
2. The service holds a partial wake lock so the connection survives with the screen off.
3. The SDK starts the service when it starts, on `InitialisationComplete` and `UpdateConfigFinished`, and when the terminal moves to another merchant. Android 12 and later refuse a foreground service start from an app in the background. MQTT then waits for the next of those triggers, while Pusher keeps working.
4. Apps distributed on Google Play must declare the `specialUse` foreground service type during review. The SDK already supplies the subtype description shown above, which you can use as the justification.

:::note Apps that never use the cloud
If your app never receives Cloud API requests (for example, a Bluetooth or USB-only integration), you can remove the service and both permissions from your merged manifest:

```xml
<manifest xmlns:tools="http://schemas.android.com/tools" …>
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" tools:node="remove" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" tools:node="remove" />
    <application …>
        <service
            android:name="com.handpoint.api.cloud.infrastructure.aws.mqtt.MqttService"
            tools:node="remove" />
    </application>
</manifest>
```
:::

## Build requirements {#build}

1. Compile your app with **`compileSdk 35`** or higher. The SDK now depends on WorkManager 2.10.5, which requires it.
2. The SDK brings in these new dependencies: Eclipse Paho MQTTv5 client `1.2.5`, BouncyCastle `bcpkix-jdk18on` `1.78.1` and AndroidX WorkManager `2.10.5`.
3. If your app already includes BouncyCastle `*-jdk15on` artifacts, the build can fail with duplicate classes. Move your app to the `*-jdk18on` artifacts, or exclude the `*-jdk15on` ones.

## Cloud connection events {#events}

`ConnectionStatus.CloudConnected` and `ConnectionStatus.CloudDisconnected` now describe both channels together.

1. `CloudConnected` is reported while Pusher **or** MQTT is up. `CloudDisconnected` is reported only when both are down.
2. Stopping a connected cloud now sends `CloudDisconnected`. This happens when the SDK is configured again, when the cloud restarts after a configuration update, and when the card reader disconnects. Before, no event was sent.

If your app shows the cloud status, expect these events and keep waiting for `CloudConnected` before you report the terminal as ready for Cloud API requests.

## Removed and changed public API {#removed-api}

These classes were internal to the SDK but public by mistake. They are removed or changed. Your code is only affected if it referenced one of them:

- AWS IoT classes: `AwsVersionHandler`, `ShadowClientTokenMessage`, `JsonParseException`, `ShadowOutOfSync`, `RemoteCertificateServiceFactory`.
- End-of-transaction storage: `CloudDatabase`, `CloudEotRepo`, `CloudEotEntity`, `CloudApiUtils`, `StartRecoveryListener` and the previous `CloudEndOfTransactionStorage`.
- The constants `CloudConfig.CLIENT_EVENT_EOT_ACK` and `CloudConfig.CLIENT_EVENT_TRANSACTION_RESULT_SUCCESS`.
- `CertificateData` gained `sessionExpiryInterval`, which changes its constructor and `copy` signatures.
- `CloudFinancialRequest.isSameRequest` now compares the request's identity as received (transaction reference, else original transaction ID, else the REST token). Two requests that differ only in `originalTransactionId` are no longer the same request.

## Cloud API partners {#cloud-api}

The terminal delivers the transaction result to the request's [`callbackUrl`](/reference/callback-url) only over **HTTPS**. A `callbackUrl` with `http://` no longer receives results, unless its host resolves to a private-network address. This applies to the first delivery and to every retry.

For a terminal connected over MQTT, the Cloud API answers [`pingDevice`](/reference/cloud-api-operations) from the terminal's cloud connection, without a round trip to the terminal. With `returnDeviceInfo`, the `deviceInfo` in the response can be the status the terminal last reported rather than a live reading.

:::note Terminals taken off the cloud
A terminal taken off the cloud (unassigned, cloud mode disabled, or a merchant without an API key) stops trying to connect over MQTT. After you assign it again, it reconnects the next time the app or the SDK starts, or the terminal receives a configuration update or moves to another merchant.

When a terminal's cloud mode is disabled, the Handpoint cloud also closes its MQTT connection within a few minutes. From then on, Cloud API requests to it fail with error `1002` until its cloud mode is on again and it reconnects. Requests to an unassigned terminal get `403 Invalid device`.
:::
