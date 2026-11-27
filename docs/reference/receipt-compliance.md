---
title: Receipt Compliance
sidebar_position: 11
description: How to give the cardholder a receipt that meets every card brand's and market's rules with one template — what to print always, when it applies and never, market rules, email receipts, delivery, and recovered transactions.
---

# Receipt Compliance

Card schemes (Visa, Mastercard, Discover, Amex) require that a receipt be available to the cardholder **on demand for every transaction where a card is read** — including declined and failed transactions. Delivery method is your choice — email, SMS, printed receipt, or an in-app receipt screen. The requirement is availability, not a specific delivery channel.

:::info Declines and failures are included
A cardholder must be able to request a receipt even for a declined transaction. They need written proof that no charge was made — and a reference for any dispute. You do not need to print automatically for every decline, but the merchant must be able to provide one on request.

The only exception is a transaction that **never completed a card read** (e.g. the cardholder tapped away before the terminal finished reading the chip). If no EMV data was captured, there is nothing to put on the receipt.
:::

---

## Two ways to give a receipt

| | Handpoint's receipt | Your own receipt |
|---|---|---|
| What it is | `customerReceipt` and `merchantReceipt` in the result: a hosted URL, or raw HTML | A receipt your app builds from the result fields |
| Layout | Handpoint's template for the merchant's acquirer | Yours, following this page |
| When you need your own | — | You print on your own printer or POS, send receipts from your own system, or the result has no receipt (MOTO remote sale, recovered transaction) |

Most integrations show Handpoint's receipt for card-present sales and build their own only where none is returned. Whichever you use, the rules below are what the card brands check.

---

## One template for every card brand and market

The card brands' rules overlap enough that **one template covers all of them**: print the blocks below and your receipt meets the strictest rule of Visa, Mastercard, American Express, Discover, JCB, UnionPay and Interac, in every market Handpoint serves. Only a few items change by market; they are listed after the template. You don't need card-brand logic in your app.

Field names are `TransactionResult` fields; the Cloud API result uses the same names.

### Always print

| Block | Print | From the result | Why |
|---|---|---|---|
| Merchant | Trading (DBA) name, street address, city, state or province, postal code and country. Phone recommended | `merchantName`, `merchantAddress`, or your merchant record | Every brand |
| Date and time | The merchant's local date and time | `eFTTimestamp` | Every brand; Interac and Amex need the time |
| Transaction type | SALE, REFUND, VOID, PRE-AUTH, COMPLETION | `type` | Visa, Mastercard, Amex, Interac, UnionPay |
| Outcome | APPROVED, DECLINED or PARTIALLY APPROVED. **On a decline, also the reason** | `finStatus`, `statusMessage` | Interac; Mastercard (decline reason) |
| Card brand | The scheme that processed the payment: VISA, MASTERCARD, AMEX, DISCOVER, INTERAC | `cardSchemeName` | Visa, Amex, Discover, JCB, UnionPay |
| Card number | The last 4 digits only: `************1234` | `maskedCardNumber` | Every brand and US law |
| Entry mode | CHIP, CONTACTLESS, SWIPE, MANUAL | `cardEntryType` | Recommended; Interac |
| Total | Currency symbol **and** code: `$13.35 USD`, `€13.35 EUR` | `totalAmount`, `currency` | Amex and Visa (symbol); Discover (code) |
| Approval code | The authorization code | `authorisationCode` | Every brand |
| Reference number | The retrieval reference number (RRN) | `rrn` | Interac, UnionPay; recommended |
| Response code | The issuer's response code | `issuerResponseCode` | UnionPay |
| Terminal and merchant ID | On the **cardholder copy**, the last 4 digits only. The merchant copy may show them in full | `tid`, `mid` | Interac and Borgun (terminal ID); Visa (last 4 on the cardholder copy) |
| Transaction ID | Handpoint's ID for the transaction | `transactionID` | Worldpay; Handpoint Support needs it to find the transaction |
| Record number | A sequential number within the batch, or your invoice number | `transactionCounter`, `batchNumber`, or your own | Amex, Interac |
| Purchase description | Item lines with prices, or one description line | Your order | Mastercard (itemized), Visa, Amex |
| Copy legend | MERCHANT COPY, or CARDHOLDER COPY with "Retain this copy for statement verification" | — | Amex |

:::caution Use `totalAmount`, not `requestedAmount`
On partial approvals, `requestedAmount` is what the customer owed and `totalAmount` is what the card actually covered. Always use `totalAmount` as the amount on the receipt — that is the amount that will settle.
:::

