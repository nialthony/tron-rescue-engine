# Database Schema

SQLite is used for local development. The schema is intentionally small and portable.

## `reports`

| Column | Type | Description |
|---|---|---|
| `id` | TEXT PK | Scan UUID |
| `address` | TEXT | Scanned TRON address |
| `network` | TEXT | `mainnet` / `nile` / `shasta` |
| `created_at` | TEXT | ISO timestamp |
| `scan_json` | TEXT | Complete serialized `ScanResult` |

## `audit_log`

| Column | Type | Description |
|---|---|---|
| `id` | TEXT PK | Audit UUID |
| `created_at` | TEXT | ISO timestamp |
| `action` | TEXT | e.g. `rescue.prepare`, `rescue.submit`, `rescue.monitor` |
| `source_address` | TEXT NULL | Source address |
| `destination_address` | TEXT NULL | Destination address |
| `network` | TEXT NULL | Network id |
| `asset` | TEXT NULL | `TRX`, `USDT`, `ENERGY`, etc. |
| `proposal_id` | TEXT NULL | Rescue proposal UUID |
| `status` | TEXT NULL | Action status |
| `tx_hash` | TEXT NULL | Transaction hash when submitted |
| `details_json` | TEXT | Sanitized metadata only |

Index: `idx_audit_created_at` on `created_at DESC`.

## Sensitive data policy

No private keys, seed phrases, recovery phrases, raw signatures, or sensitive signing material are stored. The audit writer filters sensitive field names before persistence.

## PostgreSQL migration

Use equivalent `TEXT`/`TIMESTAMPTZ`/`JSONB` columns and implement the `Repository` interface. Keep `scan_json` and `details_json` as `JSONB` for queryability.
