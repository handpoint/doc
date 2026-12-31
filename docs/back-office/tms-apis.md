---
title: TMS APIs
sidebar_position: 3
description: Terminal Management System APIs for merchant and terminal configuration — authentication, merchant onboarding and terminal assignment.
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

To get credentials and tokens, see [Move to application credentials](/back-office/tms-application-credentials).

---

## Endpoints

The [TMS API reference](https://tmsdoc.handpoint.com) gives the endpoints, their request bodies and their response codes. It includes these tasks:

- Create, get, change and delete a merchant.
- Assign a terminal, publish its configuration and unassign it.
- Manage the Cloud API keys of partners and merchants.
