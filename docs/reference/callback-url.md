---
title: Callback URL delivery
sidebar_position: 11
description: Receive transaction results through a callback URL instead of polling. Add callbackUrl and token to any Cloud API card-present request.
---

# Callback URL delivery {#callback-url--webhook-delivery}

By default the Cloud API delivers transaction results through polling: your server calls `GET /transaction-result/{transactionResultId}` until a result appears. A **callback URL** is the alternative: you supply a URL, and the terminal sends the result to your server with an HTTP `POST` when the transaction completes.

For one transaction, use one delivery method. If a result does not arrive, both methods use the **same recovery flow**: query the status with your `transactionReference`.

## How it works

Add two fields to any `POST /transactions` request:

| Field | Type | Description |
|---|---|---|
| `callbackUrl` | string | Your server's HTTPS endpoint. The terminal sends the transaction result to this URL when the transaction completes. |
| `token` | string | A secret that you generate. The terminal sends it back in the `AUTH-TOKEN` header of the callback request. Use a unique value for each request. |

```json
{
  "operation": "sale",
  "amount": "1000",
  "currency": "USD",
  "terminal_type": "PAXA920",
  "serial_number": "082104578",
  "callbackUrl": "https://your-server.com/handpoint/result",
  "token": "a1b2c3d4-unique-per-request",
  "transactionReference": "your-unique-ref"
}
```

The response is `202 Accepted`. When the request has a `callbackUrl`, the response has **no `transactionResultId`**:

```json
{
  "statusMessage": "Operation Accepted",
  "transactionReference": "your-unique-ref"
}
```

Without a `transactionResultId`, you cannot poll `GET /transaction-result` for this transaction. Always send a `transactionReference` and store it before you send the request: it is the only key for [recovery](#recovery-flow--same-as-polling).

### The terminal sends the callback {#the-terminal-sends-the-callback}

The `POST` comes from the payment terminal, on the merchant's network, not from the Handpoint Cloud. Your `callbackUrl` must meet these conditions:

- The merchant's network can reach it. If that network limits outbound traffic, allow the terminal to connect to your callback host.
- It uses a public hostname. The Cloud API refuses a request whose `callbackUrl` contains `localhost` or `127.0.0.1`. The response is `403 Forbidden` with an HTML body, and the terminal gets no command.
- Its TLS certificate is from a certificate authority (CA) that the terminal trusts. See the warning below.

:::warning TLS certificate compatibility — Android 5.1–12
PAX terminals run Android 5.1 through 12. The terminal opens the HTTPS connection to your `callbackUrl` and must verify your TLS certificate against its built-in CA trust store. Older Android versions trust fewer CAs.

Your endpoint's certificate **must come from a widely recognized CA**. DigiCert, GlobalSign and Comodo/Sectigo are confirmed to work. A self-signed certificate, or a certificate from a new or uncommon issuer, causes a silent TLS handshake failure: the terminal cannot deliver the result, and you receive no error. You can then get the outcome only from the [recovery flow](#recovery-flow--same-as-polling).
:::

## Callback delivery

The terminal sends an HTTP `POST` to your `callbackUrl`:

```http
POST https://your-server.com/handpoint/result
AUTH-TOKEN: a1b2c3d4-unique-per-request
AUTH_TOKEN: a1b2c3d4-unique-per-request
Content-Type: application/json; charset=utf-8

{ ... transaction result payload ... }
```

**The `AUTH-TOKEN` header value is exactly the `token` that you sent in the original request.** The terminal also sends the same value in `AUTH_TOKEN`. Validate the value on your server to make sure that the delivery is genuine and matches the transaction you expect.

Read `AUTH-TOKEN`, and compare header names without case: some frameworks and proxies change header names to lowercase (`auth-token`). Do not depend on `AUTH_TOKEN`: some proxies, for example nginx with its default settings, drop header names that contain an underscore.

**The payload is the same as the polling result**: the same `TransactionResult` JSON object that `GET /transaction-result/{transactionResultId}` returns. See [transaction result object](/reference/transaction-result-object) for the full field reference.

## Token requirements

- Generate a unique value for each transaction. A UUID v4 is ideal.
- Store it with the `transactionReference` before you send the request.
- Validate the `AUTH-TOKEN` header on receipt to confirm that the delivery belongs to your transaction.
- Do **not** reuse tokens across transactions. The token is the only way to match a callback delivery to the request that started it.

## Recovery flow — same as polling {#recovery-flow--same-as-polling}

A callback URL does not replace the recovery flow. If your server is temporarily unavailable, restarts, or misses the delivery for any other reason, use the standard recovery path:

```bash
curl https://transactions.handpoint.com/transactions/{transactionReference}/status/all \
  -H "ApiKeyCloud: YOUR_MERCHANT_API_KEY"
```

This returns the full status chain for the `transactionReference` that you sent in the original request, for both delivery methods. With a callback URL, this is the only way to get a result that your endpoint missed, because there is no `transactionResultId` to poll. See [transaction recovery](/reference/transaction-recovery) for the complete recovery guide and the equivalent for each SDK (`getTransactionStatus()` on Android PAX).

:::info Retry schedule
If your endpoint returns a non-2xx status, the terminal sends the result again: every 5 seconds for the first 100 seconds, then with exponential backoff (4s → 8s → 16s → … capped at 15 minutes), for up to 2 days. Any `2xx` stops the retries. Make your handler idempotent, because the same result can arrive more than once. See [callback retry schedule](/reference/cloud-api-integration-guide#callback-retry-schedule) for the full table and the timeout of each attempt.
:::

## When to use callback vs polling

| | Callback URL | Polling |
|---|---|---|
| **Best for** | Server-side integrations with a stable HTTPS endpoint | Mobile apps, frontends, simpler server setups |
| **Requires** | A public HTTPS endpoint that the terminal can reach from the merchant's network, with a certificate from a widely recognized CA | Nothing extra. Call the polling endpoint |
| **`transactionResultId` in the `202`** | No | Yes |
| **Recovery** | Same `{transactionReference}/status` flow | Same `{transactionReference}/status` flow |
| **Result payload** | Same as polling | — |

:::info Callback and polling do not combine
When you send a `callbackUrl`, there is no `transactionResultId` to poll. If the callback does not arrive, use the [recovery flow](#recovery-flow--same-as-polling) with your `transactionReference`. Do not call `GET /transaction-result`.
:::
