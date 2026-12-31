---
title: TMS APIs
sidebar_position: 3
description: Terminal Management System APIs for merchant and terminal configuration — authentication, merchant onboarding, terminal assignment and status.
---

# TMS APIs

:::info Available with any integration path
TMS APIs are available regardless of which card-present integration path you chose. Merchant configuration, terminal management, and feature flags are managed server-side and apply to all integration paths. Your integration needs [application credentials](/back-office/tms-application-credentials).
:::

The Terminal Management System (TMS) APIs let you manage merchants, terminals, and feature configuration programmatically. Access is gated — contact your Handpoint integration engineer to enable partner API access and to get the correct acquirer IDs and acquirer-specific payload fields for your environment.

## Base URL

```
https://portal.handpoint.com
```

## Authentication

Request an access token with your application credentials from `POST /ops/oauth/token`. Then send the token in the `Authorization` header of each request:

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

To get credentials and tokens, see [Move to application credentials](/back-office/tms-application-credentials). For the endpoints, see the [TMS API reference](https://tmsdoc.handpoint.com).

---

## Merchant management

### Create a merchant

The required fields depend on your acquirer — the example below shows the minimum. Your Handpoint integration engineer will provide the acquirer ID (`"epi"`, `"paysafe"`, `"emerchantpay"`, `"paystrax"`, or similar) and any acquirer-specific credential fields.

```http
POST /merchants
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json

{
  "name": "Example Merchant",
  "acquirer": "epi",
  "mcc": "5812",
  "address": {
    "country": "US",
    "zip": "10001"
  }
}
```

#### Zip / postal code validation

When `zip` is provided, it is validated against the expected format for the merchant's `country` code using [Google libaddressinput](https://github.com/googlei18n/libaddressinput) patterns (178 countries covered). Validation applies to both creation and edit.

An invalid zip returns `400 Bad Request`:

```json
{
  "statusCode": 400,
  "message": "Invalid zip code '9999' for country 'US'. Expected format: #####  or #####-####",
  "field": "zip",
  "country": "US"
}
```

Countries without a defined format rule are not validated. A missing or null `zip` is accepted.

### List merchants

```http
GET /merchants
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Get a merchant

```http
GET /merchants/{merchant_id}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

---

## Terminal management

### List terminals

```http
GET /terminals
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Get terminal status

```http
GET /terminals/{serial_number}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

### Assign terminal to merchant

:::warning `customFieldsByProtocol` is required
Omitting `customFieldsByProtocol` returns a `500` error. The fields inside it are protocol-specific — your Handpoint integration engineer will supply the correct values for your acquirer and terminal model.
:::

```http
POST /merchants/{merchant_id}/terminals
Authorization: Bearer YOUR_ACCESS_TOKEN
Content-Type: application/json

{
  "serial_number": "082104578",
  "customFieldsByProtocol": {
    "PAX": {
      "acquirer": "epi"
    }
  }
}
```

Returns `201 Created` on success.

### Unassign terminal from merchant

```http
DELETE /merchants/{merchant_id}/terminals/{serial_number}
Authorization: Bearer YOUR_ACCESS_TOKEN
```

:::caution Unassign removes the terminal record
Removing a terminal from a merchant deletes its TMS record. The terminal must be re-enrolled and re-keyed before it can process transactions under a different merchant.
:::
