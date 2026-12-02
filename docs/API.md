# API Documentation

Base URL: `http://localhost:4000/api`

All JSON endpoints return `application/json`. Validation errors use HTTP 400 with:

```json
{
  "error": "Validation failed",
  "details": [{ "path": "address", "message": "Invalid TRON Base58Check address" }]
}
```

TRON upstream failures use HTTP 502/503 with `retryable` and `endpoint` fields.

## Common types

### Network

`"mainnet" | "nile" | "shasta"`

### Address

A valid TRON Base58Check address: 34 characters, starts with `T`, valid checksum and `0x41` payload prefix.

---

## Health

### `GET /api/health`

```json
{
  "status": "ok",
  "app": "TRON Rescue Engine",
  "phase1": "read-only",
  "phase2": "non-custodial unsigned proposals only",
  "networks": [{"id":"mainnet","label":"Mainnet","usdtConfigured":true}],
  "time": "2026-12-02T09:00:00.000Z",
  "privateKeyHandling": "never requested, never stored"
}
```

### `GET /api/networks`

Returns network ids, labels, full hosts, explorer URLs, and the USDT contract (Mainnet only).

---

## Phase 1

### `POST /api/wallet/scan`

Runs the full scan and persists it unless `persist: false`.

Request:

```json
{
  "address": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
  "network": "mainnet",
  "historyLimit": 200,
  "persist": true
}
```

Response: a `ScanResult` containing `scanId`, `overview`, `balances`, `transactions`, `permissions`, `resources`, `sweeper`, `risk`, `errors`, and `disclaimer`.

### `GET /api/wallet/scan/demo?network=mainnet`

Returns a synthetic scan with `scanId` prefixed `demo-` and a `DEMO MODE` disclaimer. No blockchain request is made.

### `GET /api/wallet/:address/overview?network=mainnet`

Wallet activation, TRX/USDT balances, transaction counts, last activity, and data-source provenance.

### `GET /api/wallet/:address/balances?network=mainnet`

TRX (SUN and TRX), USDT, and detected TRC20 balances with verification notes.

### `GET /api/wallet/:address/transactions`

Query parameters:

| Name | Type | Description |
|---|---|---|
| `network` | network | Default `mainnet` |
| `limit` | 20–200 | Indexer page size |
| `direction` | `incoming` / `outgoing` | Optional |
| `asset` | `TRX` / `USDT` / `OTHER_TRC20` | Optional |
| `status` | `success` / `failed` | Optional |
| `from`, `to` | epoch ms | Optional date range |

Response contains normalized transactions, source metadata, errors, and an indexer-lag note.

### `GET /api/wallet/:address/trc20?network=mainnet`

TRC20 transfers only.

### `GET /api/wallet/:address/permissions?network=mainnet`

Owner, Active (with decoded operations), Witness, unexpected signers, threshold findings, capability summary, and permission-change evidence.

### `GET /api/wallet/:address/resources?network=mainnet`

Energy, Bandwidth, staking, unfreeze schedule, and transaction feasibility estimates.

### `GET /api/wallet/:address/sweeper?network=mainnet`

Sweeper findings with evidence, confidence, and limitations.

### `GET /api/wallet/:address/risk?network=mainnet`

Risk assessment plus the sweeper report used as input.

### `GET /api/reports/:reportId?format=json|csv|html`

Downloads a persisted report as an attachment.

---

## Phase 2

All rescue endpoints are non-custodial. None accept private keys or seed phrases.

### `GET /api/rescue/warnings`

Returns the emergency warning, disclaimer, and explicit `privateKeyInput: false`, `automaticBroadcast: false`.

### `POST /api/rescue/estimate`

Request:

```json
{
  "network": "mainnet",
  "from": "T...",
  "to": "T...",
  "asset": "TRX",
  "amount": "1.5"
}
```

For `USDT`, the backend verifies the official contract and decimals, checks balance, and performs a live constant-call estimate. Response includes `estimatedEnergy`, `estimatedBandwidth`, `energyDeficit`, `potentialTrxBurnSun`, and notes.

### `POST /api/rescue/preflight`

Same request as estimate. Returns:

```json
{
  "ok": true,
  "checks": [{"id":"addresses","label":"Address validation","status":"pass","detail":"..."}],
  "warnings": ["..."],
  "blockingReasons": [],
  "currentBalance": "12.3",
  "recentOutgoingCount": 1,
  "permissionSummary": ["..."],
  "simulated": true,
  "simulationNote": "...",
  "estimatedEnergy": 64285,
  "estimatedBandwidth": 268,
  "estimatedTrxBurnSun": "0",
  "queriedAt": "..."
}
```

### `POST /api/rescue/prepare`

Runs preflight and builds an **unsigned** transaction. Response:

```json
{
  "proposalId": "uuid",
  "network": "mainnet",
  "from": "T...",
  "to": "T...",
  "asset": "TRX",
  "amount": "1.5",
  "amountRaw": "1500000",
  "contractAddress": null,
  "unsignedTransaction": { "txID": "...", "raw_data": { } },
  "estimatedEnergy": 0,
  "estimatedBandwidth": 268,
  "estimatedNetworkCostSun": "0",
  "expiration": "...",
  "warnings": ["..."],
  "createdAt": "...",
  "persistence": "not-persisted"
}
```

### `POST /api/rescue/energy-delegation/prepare`

Request:

```json
{
  "network": "mainnet",
  "sponsorAddress": "T...",
  "receiverAddress": "T...",
  "amountTrx": "1000",
  "resource": "ENERGY",
  "lock": false
}
```

Returns an unsigned `DelegateResourceContract` proposal and warnings. It is never broadcast automatically.

### `POST /api/rescue/signing-request`

Accepts `{ network, proposalId, unsignedTransaction, signerAddress }` and returns instructions for external signing. No private key is accepted or returned.

### `POST /api/rescue/submit`

Request:

```json
{
  "network": "mainnet",
  "proposalId": "uuid",
  "signedTransaction": { "txID": "...", "raw_data": {}, "signature": ["..."] },
  "confirmed": true,
  "disclosureAccepted": true,
  "expectedTxId": "64-hex-txid-from-the-reviewed-unsigned-proposal"
}
```

- Both booleans must be `true`.
- The transaction must contain a non-empty `signature` array and `txID`/`raw_data`.
- `expectedTxId` must match the signed transaction's `txID`; otherwise submission is blocked so the user cannot accidentally sign/submit a different transaction.
- The signed payload is forwarded to the configured node and not retained.

### `POST /api/rescue/monitor`

Request: `{ "network": "mainnet", "txid": "64 hex chars", "proposalId": "optional uuid" }`.

### `GET /api/rescue/transaction/:txid?network=mainnet&proposalId=...`

Returns `pending`, `confirmed`, `failed`, or `not-found`, block number, fee/resource data when available, and warnings. Missing data is not treated as proof of failure.

### `GET /api/rescue/audit?limit=200`

Returns sanitized audit entries.

### `GET /api/rescue/audit/download`

Downloads the audit log as JSON.

---

## Security rejection behavior

Any request body containing field names matching `privateKey`, `private_key`, `seedPhrase`, `seed_phrase`, `mnemonic`, or `recoveryPhrase` is rejected with HTTP 400:

```json
{ "error": "Private keys and seed phrases are never accepted by this application. Use external wallet signing." }
```
