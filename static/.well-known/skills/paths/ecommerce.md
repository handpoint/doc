# eCommerce (SmartBoard) — path skill

**Europe only** — EEA, UK, and Monaco. Not available to US or non-European merchants.

SmartBoard is Handpoint's card-not-present (CNP) gateway for online payments. It is entirely separate from the card-present SDK stack. No `sharedSecret` or `cloudApiKey` — eCommerce uses its own `merchantID` and `merchantSecret`.

Also load your acquirer skill if the merchant also uses a card-present acquirer (emerchantpay, Paystrax, etc.) — SmartBoard does not replace it.

Full API reference: https://developer-ecomm.handpoint.com

---

## Credentials

| Field | Description |
|---|---|
| `merchantID` | Merchant account ID — provided during onboarding by the partner |
| `merchantSecret` | Signing secret for SHA-512 request signatures (plain SHA-512, not HMAC) |

These are not the same as `sharedSecret` or `cloudApiKey`. eCommerce credentials are scoped to the SmartBoard gateway only.

---

## Integration paths

| Method | PCI scope | 3DS | Recurring/MIT | Google/Apple Pay |
|---|---|---|---|---|
| **Hosted Payment Page (HPP)** | Lowest — card data never touches your server | Automatic | CIT card-on-file only | Yes — built in, no wallet code |
| **Hosted Payment Fields (HPF)** | Low — iFrame fields post directly to gateway | Manual redirect | Full MIT | Yes — your own buttons, token via Direct API |
| **Direct** | Higher — card data passes through your server | Manual redirect | Full MIT | Yes — your own buttons |
| **Batch** | Varies | N/A | Supported | No |
| **Pay By Link / Pay Button** | Out of scope | Automatic | No | No |
| **Shopping Carts** | Out of scope | Automatic | No | No |
| **Mobile SDKs** | Out of scope | Automatic | Card-on-file | Yes |

