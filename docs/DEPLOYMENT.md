# Installation, Local Development, and Deployment

## Installation

```bash
git clone <your-repo-url> tron-rescue-engine
cd tron-rescue-engine
cp .env.example server/.env

cd server
npm ci
cd ../client
npm ci
```

`npm ci` requires the generated lockfiles. If you do not have them, use `npm install` once and commit the lockfiles.

## Local development

```bash
# Terminal 1
cd server
npm run dev

# Terminal 2
cd client
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000/api/health
- Vite proxies `/api` to the backend.
- SQLite data is stored at `DATABASE_URL` (default `server/data/tron-rescue.db` when run from `server/`). The `data/` directory is created automatically.

## Tests

```bash
cd server
npm test
```

Tests use mocked blockchain responses and never use real funds. To add end-to-end testnet tests, point `TRON_NILE_ENDPOINT` at Nile and use testnet-only accounts. Never put funded Mainnet keys in test configuration.

## Production build

```bash
cd server
npm run build
npm start

cd ../client
npm run build
```

Serve `client/dist` from a static host or reverse proxy, and route `/api` to the Node server.

### Example Nginx layout

```nginx
server {
  listen 443 ssl;
  server_name rescue.example.com;

  root /var/www/tron-rescue-engine/client/dist;
  index index.html;

  location / {
    try_files $uri /index.html;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Set `CORS_ORIGINS=https://rescue.example.com` and `APP_ENV=production`.

## Deployment checklist

- [ ] `.env` is present only on the server and is excluded from version control.
- [ ] `TRONGRID_API_KEY` is set through a secret manager, not source code.
- [ ] `CORS_ORIGINS` contains only the production frontend origin(s).
- [ ] The Node process runs as an unprivileged user.
- [ ] SQLite file permissions are restricted; for multi-instance deployments, migrate to PostgreSQL.
- [ ] HTTPS is enforced at the reverse proxy.
- [ ] Rate limits are appropriate for expected traffic.
- [ ] Logs do not contain request bodies with signed transactions.
- [ ] The frontend is built with `VITE_API_BASE` empty (same-origin `/api`) or set to the public API origin.
- [ ] Backups of the report/audit database are encrypted and access-controlled.

## Migrating to PostgreSQL

Implement the `Repository` interface in `server/src/db/index.ts` using `pg` or an ORM, then select it based on `DATABASE_URL`. The routes and services depend only on the interface:

```ts
interface Repository {
  saveReport(report: ReportRecord): void;
  getReport(id: string): ReportRecord | undefined;
  appendAudit(entry: AuditRecord): void;
  listAudit(limit: number): AuditRecord[];
  close(): void;
}
```

For async PostgreSQL drivers, make the interface async and update callers; no route-level business logic needs to change.

## Operational notes

- TronGrid rate limits may return HTTP 429. The API surfaces `retryable: true` and the UI keeps other scan sections available.
- Public endpoints may be slow or unavailable. Consider a dedicated TRON node for production reliability.
- Reports are point-in-time snapshots. Re-scan before acting on old data.
