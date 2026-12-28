---
# emerchantpay — acquirer skill

**Region:** Europe  
**Card networks:** Visa, Mastercard, AMEX, UnionPay  
**Settlement:** Automatic — no batch close required or supported

## Supported capabilities

| Capability | Cloud API | Android PAX | Android HiLite | iOS HiLite | Cordova | Back office |
|---|---|---|---|---|---|---|
| Sale | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Refund | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Reversal | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Partial reversal | ❌ | ❌ | ❌ | ❌ | ❌ | — |
| Tip adjustment (post-sale) | ❌ | ❌ | ❌ | ❌ | ❌ | — |
| Tip in sale request (`tipConfiguration.tipAmount`) | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Pre-authorization | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Remote sale (on-terminal) | ✅ | ✅ | ❌ | ❌ | ❌ | — |
| Remote sale (back-office token) | — | — | — | — | — | ❌ |
| Tokenization | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Money remittance | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Batch close | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

## Settlement — automatic, no batch close

emerchantpay settles automatically. **Do not call `POST /batch/close` or `hapi.endOfDay()`** — these are EPI-only operations and will error on emerchantpay merchants.

## Tip — include in sale request body

emerchantpay accepts the tip amount at sale time. Add `tipConfiguration.tipAmount` to the sale request:

```json
POST /transactions
{
  "operation": "sale",
  "amount": "1000",
  "currency": "EUR",
  "terminal_type": "PAXA920",
  "serial_number": "082104578",
  "tipConfiguration": {
    "tipAmount": "150"
  }
}
```
`tipConfiguration.tipAmount` is in minor units (`"150"` = €1.50). A top-level `tipAmount` is rejected with 422. `amount` is the pre-tip sale amount as a minor-unit string.

Android SDK: set `tipConfiguration = TipConfiguration(BigInteger("150"))` in `SaleOptions` before calling `hapi.sale()`.

Post-sale tip adjustment (`POST /transactions/{id}/tip-adjustment`) is **not** supported on emerchantpay. Never call it for emerchantpay merchants.

## AMEX routing

AMEX is supported but requires a **separate AMEX MID** — the merchant must have onboarded AMEX separately with emerchantpay. Without a separate AMEX MID, AMEX cards are declined. The ISV cannot control this — it is a merchant account configuration.

## Remote sale (card-not-present)

Remote sale requires merchant onboarding with emerchantpay **and** enablement in Handpoint Portal (TMS).

**On-terminal entry** (PAX shows card entry screen — Cloud API or Android PAX only):
```json
POST /transactions
{ "operation": "moToSale", "amount": "1000", "currency": "EUR", "terminal_type": "PAXA920", "serial_number": "082104578", "transactionReference": "<uuid-v4>" }
```
Android SDK: `hapi.motoSale(BigInteger("1000"), Currency.EUR, options)`  
Not available on HiLite paths.

**Back office (card token — no terminal):**
```json
POST https://cloud.handpoint.com/moto/sale
{ "amount": "10.00", "currency": "EUR", "cardToken": "STORED_TOKEN", "transactionReference": "<uuid-v4>", "customerReference": "ORDER-10042" }
```
`amount` is a major-unit decimal string — `"10.00"` = €10.00.  
Token source: `cardToken` field in `TransactionResult` from a prior tokenization sale.

Remote refund (back-office):
```json
POST https://cloud.handpoint.com/moto/refund
{ "amount": "10.00", "currency": "EUR", "originalGuid": "transactionID-from-original-remote-sale" }
```

Load optional skill `optional/back-office.md` for full remote sale and remote refund flows.

## Pre-authorization

Pre-authorization supported on Cloud API, Android PAX, and Cordova. **Not supported on HiLite paths.**

Pre-authorization via back office (remote pre-authorization) requires separate merchant remote sale onboarding.

1. Create: `POST /transactions` with `action: "PREAUTH"`
2. Capture: `POST /preauthorization/capture` with `{"originalGuid": "...", "capturedAmount": "10.00"}` (`capturedAmount` is a major-unit decimal string)
3. Increase/decrease: `POST /preauthorization/increase` with `{"originalGuid": "...", "increaseAmount": "20.00"}`
4. Reversal: `POST /reversal` with `{"originalGuid": "..."}`

## Money remittance

Supported on all card-present paths. Used for merchant payout / remittance operations.  
Android SDK: `hapi.moneyRemittance(BigInteger("1000"), Currency.EUR, options)`  
Cloud API: `POST /transactions` with `action: "MONEYREMITTANCE"`

## Tokenization

`cardToken` is returned in `TransactionResult` when tokenization is enabled. Use it for subsequent back-office charges via `POST /moto/sale`.

## Known constraints

- No partial reversal — emerchantpay does not support reducing the authorized amount before settlement
- No post-sale tip adjustment — tip must be included in the original sale
- HiLite paths do not support pre-authorization or remote sale

## See also

- Load path skill for your integration: `paths/cloud-api.md` or `paths/android-pax.md` etc.
- Remote sale and back office: `optional/back-office.md`
- emerchantpay full docs: https://developer.handpoint.com/acquirers/emerchantpay
- Error codes: https://developer.handpoint.com/reference/error-codes