**Default recommendation:** HPP. Handles 3DS, SCA, Apple Pay and Google Pay automatically. Use Direct or HPF when you need recurring MIT or REFUND/CANCEL actions. See [Apple Pay and Google Pay](#apple-pay-and-google-pay).

---

## API endpoint

```
POST https://commerce-api.handpoint.com/hosted/    ← HPP
POST https://commerce-api.handpoint.com/direct/    ← Direct / HPF
```

All requests use `Content-Type: application/x-www-form-urlencoded`.

---

## Core request fields

| Field | Required | Description |
|---|---|---|
| `merchantID` | Yes | Your merchant account ID |
| `action` | Yes | `SALE`, `VERIFY`, `PREAUTH`, `REFUND`, `CANCEL`, `QUERY` |
| `type` | Yes | `1`=ECOM, `2`=MOTO, `9`=Continuous Authority (MIT) |
| `amount` | Yes | Integer minor units — `1099` = £10.99 |
| `currencyCode` | Yes | ISO 4217 numeric — `826`=GBP, `978`=EUR |
| `countryCode` | Yes | ISO 3166-1 numeric — `826`=UK |
| `redirectURL` | HPP | URL browser is sent to after payment |
| `callbackURL` | No | Server-to-server result POST — more reliable than redirectURL |
| `transactionUnique` | Recommended | Your idempotency key — prevents replay attacks |
| `orderRef` | No | Free-text order reference |
| `signature` | Yes* | SHA-512 HMAC — see Signature section |
| `xref` | No | Cross-reference for repeat charges, refunds, cancellations |

*Required on most merchant accounts; strongly recommended on all.

---

## Supported actions by path

| Action | HPP | Direct / HPF |
|---|---|---|
| `SALE` | ✅ | ✅ |
| `VERIFY` | ✅ | ✅ |
| `PREAUTH` | ✅ | ✅ |
| `REFUND` | ❌ | ✅ |
| `CANCEL` | ❌ | ✅ |
| `QUERY` | ❌ | ✅ |

---

## 3DS / SCA

3DS v2 (EMV 3DS) is **mandatory** for all `type=1` (ECOM) transactions in EEA/UK under PSD2. `type=2` (MOTO) and `type=9` (MIT) are exempt.

**HPP:** handled automatically — no extra code.

**Direct / HPF redirect flow:**
1. Submit with `remoteAddress` and `threeDSRedirectURL`
2. If `responseCode = 65802` → redirect cardholder to `threeDSURL`
3. ACS redirects back to `threeDSRedirectURL` with POST data
4. Merge ACS POST with stored original response and resubmit

SCA exemptions: pass `scaExemption` = `lowvalue` / `trusted` / `risk` / `corporate` / `delegated`. Issuer can refuse and soft-decline with `responseCode = 65` — gateway retries with 3DS automatically if configured.

---

## Recurring payments

| Type | `type` | `rtAgreementType` | SCA |
|---|---|---|---|
| CIT sign-up | `1` | `recurring` or `instalment` | Required |
| CIT card-on-file | `1` | `cardonfile` | Required |
| MIT recurring | `9` | `recurring` or `instalment` | Exempt |
| MIT unscheduled | `2` | `unscheduled` | Exempt |

Store the `xref` from the initial CIT — required for all subsequent MITs. `xref` values expire after 13 months.

HPP does not support fully unattended MIT recurring. Use Direct or HPF.

---

## Signature calculation

Sign every request. Verify every callback. Never trust an unsigned response.

**PHP:**
```php
function sign(array $fields, string $secret): string {
    ksort($fields);  // ASCII byte order — matches gateway sort
    $str = http_build_query($fields, '', '&');
    $str = preg_replace('/%0D%0A|%0A%0D|%0D/i', '%0A', $str);
    return hash('SHA512', $str . $secret);
}

function verifyResponse(array $response, string $secret): void {
    $received = $response['signature'] ?? '';
    unset($response['signature']);
    // Handle partial signatures (gateway signs only certain fields on HPP responses)
    if (strpos($received, '|') !== false) {
        [$received, $fields] = explode('|', $received, 2);
        $response = array_intersect_key($response, array_flip(explode(',', $fields)));
    }
    $expected = sign($response, $secret);
    if (!hash_equals($expected, $received)) {
        throw new RuntimeException('Invalid gateway signature');
    }
}
```

**Node.js:**
```javascript
const crypto = require('crypto');

// Same output as PHP urlencode(). Do NOT use URLSearchParams to build the string you
// sign: it leaves "*" unencoded and the gateway then rejects the signature.
function phpUrlEncode(value) {
    return encodeURIComponent(String(value))
        .replace(/[!'()*~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
        .replace(/%20/g, '+');
}

function sign(fields, secret) {
    // Sort by key in byte (ASCII) order — same as PHP ksort
    let str = Object.keys(fields).sort()
        .map(k => `${phpUrlEncode(k)}=${phpUrlEncode(fields[k])}`).join('&');
    str = str.replace(/%0D%0A|%0A%0D|%0D/gi, '%0A');
    return crypto.createHash('sha512').update(str + secret).digest('hex');
}

function verifyResponse(response, secret) {
    const { signature: received, ...rest } = response;
    if (!received) throw new Error('Missing signature');
    let fields = rest;
    // Handle partial signatures
    if (received.includes('|')) {
        const [sig, fieldList] = received.split('|');
        fields = Object.fromEntries(fieldList.split(',').map(k => [k, rest[k]]));
        return crypto.timingSafeEqual(
            Buffer.from(sign(fields, secret)), Buffer.from(sig)
        );
    }
    const expected = sign(fields, secret);
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))) {
        throw new Error('Invalid gateway signature');
    }
}
```

**Python:**
```python
import hashlib
from urllib.parse import quote_plus

def php_urlencode(value):
    # quote_plus matches PHP urlencode except that it leaves "~" alone.
    # Plain urllib.parse.urlencode() therefore fails for values containing "~".
    return quote_plus(str(value), safe="").replace("~", "%7E")

def sign(fields, secret):
    s = "&".join(f"{php_urlencode(k)}={php_urlencode(v)}" for k, v in sorted(fields.items()))
    s = s.replace("%0D%0A", "%0A").replace("%0A%0D", "%0A").replace("%0D", "%0A")
    return hashlib.sha512((s + secret).encode("utf-8")).hexdigest()
```

**C#:**
```csharp
using System.Security.Cryptography;
using System.Text;

// Same output as PHP urlencode(): keep A-Z a-z 0-9 - _ . ; space -> +; else %XX (uppercase, UTF-8)
static string PhpUrlEncode(string value)
{
    var sb = new StringBuilder();
    foreach (var b in Encoding.UTF8.GetBytes(value))
    {
        var c = (char)b;
        if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.')
            sb.Append(c);
        else if (c == ' ')
            sb.Append('+');
        else
            sb.Append('%').Append(b.ToString("X2"));
    }
    return sb.ToString();
}

static string Sign(IDictionary<string, string> fields, string secret)
{
    var str = string.Join("&", fields.OrderBy(f => f.Key, StringComparer.Ordinal)
                                     .Select(f => $"{PhpUrlEncode(f.Key)}={PhpUrlEncode(f.Value)}"));
    str = str.Replace("%0D%0A", "%0A").Replace("%0A%0D", "%0A").Replace("%0D", "%0A");
    return Convert.ToHexString(SHA512.HashData(Encoding.UTF8.GetBytes(str + secret))).ToLowerInvariant();
}
```

### ⚠️ Common bug: encoder that differs from PHP `urlencode`

The gateway rebuilds the signed string with PHP's `urlencode`. Any encoder that differs on even one character produces a signature that fails only for some values:

| Encoder | Differs on | Effect |
|---|---|---|
| Node `URLSearchParams` | `*` (left unencoded) | Rejected when any value contains `*` |
| Python `urllib.parse.urlencode` | `~` (left unencoded) | Rejected when any value contains `~` |
| .NET `HttpUtility.UrlEncode` | lowercase hex (`%3a`), `!*()` unencoded | Rejected whenever any value needs encoding — including every request with a URL field (`redirectURL`, `validationURL`) |

Use the encoders above. On HPP a bad signature shows the generic "Sorry, we encountered an error…" page; on the Apple Pay validation call it returns `{"success": false, "message": "Failed to validate merchant"}`.

### ⚠️ Common bug: unescaped reserved characters in field values

If an integration builds its query string by hand (string concatenation) instead of using a proper query-string/form-encoding function, it will usually encode spaces (`+` or `%20`) but forget to percent-encode other reserved characters — `&`, `=`, `#` — when they appear *inside a field value* (not just inside URLs). A company name like `Sutton Stone & Ceramics Ltd.` becomes `customerName=Sutton+Stone+&+Ceramics+Ltd.` with a literal, unescaped `&`.

Since `&` is the field separator, this silently splits the value into two fields mid-string. The signature computed over this malformed string is internally consistent (hashing the same broken string twice gives the same result), but it can never match what the gateway computes, because the gateway parses `&` as a field separator too and reconstructs the fields differently. On HPP this surfaces as the generic "Sorry, we encountered an error…" page with zero diagnostic detail, since there's no page to render yet at the point signature validation fails.

**Diagnosis:** ask for the exact raw string they hash (before hashing) and the resulting signature. If hashing their exact raw string reproduces their signature, their hashing step is fine — the bug is upstream, in whatever builds that raw string. Check every field value (not just fields that look like URLs) for a literal `&`, `=`, or `#`.

**Fix:** percent-encode every field value with a PHP-compatible encoding function (`http_build_query()` in PHP, or the `phpUrlEncode` / `php_urlencode` / `PhpUrlEncode` helpers above) rather than hand-rolling string concatenation. This bug tends to surface intermittently — most values won't happen to contain `&`/`=`/`#`, so most transactions sign correctly and only specific customer names/addresses/order data trip it.

---

## PHP — HPP quick-start

Complete server-side flow: build the form → render it → handle the callback.

```php
<?php
// config.php — keep outside web root
define('MERCHANT_ID',     getenv('HP_MERCHANT_ID'));
define('MERCHANT_SECRET', getenv('HP_MERCHANT_SECRET'));
define('HOSTED_URL',      'https://commerce-api.handpoint.com/hosted/');

function sign(array $fields): string {
    ksort($fields);
    $str = http_build_query($fields, '', '&');
    $str = preg_replace('/%0D%0A|%0A%0D|%0D/i', '%0A', $str);
    return hash('SHA512', $str . MERCHANT_SECRET);
}

// checkout.php — renders the HPP form
$request = [
    'merchantID'   => MERCHANT_ID,
    'action'       => 'SALE',
    'type'         => 1,           // 1 = ECOM
    'currencyCode' => 978,         // EUR
    'countryCode'  => 276,         // DE
    'amount'       => 1099,        // €10.99 in cents
    'orderRef'     => 'order-' . bin2hex(random_bytes(8)),
    'redirectURL'  => 'https://yoursite.com/payment/return',
    'callbackURL'  => 'https://yoursite.com/payment/callback',
];
$request['signature'] = sign($request);

echo '<form method="post" action="' . HOSTED_URL . '" data-hostedforms-modal>';
foreach ($request as $k => $v) {
    printf('<input type="hidden" name="%s" value="%s">', htmlspecialchars($k), htmlspecialchars($v));
}
echo '<button type="submit">Pay Now</button></form>';
echo '<script src="https://commerce-api.handpoint.com/sdk/web/v1/js/hostedforms.min.js"></script>';
```

```php
// callback.php — server-to-server POST from gateway (callbackURL)
// Always respond 200; gateway retries on non-2xx
$response = $_POST;
$received = $response['signature'] ?? '';
unset($response['signature']);

// Handle partial signature (gateway signs only known-good fields on HPP callbacks)
if (strpos($received, '|') !== false) {
    [$received, $fieldList] = explode('|', $received, 2);
    $response = array_intersect_key($response, array_flip(explode(',', $fieldList)));
}
ksort($response);
$str = http_build_query($response, '', '&');
$str = preg_replace('/%0D%0A|%0A%0D|%0D/i', '%0A', $str);
if (!hash_equals(hash('SHA512', $str . MERCHANT_SECRET), $received)) {
    http_response_code(400);
    exit;
}

$code = (int)($_POST['responseCode'] ?? -1);
if ($code === 0) {
    $xref          = $_POST['xref'];          // store for future refunds
    $transactionID = $_POST['transactionID']; // store for reconciliation
    // update your order in the database
}
// Always return 200 — the gateway does not retry on success
http_response_code(200);
```

---

## Node.js — HPP quick-start

```javascript
// gateway.js — shared utilities
const crypto = require('crypto');
const https  = require('https');

const MERCHANT_ID     = process.env.HP_MERCHANT_ID;
const MERCHANT_SECRET = process.env.HP_MERCHANT_SECRET;
const HOSTED_URL      = 'https://commerce-api.handpoint.com/hosted/';
const DIRECT_URL      = 'https://commerce-api.handpoint.com/direct/';

// Same output as PHP urlencode() — see "Signature calculation"
function phpUrlEncode(value) {
    return encodeURIComponent(String(value))
        .replace(/[!'()*~]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
        .replace(/%20/g, '+');
}

function sign(fields) {
    let str = Object.keys(fields).sort()
        .map(k => `${phpUrlEncode(k)}=${phpUrlEncode(fields[k])}`).join('&');
    str = str.replace(/%0D%0A|%0A%0D|%0D/gi, '%0A');
    return crypto.createHash('sha512').update(str + MERCHANT_SECRET).digest('hex');
}

function verifyResponse(params) {
    let { signature: received, ...rest } = params;
    if (!received) throw new Error('Missing signature');
    let fields = rest;
    if (received.includes('|')) {
        const [sig, fieldList] = received.split('|');
        fields = Object.fromEntries(fieldList.split(',').map(k => [k, rest[k]]));
        received = sig;
    }
    const expected = sign(fields);
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))) {
        throw new Error('Invalid signature');
    }
    return rest;
}

// Express route — GET /checkout
function checkoutHandler(req, res) {
    const request = {
        merchantID:   MERCHANT_ID,
        action:       'SALE',
        type:         1,
        currencyCode: 978,
        countryCode:  276,
        amount:       1099,
        orderRef:     'order-' + crypto.randomBytes(8).toString('hex'),
        redirectURL:  'https://yoursite.com/payment/return',
        callbackURL:  'https://yoursite.com/payment/callback',
    };
    request.signature = sign(request);

    const inputs = Object.entries(request)
        .map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/"/g, '&quot;')}">`)
        .join('\n    ');

    res.send(`<!doctype html><html><body>
  <form method="post" action="${HOSTED_URL}" data-hostedforms-modal>
    ${inputs}
    <button type="submit">Pay Now</button>
  </form>
  <script src="https://commerce-api.handpoint.com/sdk/web/v1/js/hostedforms.min.js"></script>
</body></html>`);
}

