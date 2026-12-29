---
title: Move to application credentials
sidebar_position: 4
description: Move your TMS API integration from username and password to OAuth 2.0 client credentials.
---

# TMS API: move to application credentials

This guide is for partners whose systems or scripts call the TMS API with a username and password.

## What changes

Today your system signs in with `POST /ops/login` and a username and password. Handpoint will retire this method for integration accounts on **11 January 2027**.

Use application credentials instead. This is the OAuth 2.0 client credentials grant.

| Topic | Username and password | Application credentials |
|---|---|---|
| Request for a token | `POST /ops/login` | `POST /ops/oauth/token` |
| What your system stores | Username and password | Client ID and client secret |
| Request body | JSON | Form (`application/x-www-form-urlencoded`) |
| Token in the response | `tokenDetails` object | `access_token` |
| New token | `POST /ops/login/refresh` | Request a new token in the same way |
| Secret change without downtime | No | Yes |

Your other TMS API calls do not change. You send the token in the header `Authorization: Bearer <token>`. The token gives the same access as your integration account.

This change applies only to systems and scripts. People continue to sign in to TMS Portal and Console with their own accounts.

## Environments

| Environment | Base URL |
|---|---|
| Staging | `https://portal.handpoint.io` |
| Production | `https://portal.handpoint.com` |

## Before you start

1. Make a list of the systems and scripts that call `POST /ops/login`.
2. Find the username that each one uses.
3. Make sure that no person uses the same account. An integration account cannot sign in to TMS Portal or Console. If a person uses the account, ask Handpoint Support for a separate account for that person.

## Step 1: Ask for your credentials

Send a request to support@handpoint.com. Include:

- The name of your organization.
- The username of each integration account.
- A name for each integration, for example "ERP sync".
- The environment: staging or production.

Handpoint creates a client ID and a client secret for each integration. The client ID starts with `hpc_`. These values are not the username and the password of the account.

:::caution
The client secret gives access to your data. Keep it in a secret manager. Do not put it in source code, in logs, in a ticket or in an email.
:::

## Step 2: Request a token

Send the client ID and the client secret in an HTTP Basic `Authorization` header. Send `grant_type=client_credentials` as a form field.

```bash
curl -X POST https://portal.handpoint.io/ops/oauth/token \
  -u "$CLIENT_ID:$CLIENT_SECRET" \
  -d grant_type=client_credentials
```

Response:

```json
{
  "access_token": "<token>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "access:tms"
}
```

The API refuses a request that:

- Has `client_id` or `client_secret` in the body instead of the Basic header.
- Has a JSON body.
- Has a query string in the URL.

## Step 3: Call the API

```bash
curl https://portal.handpoint.io/partner/partner/<your partner ID> \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

## Step 4: Manage the token

- Use the same token for many requests. Do not request a new token for each API call.
- Read `expires_in` from the response. Do not write a fixed time in your code.
- Request a new token shortly before the old token expires. There is no refresh token.
- If an API call returns `401`, request a new token and try the call again one time.

## Step 5: Test, then move to production

1. Make the changes in your integration.
2. Test them in staging with your staging credentials.
3. Ask for your production credentials.
4. Deploy your integration to production.
5. Make sure that your systems no longer call `POST /ops/login` or `POST /ops/login/refresh`.
6. Tell Handpoint Support that you completed the move.

## Errors from `POST /ops/oauth/token`

The body of an error has the form `{"error": "<code>"}`.

| HTTP status | `error` | Cause | What to do |
|---|---|---|---|
| 400 | `invalid_request` | The Basic header is missing or wrong, the body is not a form, or the URL has a query string. | Correct the request. |
| 400 | `unsupported_grant_type` | The grant type is not `client_credentials`. | Send `grant_type=client_credentials`. |
| 401 | `invalid_client` | The client ID or secret is wrong, the credential is revoked, an old secret expired, or the account is not an integration account. | Check the values. If they are correct, contact Handpoint Support. |
| 429 | `too_many_requests` | Too many wrong secrets for this client ID. The default limit is 10 in 15 minutes. | Stop the requests with the wrong secret. Wait for the time in the `Retry-After` header. |
| 502 | `server_error` | TMS could not process the request. | Try again later. Increase the wait after each failure. |

## Change or revoke a secret

Ask Handpoint Support to change or revoke a secret. The Console page for partners to do this is not available yet.

**To change a secret without downtime:**

1. Ask Handpoint Support for a new secret.
2. Put the new secret in your system within 24 hours. The old secret continues to work during this time.

**If a secret leaks**, ask Handpoint Support to revoke the credential and to create a new one. Do not ask for a change of secret, because the old secret would continue to work. A revocation stops new tokens immediately. A token that already exists can continue to work until it expires.

## The retirement of the username and password

Before the retirement date, the responses of `POST /ops/login` and `POST /ops/login/refresh` for integration accounts can include these headers:

| Header | Meaning |
|---|---|
| `Deprecation` | The date from which this method is deprecated. |
| `Sunset` | The date after which this method stops. |
| `Link` | The address of this guide. |

After the retirement date, those two requests return HTTP `403` with the reason `passwordLoginRetired` for integration accounts.

## Help

Contact support@handpoint.com.
