# Deploying the Frontend to GitHub Pages

GitHub Pages can host the React frontend, but **it cannot run the Express/SQLite backend**. There are two supported modes:

| Mode | What works | Requirements |
|---|---|---|
| Static demo | Bundled synthetic dashboard, permission views, sweeper/risk UI, reports page | No backend. Clearly labeled `STATIC GITHUB PAGES DEMO`. |
| Full app | Live wallet scans, reports, Phase 2 unsigned rescue workflow | Backend deployed on Render/Railway/VPS + `VITE_API_BASE` at build time |

## Current deployment

- Repository: https://github.com/nialthony/tron-rescue-engine
- Live site: https://nialthony.github.io/tron-rescue-engine/
- Source branch: `main`
- Published branch: `gh-pages` (root)
- Frontend build: **full app** connected to an API backend
- A hosted backend is still required for permanent production availability

## Option A — One-command redeploy from this workspace

Static demo:

```bash
./scripts-deploy-gh-pages.sh
```

Full app with a deployed backend:

```bash
VITE_API_BASE=https://your-api.example.com ./scripts-deploy-gh-pages.sh
```

The script builds `client/` with the correct `/tron-rescue-engine/` base path, creates a `gh-pages` branch containing only the static output, force-pushes it, and GitHub Pages serves it.

## Option B — GitHub Actions (recommended long-term)

Workflow templates are provided in `docs/github-actions-templates/`:

- `deploy-pages.yml.txt`
- `ci.yml.txt`

They are stored as `.txt` because the initial OAuth token did not have the `workflow` scope required to push files under `.github/workflows/`. To enable them:

1. Copy both files into `.github/workflows/` and remove the `.txt` extension.
2. Push them using credentials with the `workflow` scope, or add them through GitHub's web UI (**Add file → Create new file**).
3. Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Set repository variables under **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_API_BASE` — backend origin, e.g. `https://tron-rescue-api.onrender.com` (omit for static demo)
   - `VITE_BASE_PATH` — optional; defaults to `/<repo>/`. Use `/` for a custom domain or user/organization site.
5. Run **Actions → Deploy frontend to GitHub Pages → Run workflow**.

## Connecting a backend at runtime (no rebuild)

The deployed static frontend includes **Settings → Backend API Connection**. Paste your HTTPS backend origin (for example `https://tron-rescue-api.onrender.com`), click **Test Connection**, then **Save & Reload**. The URL is stored only in that browser's localStorage. This is the fastest way to switch a static demo into a full app without rebuilding Pages.

For a permanent default, set `VITE_API_BASE` at build time instead.

## Backend for full app mode

GitHub Pages is HTTPS. Browsers will block calls to an insecure `http://` backend, so deploy the API with HTTPS.

The included `render.yaml` uses Render's **Free** web-service plan. It intentionally has no persistent disk. Free services sleep after 15 minutes without inbound traffic, and local SQLite data is lost when the service redeploys, restarts, or spins down.

### Render Free (recommended)

1. Open <https://render.com/deploy?repo=https://github.com/nialthony/tron-rescue-engine>.
2. Sign in/create a Render account and authorize access to the repository if asked.
3. Review the Blueprint. It uses `rootDir: server`, `plan: free`, build `npm ci && npm run build`, start `npm start`, and health check `/api/health`.
4. Set `CORS_ORIGINS` to `https://nialthony.github.io`.
5. Optionally set `TRONGRID_API_KEY`; public TronGrid endpoints work without a key but are rate-limited.
6. Click **Deploy Blueprint** and wait until `/api/health` reports `status: ok`.
7. Copy the HTTPS origin, for example `https://tron-rescue-api.onrender.com`. Do not append `/api`.
8. In the live site, open **Settings → Backend API Connection**, paste the origin, click **Test Connection**, then **Save & Reload**. Alternatively rebuild Pages with `VITE_API_BASE=https://tron-rescue-api.onrender.com ./scripts-deploy-gh-pages.sh`.

The first request after sleep can take about a minute. Re-scan a wallet to recreate report/audit data after free-instance restarts; never treat the free SQLite file as durable storage.

### Railway Free

Railway's Free plan has a monthly resource allowance and sleeps idle services. Create a project from this GitHub repository, set the service root directory to `server`, use build command `npm ci && npm run build`, start command `npm start`, and health check `/api/health`. Add `NODE_ENV=production`, `APP_ENV=production`, `TRUST_PROXY=1`, `CORS_ORIGINS=https://nialthony.github.io`, and optionally `TRONGRID_API_KEY`. Generate a public HTTPS domain, then use that origin in Settings or `VITE_API_BASE`.

For other hosts, see `DEPLOYMENT.md`.

## Security notes

- Never commit `.env`, API keys, GitHub PATs, TRON private keys, or seed phrases.
- A PAT is not required if you push the repository yourself. If automation needs one, use a fine-grained token with only the required permissions and revoke it after use.
- The static demo cannot sign or broadcast transactions. It is intentionally read-only and synthetic.
- The full Phase 2 workflow must run against the HTTPS backend. The backend still never requests private keys or seed phrases.
- The API allows CORS from `https://<user>.github.io`, E2B preview hosts, Render, Railway, and explicitly configured `CORS_ORIGINS`. Unknown origins receive HTTP 403.

## SPA routing

The app uses `HashRouter`, so client-side routes work on GitHub Pages without server rewrites:

```text
https://nialthony.github.io/tron-rescue-engine/#/scanner
https://nialthony.github.io/tron-rescue-engine/#/rescue
```

`client/public/.nojekyll` and a generated `404.html` are included for static hosting compatibility.
