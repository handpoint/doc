---
# Android SDK — HiLite Bluetooth path skill

Use this path when your Android app (on a phone or tablet) communicates with a HiLite Bluetooth card reader.

Also load your acquirer skill: `acquirers/{acquirer}.md`

Full object/enum reference: https://developer.handpoint.com/reference/android-objects-reference
Full events interface reference: https://developer.handpoint.com/reference/android-events-reference

## Capabilities not available on HiLite

The HiLite is a Bluetooth card reader with no manual entry screen. The following are **not supported** on HiLite:

- Pre-authorization (no on-device pre-authorization flow)
- Remote sale on-terminal (no manual card entry keypad)
- Fee mitigation (`Options.fee`, `surchargeAmount`) and Level II data (`taxInformation`, `purchaseOrderNumber`) on card operations — the amount is sent to the reader as given; the SDK adds nothing
- Credential-less initialisation — always pass `HandpointCredentials` (the shared secret secures the link to the reader)
- PAX-only SDK features: `Events.CardRead`, batch API (`batchClose`/`batchSummary`/`batchDetails`), `StatusInfo.Status.MerchantChanged`, Store and Forward

## Gradle setup

Same as PAX path. Add the Handpoint Nexus repository, with credentials, to `settings.gradle.kts` (see `optional/prerequisites.md`, step 3). Then add the SDK to `app/build.gradle`:

```groovy
dependencies {
    implementation 'com.handpoint.api:sdk:7.1015.0'
}
```

## Initialization with Bluetooth

```kotlin
class MainActivity : AppCompatActivity(), Events.MposRequired {

    private lateinit var hapi: Hapi
    private var connectedDevice: Device? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val credentials = HandpointCredentials("YOUR_SHARED_SECRET")  // converted to uppercase by the SDK
        hapi = HapiFactory.getAsyncInterface(this, this, credentials, Settings())
        hapi.registerEventsDelegate(this)
        // Already-paired readers (no scan needed):
        val paired = hapi.getPairedDevices(ConnectionMethod.BLUETOOTH)
        if (paired.isNotEmpty()) connect(paired[0]) else hapi.searchDevices(ConnectionMethod.BLUETOOTH)
    }

    private fun connect(device: Device) {
        connectedDevice = device
        hapi.connect(device)
    }

    // Result of searchDevices() — connect to one
    override fun deviceDiscoveryFinished(devices: List<Device>) {
        if (devices.isNotEmpty()) connect(devices[0])
    }

    // Wait for InitialisationComplete before starting transactions
    override fun currentTransactionStatus(statusInfo: StatusInfo, device: Device) { }

    override fun connectionStatusChanged(status: ConnectionStatus, device: Device) { }

    // Main result callback for every operation
    override fun endOfTransaction(result: TransactionResult, device: Device) {
        val status = result.finStatus
        val txId   = result.transactionID
    }

    override fun transactionResultReady(result: TransactionResult, device: Device) { }

    // Must always be answered, or the reader waits
    override fun signatureRequired(request: SignatureRequest, device: Device) {
        hapi.signatureResult(true)  // production: show request.merchantReceipt and let the merchant decide
    }
}
```

Always pair with exactly one `Device` before initiating transactions. Store the reference.

## Sale

```kotlin
// Amount in minor units, sent to the reader as given (no fee/tax added)
val options = SaleOptions().apply {
    customerReference = "ORDER-123"
}
val op = hapi.sale(BigInteger("1000"), Currency.USD, options)
if (!op.operationStarted) { /* refused — see op.errorMessage */ }
// Result in endOfTransaction
```

## Refund

```kotlin
// Linked
hapi.refund(BigInteger("1000"), Currency.USD, "transactionID", RefundOptions())

// Unlinked
hapi.refund(BigInteger("1000"), Currency.USD, RefundOptions())
```

SDK 7.1015.0+: a refund whose options set `surchargeAmount`, `fee`, `taxAmount` or `taxInformation` (even zero) does not start: `operationStarted = false` and a FAILED `endOfTransaction`. Send the refund total as the amount.

## Reversal

```kotlin
hapi.saleReversal(BigInteger("1000"), Currency.USD, "transactionID-from-sale")
hapi.refundReversal(BigInteger("1000"), Currency.USD, "transactionID-from-refund")
```

## Tip adjustment (EPI only)

```kotlin
// Returns Boolean; the outcome arrives in endOfTransaction. A tip of 0 removes the tip.
val accepted: Boolean = hapi.tipAdjustment(BigInteger("200"), Currency.USD, "transactionID")
```

## Tokenization

`cardToken` is returned in `TransactionResult.cardToken` when enabled. Tokenization works on HiLite — only pre-authorization and remote sale on-terminal do not.

## finStatus values

| Value | Meaning | Action |
|---|---|---|
| `FinancialStatus.AUTHORISED` | Authorized | Store `transactionID`, fulfil order |
| `FinancialStatus.DECLINED` | Declined | Do not retry same card |
| `FinancialStatus.CANCELLED` | Cardholder canceled | Allow retry |
| `FinancialStatus.FAILED` | Terminal error | Check `statusMessage` |
| `FinancialStatus.UNDEFINED` | No result received | Do not retry — recover via status query |
| `FinancialStatus.PARTIAL_APPROVAL` | Partial amount approved (US only) | Fulfil at `totalAmount`; prompt for remaining balance or send reversal. Required for US MCCs — see partial approval guide. |
| `FinancialStatus.PROCESSED` | Non-financial operation completed | Treat as success |
| `FinancialStatus.REFUNDED` | Transaction refunded | Record refund |
| `FinancialStatus.CAPTURED` | Pre-authorization captured | Record capture |

