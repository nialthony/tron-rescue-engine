# Deploying the Frontend to GitHub Pages

GitHub Pages can host the React frontend, but **it cannot run the Express/SQLite backend**. There are two supported modes:

| Mode | What works | Requirements |
|---|---|---|
| Static demo | Bundled synthetic dashboard, permission views, sweeper/risk UI, reports page | No backend. Clearly labeled `STATIC GITHUB PAGES DEMO`. |
| Full app | Live wallet scans, reports, Phase 2 unsigned rescue workflow | Backend deployed on Render/Railway/VPS + `VITE_API_BASE` repository variable |

The workflow automatically builds the static demo when `VITE_API_BASE` is not set.

## 1. Create the repository and push

```bash
cd tron-rescue-engine
git init
git add .
git commit -m "Initial TRON Rescue Engine"
git branch -M main
git remote add origin https://github.com/<owner>/<repo>.git
git push -u origin main
```

**Do not commit `.env`, API keys, or personal access tokens.** The included `.gitignore` excludes `.env`, `node_modules`, `dist`, and database files.

## 2. Enable Pages

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` or run **Actions → Deploy frontend to GitHub Pages → Run workflow**.

The site will be published at:

```text
https://<owner>.github.io/<repo>/
```

## 3. Optional: connect a live backend

Deploy the `server/` directory using `render.yaml` (Render), Railway, or a VPS. Then:

1. In GitHub, open **Settings → Secrets and variables → Actions → Variables**.
2. Add `VITE_API_BASE` with the backend origin, for example:
   `https://tron-rescue-api.onrender.com`
3. Set the backend `CORS_ORIGINS` to the Pages origin:
   `https://<owner>.github.io`
4. Re-run the Pages workflow.

For a custom domain or a user/organization Pages site, set the `VITE_BASE_PATH` repository variable to `/`. For a normal project site, the workflow uses `/<repo>/` automatically.

## 4. Backend environment variables

See `../.env.example` and `DEPLOYMENT.md`. At minimum:

```env
NODE_ENV=production
APP_ENV=production
DATABASE_URL=/var/data/tron-rescue.db
CORS_ORIGINS=https://<owner>.github.io
TRONGRID_API_KEY=<set-in-hosting-secret-manager>
```

## 5. Security notes

- Never paste a GitHub PAT, TRON private key, or seed phrase into frontend code, issues, Actions logs, or chat.
- A PAT is not required to deploy if you push the repository yourself. If automation needs one, use a fine-grained token with only the required repository permissions and revoke it after use.
- The GitHub Pages static demo cannot sign or broadcast transactions. It is intentionally read-only and synthetic.
- The full Phase 2 workflow must run against the backend over HTTPS. GitHub Pages is HTTPS by default; do not point it at an insecure `http://` backend.

## 6. SPA routing

The app uses `HashRouter`, so client-side routes work on GitHub Pages without server rewrites. URLs look like:

```text
https://<owner>.github.io/<repo>/#/scanner
https://<owner>.github.io/<repo>/#/rescue
```

`public/.nojekyll` and `public/404.html` are included for static hosting compatibility.