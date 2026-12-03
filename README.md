# TRON Rescue Engine

A production-oriented, non-custodial TRON wallet inspection and rescue-preparation application.

- **Phase 1 — read-only wallet intelligence.** Balances, transaction history, sweeper heuristics, permission analysis with protocol-verified operations bitmap decoding, resource analysis, risk scoring, and downloadable reports.
- **Phase 2 — secure rescue workflow.** A separate module that prepares **unsigned** TRX / USDT / resource-delegation transactions, performs live estimation and preflight, supports external-wallet signing, requires explicit submission, monitors transactions, and writes a sanitized audit log.

> **Security posture:** no private-key input, no seed-phrase input, no automatic signing, no automatic broadcasting, no retry/race bot, and no claim that a rescue is guaranteed.

---

## Features

### Phase 1 (strictly read-only)

- TRON Base58Check address validation (checksum + `0x41` prefix) before any network call.
- Mainnet / Nile / Shasta network selection.
- TRX and official USDT TRC20 balance retrieval (Mainnet only for USDT; no contract is assumed on testnets).
- Native TRX and TRC20 transaction history normalized into one explorer with filters.
- Owner / Active / Witness permission inspection: thresholds, signer weights, operations bitmap.
- Operations bitmap decoding using the published `Tron.proto` `ContractType` enum (32-byte little-endian bitmap; contract id `n` = bit `n % 8` of byte `floor(n / 8)`). Unknown bits are shown raw and never guessed.
- Energy / Bandwidth / staking / unfreeze analysis.
- Evidence-based sweeper detection with supporting transaction hashes, timestamps, confidence, and limitations.
- Transparent configurable 0–100 risk score.
- JSON, CSV, and HTML report downloads.
- Demo mode with clearly labeled synthetic data.

### Phase 2 (non-custodial, separate module)

- Step-by-step rescue workflow: source → destination → asset → estimate → optional sponsorship → preflight → unsigned build → external signing → explicit submission → monitoring.
- TRX transfer, official USDT TRC20 transfer, and optional `DelegateResource` unsigned proposals.
- Live `triggerconstantcontract` simulation for USDT Energy estimation (not hardcoded).
- Preflight checks that block preparation when required data cannot be verified.
- No private keys or seed phrases accepted by the API; requests containing such field names are rejected.
- Submission requires both an explicit confirmation and a disclosure checkbox, and rejects unsigned payloads.
- Audit log that strips sensitive field names and never stores signing material.
- Transaction monitoring that treats missing/API-timeout states carefully.

---

## Architecture

```text
tron-rescue-engine/
├── client/                     # React + TypeScript + Tailwind dashboard
│   ├── src/
│   │   ├── components/         # Reusable UI + layout
│   │   ├── context/            # Scan state / demo state
│   │   ├── lib/                # API client, types, formatting
│   │   └── pages/              # Dashboard, Scanner, Transactions, ...
│   └── vite.config.ts          # Dev proxy /api -> backend
├── server/                     # Node.js + TypeScript + Express API
│   ├── src/
│   │   ├── config/             # Environment + network config
│   │   ├── db/                 # SQLite repository (Postgres-ready interface)
│   │   ├── demo/               # Clearly labeled synthetic data
│   │   ├── middleware/         # Validation, errors, sensitive-material guard
│   │   ├── routes/             # REST endpoints
│   │   ├── services/           # Wallet, permissions, resources, risk, rescue
│   │   ├── tron/               # Tron HTTP/TronGrid adapter + operations decoder
│   │   └── utils/              # Address codec, formatting
│   └── test/                   # Vitest + Supertest, mocked blockchain
├── config/risk-rules.json      # Documented risk weights
├── docs/                       # API, security, deployment, schema
├── .env.example
└── README.md
```

### Data provenance

Every section distinguishes:

- **On-chain confirmed** — full-node account/resource/constant-call data.
- **API-indexed** — TronGrid history (may lag behind the chain tip).
- **Estimated** — resource sufficiency, burn estimates, heuristic scores.
- **Unavailable** — failed sections are explicitly recorded in `errors` and never fabricated.

---

## GitHub Pages deployment

The React frontend can be deployed to GitHub Pages. GitHub Pages cannot run the Express/SQLite backend, so the workflow supports two modes:

- **Static demo** (automatic when `VITE_API_BASE` is unset): synthetic data only, clearly labeled.
- **Full app**: set the `VITE_API_BASE` repository variable to a deployed backend origin (Render/Railway/VPS), or enter the backend URL at runtime in **Settings → Backend API Connection**.

See [docs/GITHUB_PAGES.md](docs/GITHUB_PAGES.md) for step-by-step instructions.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nialthony/tron-rescue-engine)