// Express route — POST /payment/callback (server-to-server from gateway)
function callbackHandler(req, res) {
    try {
        const response = verifyResponse(req.body);
        if (parseInt(response.responseCode, 10) === 0) {
            // Payment authorised
            const { transactionID, xref, orderRef } = response;
            // store xref — required for refunds and recurring MITs
        }
    } catch {
        return res.sendStatus(400);
    }
    res.sendStatus(200); // gateway retries on non-2xx
}
```

---

## Node.js — Direct request (`SALE` + 3DS)

Use Direct when you need `REFUND`, CANCEL, QUERY, or full recurring MIT control. Card data passes through your server — ensure PCI DSS compliance or use HPF instead.

```javascript
async function directRequest(fields) {
    const request = { merchantID: MERCHANT_ID, ...fields };
    request.signature = sign(request);
    const body = new URLSearchParams(request).toString();

    return new Promise((resolve, reject) => {
        const req = https.request(DIRECT_URL, {
            method:  'POST',
            headers: {
                'Content-Type':   'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(body),
            },
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                const r = Object.fromEntries(new URLSearchParams(data));
                r.responseCode = parseInt(r.responseCode, 10);
                resolve(r);
            });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

// Step 1 — browser submits card form → server sends to gateway
app.post('/checkout/direct', express.urlencoded({ extended: false }), async (req, res) => {
    const response = await directRequest({
        action:            'SALE',
        type:              1,
        currencyCode:      978,
        countryCode:       276,
        amount:            1099,
        cardNumber:        req.body.cardNumber,
        cardExpiryMonth:   req.body.expiryMonth,
        cardExpiryYear:    req.body.expiryYear,
        cardCVV:           req.body.cvv,
        customerName:      req.body.name,
        customerEmail:     req.body.email,
        orderRef:          'order-' + crypto.randomBytes(6).toString('hex'),
        remoteAddress:     req.ip,
        threeDSRedirectURL:'https://yoursite.com/checkout/3ds?sid=' + req.sessionID,
    });

    req.session.pending = response;

    if (response.responseCode === 65802) {
        // 3DS challenge — redirect to ACS
        return res.redirect(response.threeDSURL);
    }
    if (response.responseCode === 0) {
        return res.redirect('/success?txn=' + response.transactionID);
    }
    res.redirect('/declined?msg=' + encodeURIComponent(response.responseMessage));
});

// Step 2 — browser returns from ACS; resubmit with 3DS response
app.post('/checkout/3ds', express.urlencoded({ extended: false }), async (req, res) => {
    const pending = req.session.pending;
    if (!pending) return res.redirect('/checkout');

    const response = await directRequest({
        ...pending,
        threeDSResponse: JSON.stringify(req.body),
    });

    delete req.session.pending;

    if (response.responseCode === 0) {
        return res.redirect('/success?txn=' + response.transactionID);
    }
    res.redirect('/declined');
});
```

---

## PHP — Direct request (`SALE` + 3DS)

```php
<?php
require 'gateway.php';   // Gateway class from the eCommerce PHP sample code
use \P3\SDK\Gateway;

Gateway::$merchantSecret = MERCHANT_SECRET;
Gateway::$directUrl      = DIRECT_URL;

// Session is required to persist state between 3DS redirect steps
if (isset($_GET['sid'])) session_id($_GET['sid']);
session_start();

$pageUrl = (isset($_SERVER['HTTPS']) ? 'https://' : 'http://')
    . $_SERVER['SERVER_NAME']
    . preg_replace('/(sid=[^&]+&?)|(acs=1&?)/', '', $_SERVER['REQUEST_URI']);
$pageUrl .= (strpos($pageUrl, '?') === false ? '?' : '&') . 'sid=' . session_id();

// ACS posts back into an iframe; bubble the result to the parent window
if (!empty($_GET['acs'])) {
    echo silentPost($pageUrl, ['threeDSResponse' => $_POST], '_parent');
    exit;
}

// Collect browser device info (required for 3DS v2)
if (!isset($_POST['browserInfo'])) {
    echo Gateway::collectBrowserInfo();
    exit;
}

if (!isset($_POST['threeDSResponse'])) {
    // Step 1 — initial request
    $req = [
        'action'            => 'SALE',
        'type'              => 1,
        'currencyCode'      => 978,
        'countryCode'       => 276,
        'amount'            => 1099,
        'cardNumber'        => '5573471234567898',
        'cardExpiryMonth'   => 12,  // 12 = simulate 3DS challenge
        'cardExpiryYear'    => 26,
        'cardCVV'           => '159',
        'customerName'      => 'Test Customer',
        'customerEmail'     => 'test@example.com',
        'orderRef'          => 'order-' . bin2hex(random_bytes(4)),
        'remoteAddress'     => $_SERVER['REMOTE_ADDR'],
        'threeDSRedirectURL'=> $pageUrl . '&acs=1',
    ];

    $response = Gateway::directRequest($req);
    $_SESSION['pending'] = $response;

    if ((int)$response['responseCode'] === 65802) {
        // 3DS required — redirect into iframe
        echo silentPost($response['threeDSURL'], $response['threeDSRequest'] ?? []);
        exit;
    }
} else {
    // Step 2 — resubmit with ACS response
    $response = Gateway::directRequest(
        array_merge($_SESSION['pending'], ['threeDSResponse' => $_POST['threeDSResponse']])
    );
}

if ((int)$response['responseCode'] === 0) {
    echo 'Payment authorised. Transaction ID: ' . $response['transactionID'];
} else {
    echo 'Payment declined: ' . $response['responseMessage'];
}
```

---

## Apple Pay and Google Pay

**Ask first: does the merchant use HPP (incl. the modal)?** If yes, write no wallet code — the HPP shows both buttons, does Apple Pay merchant validation, decrypts tokens and runs 3DS. The result arrives at `redirectURL` / `callbackURL` like a card payment with `paymentMethod=applepay|googlepay`. Do not add your own wallet buttons on top of HPP.

Prerequisites (all paths):
- Wallets are enabled per merchant account by Handpoint support — including test accounts.
- Google Pay: the merchant's Google Merchant ID is configured by Handpoint support; the integrator cannot set it. On HPP it is required on every merchant account offering Google Pay, test accounts included — without it Google returns `OR_BIBED_06` even in TEST (the HPP sends `merchantId: null`).
- Apple Pay on a test account: the device must be signed in with an Apple sandbox tester; with a normal Apple ID the sheet opens and closes (merchant validation fails, test accounts are only registered in Apple's sandbox).
- Apple Pay: runs on Handpoint's platform credentials. No Apple Developer account, Apple merchant ID, CSR or certificate is needed from the merchant. Ignore any legacy docs that describe a CSR/certificate exchange.

### HPP notes
- Modal (`/hosted/modal/` + `hostedforms.min.js`) works: the overlay iframe has `allow="payment *"`. Always load the script from the gateway (`/sdk/web/v1/js/hostedforms.min.js`) — older copies lack `allow="payment"` and block both wallets. Apple Pay inside the iframe needs Safari 17 / iOS 17 / macOS Sonoma+; third-party iOS browsers may not show it. Otherwise the button just doesn't appear; cards still work.
- **Apple Pay in the modal (or any iframe) needs the top-level page's domain**: Apple validates against the domain in the address bar, not the gateway's. (1) Register that domain on the merchant account via support (DVF hosted at `/.well-known/apple-developer-merchantid-domain-association`, permanent, no extension); (2) send the signed field `applePayCheckoutOptions={"domainName":"<that hostname>"}`; (3) iframe `allow="payment"`. Missing any of these → the Apple Pay sheet opens and closes immediately. Full-page HPP needs none of this. Same for test accounts (registered in Apple's sandbox).
- Google approval: PRODUCTION works only after Google approves (before that: `OR_BIBED_11`). Register the domain the payment runs on — for HPP, the gateway domain `commerce-api.handpoint.com`. Capture the Google Pay screens on a test merchant account (Google TEST) whose name matches the real business (ask support), since PRODUCTION can't be used before approval.
- Always send a `callbackURL` and book the order from it (server-to-server); `redirectURL` depends on the cardholder's browser and is lost if they close it first. Use `redirectURL` only for the confirmation page. Verify signatures on both; the same result can arrive more than once — process each `xref` once.

### Direct / HPF (integrator renders the buttons)

The HPF JS library has no wallet support. Send the wallet token to `POST /direct/` with the normal fields plus:

| Field | Value |
|---|---|
| `paymentMethod` | `applepay` or `googlepay` |
| `paymentToken` | Google: `paymentData.paymentMethodData.tokenizationData.token` (string as returned). Apple: `JSON.stringify(event.payment.token.paymentData)` (Base64 JSON also accepted) |

Wrong token shapes are rejected with `66479`: whole Apple token → `Missing or invalid 'token.version', must be 'EC_v1'`; whole Google `paymentData` → `Missing or invalid 'token.protocolVersion', must be 'ECv2'`; non-JSON → `Token must be an array, JSON formatted array or Base64 encoded JSON formatted array`.

Google Pay config:
```javascript
tokenizationSpecification: {
  type: 'PAYMENT_GATEWAY',
  parameters: { gateway: 'crst', gatewayMerchantId: '<merchantID>' },
}
// environment: 'TEST' on test merchant accounts; 'PRODUCTION' on live ones (needs Google approval, else OR_BIBED_11).
// A TEST token sent to a live account fails with 66479 "Token signature could not be verified".
// PAN_ONLY cards go through 3DS like a keyed card: send 3DS fields, handle 65802
// (without them a 3DS-enabled account returns 65796 "3-D Secure is not supported for this request").
```

Apple Pay merchant validation — in `onvalidatemerchant`, your **server** (needs the secret) posts to `https://commerce-api.handpoint.com/hosted/`:

| Field | Value |
|---|---|
| `merchantID` | merchant ID |
| `process` | `applepay.validateMerchant` |
| `validationURL` | `event.validationURL` |
| `domainName` | checkout page domain (must be registered) |
| `displayName` | optional, ≤ 64 chars, constant |
| `signature` | normal request signature |

```javascript
app.post('/applepay/validate', async (req, res) => {
  const fields = {
    merchantID: MERCHANT_ID, process: 'applepay.validateMerchant',
    validationURL: req.body.validationURL, domainName: 'shop.example.com', displayName: 'Your Store',
  };
  fields.signature = sign(fields, MERCHANT_SECRET);
  const gw = await fetch('https://commerce-api.handpoint.com/hosted/', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),   // transport encoding is fine; only the SIGNED string must be PHP-encoded
  });
  res.type('application/json').send(await gw.text());   // pass through unchanged
});
```

- The response is Apple's merchant session → pass it unchanged to `session.completeMerchantValidation()`. **Never run the gateway response-signature check on it** (its `signature` field is Apple's; checking it fails with "incorrectly signed response").
- `{"success": false, "message": "Failed to validate merchant"}` = bad signature or missing field.
- `statusCode: 417` + `mass_enablement_authorization_denied` = domain not registered on this merchant account, or Apple environment mismatch (test accounts are registered in Apple's sandbox, live accounts in production).
- HTTP 500 with empty body = merchant account not registered with Apple Pay → contact support.

Domain registration (Direct/HPF only): support provides the domain verification file; host it unchanged, no extension, permanently at `https://<domain>/.well-known/apple-developer-merchantid-domain-association`; then send support the exact hostnames (no `https://`). Registration fails if Apple can't fetch the file at that moment.

### Testing
| Account | Google Pay | Apple Pay |
|---|---|---|
| Test (test mode) | `TEST` environment, any card, nothing charged | Apple sandbox tester account + Apple test cards |
| Live | `PRODUCTION` only (after approval) | Real cards only; sandbox testers fail |

---

## Test credentials and cards

Test `merchantID` and `merchantSecret` are provided during onboarding. They connect to a simulator — no real acquiring.

| Scheme | PAN | CVV |
|---|---|---|
| Mastercard Debit | `5573 4712 3456 7898` | `159` |
| Visa Credit | `4929 4212 3460 0821` | `356` |
| Amex | `3742 454554 00001` | `4887` |

Use any future expiry. Amount ranges: 100–2499 = authorized; 10000–14999 = declined; 20000–24999 = SCA soft-decline then authorized after 3DS.

3DS simulation via expiry month: `01` = frictionless, `12` = challenge (full redirect flow).

---

## See also

- Full API reference: https://developer-ecomm.handpoint.com
- SmartBoard overview: https://developer.handpoint.com/acquirers/smartboard
