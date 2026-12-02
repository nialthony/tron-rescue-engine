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
- Mode at the time of writing: **static demo**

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

The included `render.yaml` is a Render blueprint:

1. Create a Render account and connect the GitHub repository.
2. Create a **Blueprint** from `render.yaml`.
3. Set `CORS_ORIGINS` to `https://nialthony.github.io`.
4. Set `TRONGRID_API_KEY` as a secret in Render.
5. After the API is healthy at `/api/health`, redeploy the frontend with `VITE_API_BASE=https://<your-api>.onrender.com`.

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
