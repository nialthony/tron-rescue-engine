# Security Architecture

## 1. Non-custodial principles

The application is designed so that it never needs to know a user's private key or seed phrase.

- There is no private-key or seed-phrase input in the frontend.
- The API rejects request bodies containing field names associated with private keys, seed phrases, mnemonics, recovery phrases, or signatures in audit metadata.
- Phase 1 has no transaction-signing or broadcasting code path.
- Phase 2 builds unsigned transaction proposals only. Signing is performed by an external wallet controlled by the user.
- Submission is a separate endpoint requiring `confirmed: true` and `disclosureAccepted: true`.
- The server does not retain signed transaction payloads after forwarding them to the configured node.
- Audit records contain metadata only. Field names matching `private`, `secret`, `seed`, `mnemonic`, `passphrase`, `password`, `signature`, `signed`, or `key` are stripped before persistence.

## 2. Compromised-wallet threat model

A sweeper bot with access to the same private key can observe and compete with any rescue transaction. The application explicitly warns that:

- A compromised private key cannot be made safe by changing the application.
- Resource sponsorship does not guarantee rescue success.
- Transaction ordering and priority cannot be guaranteed.
- Users should not send additional TRX to a wallet that is automatically swept without understanding the risk.
- A new, independently controlled wallet is the preferred destination.

The application does **not** implement:

- An automated race bot.
- Automatic repeated transfer attempts.
- Transaction-ordering manipulation.
- Any mechanism intended to bypass network or platform restrictions.

## 3. Operations bitmap verification

Permission operations are decoded using the published `Transaction.Contract.ContractType` enum from `tronprotocol/protocol` and the official Account Permission Management documentation:

- 32-byte (256-bit) bitmap, little-endian byte order.
- Contract type id `n` is bit `n % 8` of byte `floor(n / 8)`.
- Bits that do not map to a published enum value are reported as `UnknownContractType(n)` with raw byte/bit positions. They are never assigned a guessed meaning.
- `AccountPermissionUpdateContract` (id 46) is explicitly flagged as owner-equivalent because it can replace the complete permission structure.

Sources:

- https://github.com/tronprotocol/protocol/blob/master/core/Tron.proto
- https://developers.tron.network/docs/multi-signature
- https://tronprotocol.github.io/documentation-en/mechanism-algorithm/multi-signatures/

## 4. Data integrity

- Addresses are validated with Base58Check checksum verification before network calls.
- Token identity is based on contract address, not symbol/name. USDT is only recognized at `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t` on Mainnet.
- Failed data sources are recorded in `errors`; data is never fabricated to fill a failed section.
- Indexed history is labeled as potentially lagging behind the chain tip.
- The permission parser handles the full node's actual `owner_permission` / `active_permission` fields and the legacy `ownerPermission` alias.
- Sweeper findings include supporting transaction hashes, timestamps, confidence, and limitations.
- Timestamps are not used to invent millisecond-level ordering.

## 5. API security controls

- Helmet security headers.
- CORS allowlist from environment.
- JSON body limit (1 MB).
- General rate limit (120 requests/minute by default) and stricter rescue limiter (20/minute).
- Zod schema validation on all request bodies and query parameters.
- `x-powered-by` disabled.

## 6. Signing and submission flow

1. Backend builds an unsigned transaction and returns it in full.
2. User reviews the complete transaction in the application.
3. User exports/reviews/signs it in an external wallet.
4. User pastes the signed transaction JSON into the submission step.
5. The signed transaction's `txID` must match the `expectedTxId` of the reviewed unsigned proposal; mismatches are blocked.
6. User checks two independent boxes:
   - Exact transaction details reviewed and authorized.
   - Disclosure that the signed payload will be sent to the configured TRON node.
7. Backend verifies the presence of a signature, checks the txID binding, and forwards the payload.
8. The response is monitored by transaction hash.

If a wallet does not support the required operation, the workflow stops; there is no private-key fallback.

## 7. Audit log contents

Recorded: timestamp, action, source/destination address, network, asset, proposal id, status, transaction hash, and sanitized metadata.

Never recorded: private keys, seed phrases, recovery phrases, raw signatures, or sensitive signing material.

## 8. Known limitations

- Constant-call simulation is not a guarantee of execution.
- The application cannot verify legal ownership of addresses or signers.
- A low heuristic risk score is not a guarantee of safety.
- External wallet integration depends on the wallet's supported interface.
- The server cannot prevent a user from signing a malicious transaction in their own wallet; the UI surfaces full transaction details and warnings to support informed review.
