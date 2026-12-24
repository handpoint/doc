---
title: "Level 2 Purchasing Data"
sidebar_label: "Level 2 Purchasing Data"
description: "Send a tax amount, tax-exempt flag and purchase order number with Cloud API and Android SDK transactions to qualify commercial and corporate cards for a lower interchange rate."
---

# Level 2 Purchasing Data

Level 2 (Level II) purchasing data adds a tax amount, a tax-exempt flag and a purchase order number to a card transaction. On commercial and corporate cards this data can qualify the transaction for a lower interchange rate.

:::info Availability
Available via the **Cloud API** and the **Android SDK 7.1015.0** or later (experimental, see [Android SDK](#android-sdk)). Level 2 data must be enabled on the merchant's agreement with the acquirer — contact your Handpoint relationship manager to confirm it is enabled.
:::

:::warning Android SDK 7.1015.0 or later on the terminal
Level II data needs Android SDK 7.1015.0 or later on the terminal. Terminals on 7.1014.x reject requests that carry it.

This applies to `taxInformation` and `purchaseOrderNumber` on `POST /transactions`, which the terminal processes. `POST /moto/sale`, `POST /preauthorization/capture` and `POST /transactions/{guid}/tip-adjustment` do not go through the terminal.
:::

## Supported endpoints

| Endpoint | Where | Amount format |
|---|---|---|
| [`POST /transactions`](/reference/cloud-api-operations#sale) | `operation` = `sale`, `moToSale`, `saleAndTokenizeCard`, `preAuthorizationCapture` or `tipAdjustment` | String, minor units (`"100"` is 1.00) |
| [`POST /moto/sale`](/reference/cloud-api-operations#moto-remote-sale--back-office-no-terminal) | Always | String, decimal major units (`"1.00"`) |
| [`POST /preauthorization/capture`](/reference/pre-authorization-guide) | Always | String, decimal major units (`"1.00"`) |
| [`POST /transactions/{guid}/tip-adjustment`](/reference/tipping-guide) | Always | String, decimal major units (`"1.00"`) |

`taxAmount` always uses the same format as the amount of the request it belongs to.

## Request fields

```json
{
  "taxInformation": {
    "taxAmount": "100",
    "taxExempt": false
  },
  "purchaseOrderNumber": "PO4711"
}
```

| Field | Rules |
|---|---|
| `taxInformation.taxAmount` | Portion of the amount that is tax. For the Cloud API (`POST /transactions`), `amount` must already include the tax — `taxAmount` is reported as Level 2 data only, not added again. For the Android SDK 7.1015.0+ (`sale` and `motoSale`), `taxInformation.taxAmount` **is added** to the amount by the SDK — send the base amount only (see [Android SDK](#android-sdk)). Required: `0` when `taxExempt` is `true`, greater than `0` otherwise, and never above the operation amount. |
| `taxInformation.taxExempt` | Boolean, default `false`. `true` means the transaction is tax exempt, and requires `taxAmount` to be `0`. |
| `purchaseOrderNumber` | Must be sent together with `taxInformation`: one without the other is rejected. Alphanumeric only (`A-Z a-z 0-9`), 25 characters or fewer. `null` is treated as not sent. |

:::warning The deprecated `taxAmount` is added to the amount
The top-level `taxAmount` of `POST /transactions` is deprecated: use `taxInformation.taxAmount` instead. It is kept for compatibility and will be removed in a future release.

It does **not** work like Cloud API `taxInformation.taxAmount`: the payment terminal **adds** it to `amount`. `amount: "100"` with `taxAmount: "10"` charges 1.10. If you still send it, send the amount before tax, and never send it together with `taxInformation`. An integration that sends a tax-inclusive amount plus `taxAmount` charges the tax twice.
:::

:::info Android SDK 7.1015.0+ — `taxInformation.taxAmount` is added to the amount
On Android SDK 7.1015.0 and later, `taxInformation.taxAmount` **is added** to the sale amount by the SDK (like the deprecated top-level `taxAmount`). Send the **base amount before tax**; the SDK adds the tax to the amount it sends to the gateway and, on card-present sales, to the amount presented to the card. A tax-exempt `taxInformation` adds nothing. In 7.1014.1 only the deprecated `taxAmount` was added.

This differs from the Cloud API, where `amount` must already include the tax. If you send both Cloud API and Android SDK requests, use different amount-assembly logic for each.
:::


### Tip adjustment

Tip adjustments accept `taxInformation` with relaxed rules, both on `POST /transactions/{guid}/tip-adjustment` and on `operation: "tipAdjustment"` of `POST /transactions`:

- `taxAmount` is optional, so `{ "taxExempt": true }` on its own is valid. When sent with `taxExempt: true`, it must be `0`.
- `taxAmount` can be `0` when not exempt: that is how the tax of a tip adjustment is corrected to zero.
- `taxAmount` is not compared with the tip amount.
- `purchaseOrderNumber` is not supported.

## Response fields

Level 2 data comes back in one of two shapes, depending on where the response comes from.

**Transaction result** ([callback or `GET /transaction-result`](/reference/transaction-result-object)): the payment terminal returns the `taxInformation` and `purchaseOrderNumber` the gateway recorded, with `taxAmount` in minor units and `taxExempt`:

```json
{
  "taxInformation": {
    "taxAmount": "100",
    "taxExempt": false
  },
  "purchaseOrderNumber": "PO4711"
}
```

**Gateway responses** ([`GET /transactions/{transactionReference}/status`](/reference/cloud-api-operations#recovery--check-transaction-status), `POST /moto/sale` and `POST /preauthorization/capture`): when the gateway returns Level 2 data, it carries the tax as the gateway recorded it, in decimal major units, with `taxAmountIdentifier` instead of `taxExempt`:

```json
{
  "taxInformation": {
    "taxAmount": "1.00",
    "taxAmountIdentifier": "1"
  },
  "purchaseOrderNumber": "PO4711"
}
```

| `taxAmountIdentifier` | Meaning |
|---|---|
| `"1"` | Local sales tax applies (`taxExempt: false`) |
| `"2"` | Tax exempt (`taxExempt: true`) |

**Tip adjustment response** (`POST /transactions/{guid}/tip-adjustment`): only `taxInformation`, with `taxAmount` as a Number in major units and `taxAmountIdentifier`, when the gateway returns them. It never includes `purchaseOrderNumber`:

```json
{
  "statusMessage": "tip adjusted",
  "taxInformation": {
    "taxAmount": 0.50,
    "taxAmountIdentifier": "1"
  }
}
```

In every case, the fields are left out when they are not available.

## Validation errors

Every rule below returns `400 Bad Request`. A field with the wrong type, for example a non-boolean `taxExempt`, is rejected earlier with `422 Unprocessable Entity` by schema validation.

```json
{
  "error": {
    "statusCode": 400,
    "name": "BadRequestError",
    "message": "Missing purchaseOrderNumber, mandatory when taxInformation is present"
  }
}
```

| Message | Cause |
|---|---|
| `taxInformation is not supported for operation [<operation>]` | `taxInformation` sent on a `POST /transactions` operation that does not support it, for example `refund` |
| `purchaseOrderNumber is not supported for operation [<operation>]` | `purchaseOrderNumber` sent on a `POST /transactions` operation that does not support it, including `tipAdjustment` |
| `Invalid purchaseOrderNumber, must be 25 characters or fewer` | `purchaseOrderNumber` longer than 25 characters |
| `Invalid purchaseOrderNumber, must contain only alphanumeric characters` | `purchaseOrderNumber` empty or with characters other than `A-Z a-z 0-9` |
| `Missing purchaseOrderNumber, mandatory when taxInformation is present` | `taxInformation` sent without `purchaseOrderNumber` (not on tip adjustments) |
| `Missing taxInformation, mandatory when purchaseOrderNumber is present` | `purchaseOrderNumber` sent without `taxInformation` |
| `Missing taxInformation.taxAmount, mandatory when taxInformation.taxExempt is false` | `taxInformation` sent without `taxAmount` and `taxExempt` not `true` (not on tip adjustments) |
| `Invalid taxInformation.taxAmount, must be in the minor unit of currency (1000 is 10.00 EUR)` | `POST /transactions`: `taxAmount` is not 1 to 12 digits |
| `Invalid taxInformation.taxAmount, must be in the major unit of currency (20.50 is 20.50 EUR)` | `POST /moto/sale`, `POST /preauthorization/capture`: `taxAmount` is not a decimal number such as `"20.50"`, has leading zeros other than a single `0` before the decimal point, or is longer than 12 digits (13 characters with a decimal point) |
| `Invalid taxInformation.taxAmount, must be "0" when taxInformation.taxExempt is true` | `taxExempt` is `true` and `taxAmount` is not `0` or is missing (on tip adjustments, only when `taxAmount` is sent) |
| `Invalid taxInformation.taxAmount, must be greater than "0" when taxInformation.taxExempt is false` | `taxAmount` is `0` and `taxExempt` is `false` or missing (not on tip adjustments) |
| `Invalid taxInformation.taxAmount, must not exceed amount` | `POST /transactions`, `POST /moto/sale`: `taxAmount` is greater than `amount` |
| `Invalid taxInformation.taxAmount, must not exceed capturedAmount` | `POST /preauthorization/capture`: `taxAmount` is greater than `capturedAmount` |

`POST /transactions/{guid}/tip-adjustment` has two more messages of its own:

| Message | Cause |
|---|---|
| `taxInformation.<field> is not supported on tip adjustment` | Any `taxInformation` field other than `taxAmount` and `taxExempt` |
| `Invalid taxInformation.taxAmount [<value>], must be 0 or more, with a maximum of 12 digits (not counting the decimal point) and no exponent` | Negative, too long or exponent `taxAmount` |

## Examples

**Sale (`POST /transactions`)**

```json
{
  "operation": "sale",
  "amount": "10000",
  "currency": "EUR",
  "terminal_type": "PAXA920",
  "serial_number": "1547854757",
  "taxInformation": { "taxAmount": "500", "taxExempt": false },
  "purchaseOrderNumber": "PO4711"
}
```

**Tax-exempt MOTO sale (`POST /moto/sale`)**

```json
{
  "amount": "20.00",
  "currency": "EUR",
  "cardToken": "665630867",
  "taxInformation": { "taxAmount": "0", "taxExempt": true },
  "purchaseOrderNumber": "PO12345"
}
```

**Pre-authorization capture (`POST /preauthorization/capture`)**

```json
{
  "originalGuid": "0c9d9df0-48ec-11eb-81a1-470a19c80d3a",
  "capturedAmount": "120.00",
  "taxInformation": { "taxAmount": "10.00", "taxExempt": false },
  "purchaseOrderNumber": "PO4711"
}
```

**Tip adjustment (`POST /transactions/{guid}/tip-adjustment`)**

```json
{
  "amount": "5.25",
  "taxInformation": { "taxAmount": "0.50" }
}
```

## Android SDK

:::warning Experimental
On the Android SDK, `taxInformation` and `purchaseOrderNumber` are `@HapiExperimental` (SDK 7.1015.0+): opt in with `@OptIn(HapiExperimental::class)`. They may change in a future release.
:::

### Options per operation

Level II fields are only on the options of the operations that support them. In 7.1014.1 they were on the `Options` base class; code compiled against that version fails with `NoSuchMethodError` and must be rebuilt.

| Operation | Options class | Fields |
|---|---|---|
| `sale` (also with `SaleAndTokenizeOptions` to sell and tokenize) | `SaleOptions`, `SaleAndTokenizeOptions` | `taxInformation`, `purchaseOrderNumber` |
| `motoSale` (Remote Sale) | `MoToSaleOptions` | `taxInformation`, `purchaseOrderNumber` |
| `preAuthorizationCapture` | `PreAuthorizationCaptureOptions` | `taxInformation`, `purchaseOrderNumber` |
| `tipAdjustment` | `TipAdjustmentOptions` | `taxInformation` only |

The `motoSale(…, MoToOptions)`, `preAuthorizationCapture(…, Options)` and `tipAdjustment(…, Options)` overloads are deprecated: they cannot carry Level II data. `TaxInformation(taxAmount, taxExempt)` takes `taxAmount` as a `BigInteger` in **minor units**, like the operation amount.

### Amount rules

- **Sale (including sale and tokenize) and Remote Sale**: pass the base amount. The SDK charges base + tip + fee + tax, where the tax is `taxInformation.taxAmount` (zero when `taxExempt` is `true`). When both `taxInformation` and the deprecated `Options.taxAmount` are set, only `taxInformation` counts. A fee's `taxOnFee` is part of the tax and is not added twice.
- **Pre-authorization** (`preAuthorization`, Remote Pre-Authorization `motoPreauthorization`): carries no tax and no Level II data. Send them on the capture.
- **Pre-authorization capture**: the amount is sent as given, so it must already include the tax (and any fee). `taxInformation` and `purchaseOrderNumber` are sent as Level II data.
- **Tip adjustment**: `taxInformation` is sent with the tip adjustment and is not added to the tip amount.
- **Refunds** (`refund`, Remote Refund `motoRefund`, `automaticRefund`) have no Level II data. A refund whose options set the deprecated `taxAmount`, a `fee` or a `surchargeAmount`, even zero, does not start. Send the refund total as the amount.

### Validation

The SDK checks Level II data before the operation starts. A refused operation does not start: it returns `OperationStartResult.operationStarted = false` (`false` for `tipAdjustment`), and a FAILED `endOfTransaction` carries the message below.

| Message | Cause |
|---|---|
| `purchaseOrderNumber is required when taxInformation is set` | `taxInformation` without a `purchaseOrderNumber` (empty or blank counts as missing) on `sale`, `motoSale` or `preAuthorizationCapture` |
| `purchaseOrderNumber must only contain alphanumeric characters` | `purchaseOrderNumber` with characters other than `A-Z a-z 0-9` |
| `purchaseOrderNumber must be 25 characters or fewer` | `purchaseOrderNumber` longer than 25 characters |
| `Fee taxOnFee must not exceed the transaction's tax amount` | `fee.taxOnFee` greater than `taxInformation.taxAmount` |
| `Refunds do not accept surcharge or tax amounts: send the refund total as the amount` | A refund with a tax, a fee or a surcharge |
| `Tax amount must not be negative` | `taxInformation.taxAmount` below zero on a Cloud API request or a `tipAdjustment` |
| `Tax amount must be zero when taxExempt is true` | `taxExempt = true` with a non-zero `taxAmount` on a Cloud API request or a `tipAdjustment` |
| `Level II data (taxInformation/purchaseOrderNumber) is not supported for this operation` | A Cloud API request with Level II data on an operation that does not support it |

Messages are shown here in English; the SDK translates them to the current language.

### Result

`TransactionResult.taxInformation` and `TransactionResult.purchaseOrderNumber` return the Level II data the gateway recorded, on card-present and Remote results and on pre-authorization capture (`taxInformation` also on tip adjustment). `taxInformation.taxAmount` is in minor units. Both are `null` when the gateway response has none. The deprecated `TransactionResult.taxAmount` is a `BigDecimal` in **major units**. See [Transaction result object](/reference/transaction-result-object).

### Example

```kotlin
@OptIn(HapiExperimental::class)
fun level2Sale(api: Hapi) {
    val options = SaleOptions().apply {
        taxInformation = TaxInformation(taxAmount = BigInteger("500"), taxExempt = false)
        purchaseOrderNumber = "PO4711"
    }
    api.sale(BigInteger("10000"), Currency.USD, options)   // charges 105.00
}

@OptIn(HapiExperimental::class)
fun level2Capture(api: Hapi, preAuthId: String) {
    val options = PreAuthorizationCaptureOptions().apply {
        taxInformation = TaxInformation(taxAmount = BigInteger("1000"), taxExempt = false)
        purchaseOrderNumber = "PO4711"
    }
    api.preAuthorizationCapture(BigInteger("12000"), Currency.USD, preAuthId, options)   // 120.00, tax included
}

@OptIn(HapiExperimental::class)
fun taxExemptTipAdjustment(api: Hapi, originalId: String) {
    val options = TipAdjustmentOptions().apply {
        taxInformation = TaxInformation(taxAmount = BigInteger.ZERO, taxExempt = true)
    }
    api.tipAdjustment(BigInteger("525"), Currency.USD, originalId, options)
}
```