## `UNDEFINED` recovery

`UNDEFINED` means no result was received. **Do not retry** — the transaction may have processed.

**HiLite does not support `transactionReference`** — `hapi.getTransactionStatus()` and the `/status/{transactionReference}` endpoint are not available on this path. The only recovery mechanism is the Transaction Feed API.

Recovery steps:
1. Query the feed for the terminal serial number and the time window around the original request
2. Match the candidate transaction by amount, currency, and masked PAN (if available to your UI)
3. Found with `finStatus: AUTHORISED` → transaction processed; do not retry; store the `transactionID`
4. Not found → safe to retry

Load `optional/transaction-feed.md` for the full feed query and field reference.

## Bluetooth connection lifecycle

- Use `hapi.getPairedDevices(ConnectionMethod.BLUETOOTH)` for bonded readers; `hapi.searchDevices(ConnectionMethod.BLUETOOTH)` scans and fires `deviceDiscoveryFinished`
- `Settings.automaticReconnection = true` (default): the SDK reconnects after a drop; wait for `InitialisationComplete` again
- `hapi.disconnect()` stops the connection and all reconnect attempts
- `hapi.update()` asks the connected HiLite to run its own update from Handpoint; progress arrives as `UpdateStarted` / `UpdateProgress` / `UpdateFinished` / `UpdateFailed` statuses. (On PAX, `update()` only refreshes the configuration — that does not apply to HiLite.)

## Logging

Logging is required for integration validation. Use `android.util.Log` throughout.

### Set SDK log level

```kotlin
// Levels: None, Error, Info (default), Full, Debug. Sets the SDK log level and sends it to the reader.
// SDK 7.1015.0+: the SDK log honours this level in every build; set Debug to see debug lines.
hapi.setLogLevel(LogLevel.Debug)
```

Card numbers, expiry dates, cardholder names and credentials are redacted from SDK logs.

### Log discovery, connection, and every operation

```kotlin
override fun deviceDiscoveryFinished(devices: List<Device>) {
    Log.d("HandpointSDK", "deviceDiscoveryFinished: ${devices.map { "${it.name}/${it.address}" }}")
    // Connect to the first available device
    if (devices.isNotEmpty()) {
        Log.d("HandpointSDK", "connecting to: ${devices[0].name}")
        connect(devices[0])
    }
}
```

Log before each operation:

```kotlin
Log.d("HandpointSDK", "sale: amount=$amount currency=$currency ref=$customerReference device=${connectedDevice?.name}")
hapi.sale(amount, currency, options)
```

### Log all SDK callbacks

```kotlin
override fun endOfTransaction(result: TransactionResult, device: Device) {
    Log.d("HandpointSDK",
        "endOfTransaction | " +
        "finStatus=${result.finStatus} " +
        "txId=${result.transactionID} " +
        "amount=${result.totalAmount} " +
        "currency=${result.currency} " +
        "card=${result.maskedCardNumber} " +
        "scheme=${result.cardSchemeName} " +
        "ref=${result.customerReference} " +
        "error=${result.errorMessage} " +
        "device=${device.name}"
    )
}
```

### Minimum fields to capture per result

| Field | Why |
|---|---|
| `finStatus` | Outcome — must be `AUTHORISED` to fulfil order |
| `transactionID` | Required for reversal and refund |
| `totalAmount` | Actual authorized amount in minor units (`BigInteger`) |
| `currency` | Currency |
| `maskedCardNumber` | Cardholder match for `UNDEFINED` recovery |
| `cardSchemeName` | Visa / Mastercard / Amex / etc. |
| `customerReference` | Links to your order |
| `errorMessage` | Non-empty on `DECLINED` or `FAILED` |
| `device.name` / `device.address` | Which HiLite processed the transaction |
| ~~`transactionReference`~~ | **Not available on HiLite** — `hapi.getTransactionStatus()` and `/status/{transactionReference}` are not supported. Use Transaction Feed API for `UNDEFINED` recovery instead |

## Fee mitigation and Level II

**Not supported on this path.** A HiLite card reader does not carry surcharge, admin fee, dual
pricing or Level II data: the SDK sends the reader only the amount you pass, unchanged. Do not set
`fee`, `surchargeAmount`, `taxAmount` or `taxInformation` on sales or refunds. Use a PAX terminal with the Android SDK. Reference:
https://developer.handpoint.com/reference/fee-mitigation

## See also

- Acquirer constraints: load `acquirers/{acquirer}.md`
- Android SDK setup reference: https://developer.handpoint.com/reference/android-sdk-setup
- Android objects reference: https://developer.handpoint.com/reference/android-objects-reference
- Android events reference: https://developer.handpoint.com/reference/android-events-reference
- Transaction result object: https://developer.handpoint.com/reference/transaction-result-object
- Devices: https://developer.handpoint.com/reference/devices