The included `render.yaml` uses the **Free** plan. Render Free sleeps after inactivity and has an ephemeral filesystem; it does not include a persistent disk.

## Quick start

### Prerequisites

- Node.js 20+
- npm 10+

### 1. Install

```bash
cd tron-rescue-engine
cp .env.example server/.env

cd server && npm install
cd ../client && npm install
```

### 2. Run locally

Terminal 1 — API:

```bash
cd server
npm run dev
# http://localhost:4000/api/health
```

Terminal 2 — frontend:

```bash
cd client
npm run dev
# http://localhost:5173
```

The Vite dev server proxies `/api` to `http://localhost:4000`.

### 3. Tests

```bash
cd server
npm test
```

### 4. Production build

```bash
cd server && npm run build && npm start
cd ../client && npm run build   # static assets in client/dist
```

---

## Configuration

Copy `.env.example` to `server/.env`. Important variables:

| Variable | Purpose |
|---|---|
| `TRONGRID_API_KEY` | Optional TronGrid API key. Never hardcode it. |
| `TRON_MAINNET_ENDPOINT` | Mainnet full-node / TronGrid host. |
| `TRON_NILE_ENDPOINT` | Nile testnet host. |
| `TRON_SHASTA_ENDPOINT` | Shasta testnet host. |
| `DATABASE_URL` | SQLite file path (e.g. `./data/tron-rescue.db`). |
| `SERVER_PORT` | API port (default `4000`). |
| `APP_ENV` | `development` / `production` / `test`. |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins. |
| `RISK_RULES_PATH` | Optional custom risk rules JSON. |

The repository layer is intentionally behind a `Repository` interface so PostgreSQL can replace SQLite without changing route/service code.

---

## API

See [docs/API.md](docs/API.md) for request/response schemas.

Highlights:

- `GET /api/health`
- `POST /api/wallet/scan`
- `GET /api/wallet/:address/overview|balances|transactions|trc20|permissions|resources|risk`
- `GET /api/reports/:reportId?format=json|csv|html`
- `POST /api/rescue/estimate|preflight|prepare|energy-delegation/prepare|signing-request|submit|monitor`
- `GET /api/rescue/transaction/:txid`
- `GET /api/rescue/audit`, `GET /api/rescue/audit/download`

All endpoints validate input and are rate-limited. Sensitive rescue endpoints have a stricter limiter.

---

## Security architecture

See [docs/SECURITY.md](docs/SECURITY.md).

Key properties:

1. Phase 1 has no signing or broadcasting code path.
2. The rescue builder returns unsigned proposals only.
3. The API rejects bodies containing private-key/seed-phrase field names.
4. Audit logs store metadata only and strip sensitive field names.
5. Submission requires two explicit user confirmations and a signature array.
6. No automatic retry or race mechanism exists.

---

## Limitations (explicit, not silently omitted)

- **TRC20 token discovery:** the application verifies the official USDT contract directly via `balanceOf`. It does not enumerate every arbitrary TRC20 token from a third-party indexer, because token symbols are not trustworthy and arbitrary contract discovery would require an indexer-specific API. Additional verified contracts can be added to the token registry in `walletService.ts`.
- **Delegated Energy:** when the node returns `acquired_delegated_frozen*_balance_for_energy`, the resource analyzer shows the TRX-denominated stake delegated **to** the account. It does not claim a complete index of Energy delegated **by** the account to others; the sponsorship workflow prepares delegation proposals but does not claim complete delegation indexing.
- **Transaction simulation:** `triggerconstantcontract` is a constant-call simulation, not a guarantee of inclusion or execution. State can change before the transaction is mined.
- **Confirmation depth:** monitoring reports inclusion and available receipt data. It does not compute a custom confirmation depth; wait for additional blocks before treating a transaction as final.
- **External wallet integration:** the backend prepares unsigned transactions and a signing-request payload. Browser-extension wallet integration depends on the wallet's supported API; the application deliberately has no private-key fallback.
- **TRON address network:** Base58Check encoding is network-independent. The selected network determines which node/indexer is queried; the app does not claim cross-network address ownership.
- **Historical permission state:** current permissions are read from the node. Permission-change findings come from indexed `AccountPermissionUpdateContract` transactions; full historical permission snapshots require archive data.
- **Testnets:** official USDT is only configured for Mainnet. Testnet token contracts must be explicitly verified before use; none are assumed.

---

## Disclaimer

Blockchain data can change after a scan or report. This software provides heuristic, evidence-based observations, not proof of compromise or safety. It cannot guarantee transaction ordering, priority, or asset recovery. Review all transactions and permissions independently before acting.