### Print when it applies

| When | Print | From the result | Why |
|---|---|---|---|
| The card was read by chip or contactless | The AID and the application name, e.g. `A0000000031010` · VISA CREDIT | `aid`, `applicationLabel` | Mastercard, Amex, Discover, Interac, UnionPay; Visa in Europe |
| The cardholder entered a PIN | PIN VERIFIED, and **no** signature line | `verificationMethod` | Amex; Mastercard (no signature line) |
| Verified on the cardholder's phone or watch, or no verification | **No** signature line. You may print VERIFIED BY DEVICE or NO SIGNATURE REQUIRED | `verificationMethod` | Mastercard |
| The card asked for a signature | A signature line with the cardholder's name below it, and above it: "I agree to pay the above total amount according to the card issuer agreement" | `verificationMethod`, `cardHolderName` | Amex, Discover, Fiserv. To skip signature capture, set `signatureBypass = true`; in the US the SDK does this by default when you pass no options |
| A tip was added | A tip line, then the total | `tipAmount` | Mastercard |
| Tax was charged | A tax line. In Canada, also the GST/HST rate, or that tax is included | `taxInformation` | Mastercard; Canadian tax law |
| A fee was applied (surcharge, admin fee), where the market allows it | One separate, labelled fee line, in the same font and size as the rest. One fee per transaction. Never call it a card-brand charge | `fee`, when `fee.applied` is `true` | Visa, Mastercard, Interac, US and Canadian rules. See [Fee mitigation](#fee-mitigation--one-rule-per-program) |
| Partial approval | The approved amount as the total, and the balance still due | `totalAmount`, `dueAmount` | Use `totalAmount` (see above) |
| The cardholder picked a debit account | CHECKING or SAVINGS | `accountType` | Interac; US law (electronic fund transfers) |
| Refund or void | The original transaction's ID | `originalEFTTransactionID` | Links the receipt to the sale in a dispute |
| Money remittance (Mastercard MCC 4829 / 6540) | The recipient's name and country | `moneyRemittanceOptions` | Printed on Handpoint receipts; print it on yours too |
| The merchant has a return, refund or cancellation policy | The policy, or "No refund" where that applies | Merchant setting | Visa, Amex |
| An online (e-commerce) receipt | Customer service contact, merchant country, website, conditions of sale | Merchant setting | Visa |

### Never print

- **More than the last 4 digits of the card number.** In the Netherlands, Mastercard allows at most 4 of the last 7 digits, so the last 4 are fine everywhere.
- **The expiry date, the security code (CVV2, CVC2, CID) or the PIN**, including filler characters.
- **The full merchant, terminal or card acceptor ID on the cardholder copy.** Visa requires this for terminals deployed since October 2022, and for all terminals from 16 October 2027. Print the last 4 digits. Exception: Interac requires the terminal ID.
- **OFFLINE or SAF** on an Interac receipt, or any sign of whether the payment was processed online or offline (EVO).
- **Personal ID numbers** the cardholder showed.

### What changes by market

| Market | Add or change |
|---|---|
| **United States** | US law allows at most the last 5 digits and no expiry date on printed receipts; the last-4 rule above is stricter. Surcharges are allowed in most states, with caps and disclosure (see [Fee Mitigation](/reference/fee-mitigation)) |
| **Canada** | **Interac debit:** the terminal ID and location, account type, RRN, AID, and APPROVED or DECLINED. **Surcharge:** Visa and Mastercard credit only, printed in dollars on the receipt. **Quebec:** the receipt must be in French (bilingual is fine if the French is at least as prominent), and surcharges are banned. Show the GST/HST rate and amount, or that tax is included |
| **EU and EEA** (incl. Iceland) | **No surcharge on consumer cards** (EU Payment Services Directive). On co-badged cards, print the scheme the cardholder chose. Mastercard allows at most one other currency, at the bottom, for information only. **France:** don't print the cardholder copy automatically; offer it |
| **United Kingdom** | **No surcharge on consumer cards.** Otherwise as the EU |
| **Switzerland** | Visa and Mastercard Europe rules apply |
| **South Africa** | **No surcharge on card payments** |

Handpoint doesn't offer dynamic currency conversion (DCC), so DCC receipt rules don't apply to Handpoint transactions.

### Email and SMS receipts

These are Visa's rules, the most detailed of the card brands.

- On a card-present sale, offer a paper receipt unless the cardholder agrees to an electronic one.
- Put the merchant's name, as it appears on the cardholder's statement, and the word "receipt" in the email subject or the first line of the text message.
- Send the receipt in a static format (PDF or plain HTML) that can't be changed.
- A link must open the receipt directly and keep working for at least 120 days.
- Don't use the email address or phone number for anything else without the cardholder's consent.

### Optional EMV data

No card brand requires these, but some processors' certifications check them (TSYS: AID, TVR, IAD, TSI and ARC, in that order) and they help Handpoint Support investigate a transaction.

| Field | Source in result | Notes |
|---|---|---|
| TVR | `tvr` | Hex string, always exactly **10 chars** (5 bytes, EMV-defined fixed length). Present on CHIP and CHIPCONTACTLESS — empty on swipe/MOTO. |
| TSI | `tsi` | Hex string, always exactly **4 chars** (2 bytes, EMV-defined fixed length). Present on **CHIP insert only** — empty on CHIPCONTACTLESS even though the chip is read. Empty on swipe/MOTO. |
| IAD | `iad` | Hex string, scheme-dependent fixed length: **14 chars for Visa**, **36 chars for Mastercard**. Present on CHIP and CHIPCONTACTLESS — empty on swipe/MOTO. |
| ARC | `arc` | Hex string, always exactly **4 chars** (2 bytes, EMV-defined fixed length). `"0000"` = online approval; `"1000"` = terminal/gateway decline (capability restriction or routing error). Empty on MOTO. |
| `transactionReference` | `transactionReference` | Your own reference — useful for troubleshooting; link it to your internal order |
| Serial number | Your terminal config | Links the receipt to the device in a dispute |

The AID is a hex string of **14 chars** for Visa and Mastercard and up to 32 chars for other brands. It is present on CHIP (insert) **and** CHIPCONTACTLESS, and empty on swipe and MOTO. The RRN is a numeric string of up to 13 chars, present on card-present sales and empty on refunds, reversals and MOTO.

### Sources

[Visa Core Rules and Visa Product and Service Rules](https://usa.visa.com/dam/VCOM/download/about-visa/visa-rules-public.pdf) (§5.9) · Mastercard Transaction Processing Rules (§3.13) · [American Express International Merchant Regulations](https://www.americanexpress.com/content/dam/amex/us/merchant/international-regulations/International-Regs-April-2025-vEN.pdf) (§2.6) · TSYS / Global Payments 2025 Receipt Requirements · EU Payment Services Directive 2015/2366 (Art. 62) · UK Consumer Rights (Payment Surcharges) Regulations 2012 · [US Fair and Accurate Credit Transactions Act, 15 U.S.C. 1681c(g)](https://www.law.cornell.edu/uscode/text/15/1681c)

---

## Fee mitigation — one rule per program

A transaction that carried a fee needs one more line, and the rule differs by program. Read
`fee.mitigationProgram` and `fee.applied` on the result, then apply the matching row. See
[Fee Mitigation](/reference/fee-mitigation) for the full contract.

| Program | The receipt shows | Condition |
|---|---|---|
| Surcharge | A separate line, clearly labelled, in the same font and size. Only where the market allows surcharges (not on consumer cards in the EU, UK, South Africa or Quebec). Never inside the total, never mixed with the tax | `fee.applied` is `true` |
| Admin fee | A separate line, with its own label | `fee.applied` is `true` |
| Dual pricing | **No fee line.** The card price is the posted price | Always |
| Cash discount | Nothing. It is not a card transaction | Never reaches the gateway |

The amount on the line is `fee.amount` from the result, in major units. A fee the gateway dropped
(`fee.applied` is `false`) gets no line at all, because the customer never paid it.

:::warning Dual pricing prints no fee line, on purpose
This looks like an omission. It is not. An itemised fee would present a price as a fee, and would undermine the model that makes dual pricing lawful. Do not add a fee line to a dual pricing receipt.
:::

---

## Receipt language

The two receipts render in different languages:

| Receipt | Language source |
|---|---|
| `customerReceipt` | Card's language preference (`cardLanguagePreference` field, e.g. `"es_ES"`) |
| `merchantReceipt` | Terminal's configured merchant language |

A Spanish-language card tapped on an English-configured terminal produces a Spanish customer receipt and an English merchant receipt. This is the expected behaviour — the customer receipt renders in the cardholder's language.

In Quebec, receipts must be in French. A bilingual receipt is fine if the French is at least as prominent.

---

## Receipt delivery

Handpoint provides a hosted receipt URL in `merchantReceipt` and `customerReceipt` fields for card-present transactions. Display or link to the customer URL; the merchant URL is for your own records.

**URL format:**
```
https://receipts.handpoint.com/receipts/{transactionID}/customer.html
https://receipts.handpoint.com/receipts/{transactionID}/merchant.html
```

The path uses `transactionID` (the gateway-assigned GUID from the result), not `transactionReference`.

Fetch the URL and present it in a webview, email it as a link, or send it via SMS. The hosted receipt is pre-formatted with the merchant's acquirer template — you can use it as-is.

### Handle both URL and raw HTML

The `merchantReceipt` and `customerReceipt` fields in the transaction result contain either:
- A **hosted URL** (`https://receipts.handpoint.com/...`) — fetch and display or include in email/SMS
- **Raw HTML string** — rendered directly when the terminal could not upload to the receipt server

Your code must handle both. Never assume it's always a URL.

```javascript
function displayReceipt(receiptField) {
  if (receiptField && receiptField.startsWith('http')) {
    // Hosted URL — fetch and render in webview, or email the link
    openWebview(receiptField);
  } else if (receiptField) {
    // Raw HTML — render directly
    renderHtml(receiptField);
  } else {
    // No receipt available — build from result fields (see below)
    buildReceiptFromResult();
  }
}
```

### When raw HTML is delivered (not a URL)

| Scenario | Why |
|---|---|
| MOTO on-terminal (`moToSale`) | Terminal has no receipt upload path for keyed-entry MOTO |
| Network failure during transaction | Terminal could not reach the Handpoint receipt server at transaction time |

---

## Known gap — recovered transactions

:::warning No receipt URL for recovered transactions
When a transaction is recovered via `GET https://transactions.handpoint.com/transactions/{transactionReference}/status` (after a network failure or app crash), the response **does not include `merchantReceipt` or `customerReceipt`** fields.

You must build the receipt yourself using the other fields in the `/status` response.
:::

### Building a receipt from `/status`

Use [the template above](#one-template-for-every-card-brand-and-market) with the values from the `/status` response. All the required fields (`transactionID`, `totalAmount`, `authorisationCode`, `maskedCardNumber`, `rrn`, `terminalDateTime`, `cardSchemeName`, etc.) are present — only the pre-built HTML receipt is absent.

Apply your standard receipt template and populate it from the response fields. For EMV fields (AID, TVR, IAD, ARC): include each one only if its value is non-empty in the response.

---

## Acquirer-specific notes

| Acquirer | Notes |
|---|---|
| EPI | Hosted receipt URL returned for card-present. Raw HTML for MOTO on-terminal. |
| EmerchantPay / Paystrax | Hosted receipt URL returned. Check whether `merchantReceipt` / `customerReceipt` are present — may vary by transaction type. |
| PAYSAFE | Receipt field behaviour follows the same pattern — URL when upload succeeds, raw HTML as fallback. |

---

## Testing receipt delivery

| Scenario | Expected |
|---|---|
| Standard card-present sale — approved | `merchantReceipt` and `customerReceipt` are hosted URLs — display or send to cardholder |
| Standard card-present sale — **declined** | `merchantReceipt` and `customerReceipt` are hosted URLs — receipt still available and must be offered to cardholder on request |
| MOTO on-terminal sale | Receipts are raw HTML strings (not URLs) |
| MOTO remote sale (`POST /moto/sale`) | No `merchantReceipt` / `customerReceipt` in response — build from result fields |
| Transaction recovered via `/status` | No receipt fields — ISV-built receipt required |
| Email delivery | Cardholder receives receipt link within 30 seconds |
| Printed receipt (PAX with printer) | All required EMV fields printed; no truncation |

---

## Receipt retention

Keep receipts for at least **13 months** for Visa and Mastercard, matching Handpoint Gateway's transaction processing data retention period, and **2 years** for American Express.

Historical analytics data (Transaction Feed API) has no specified retention limit — transaction records are available indefinitely for reporting and dispute resolution.

---

## Related pages

- [Validate your Integration](/reference/validate-integration) — pre-certification receipt compliance checklist
- [MOTO — Card Not Present](/reference/moto-guide) — receipt format differences for MOTO paths
- [Transaction Recovery — Cloud API](/reference/transaction-recovery-cloud-api) — recovery flow when no receipt URL is available
- [Transaction Result Object](/reference/transaction-result-object) — full field schema
- [Fee Mitigation](/reference/fee-mitigation) — the fee line each program requires
