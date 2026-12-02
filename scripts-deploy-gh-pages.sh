#!/usr/bin/env bash
# Redeploy the frontend to the gh-pages branch.
#
# Static demo (default):
#   ./scripts-deploy-gh-pages.sh
#
# Full app (backend already deployed):
#   VITE_API_BASE=https://your-api.example.com ./scripts-deploy-gh-pages.sh
set -euo pipefail

REPO_SLUG="${REPO_SLUG:-nialthony/tron-rescue-engine}"
BASE_PATH="${VITE_BASE_PATH:-/tron-rescue-engine/}"
API_BASE="${VITE_API_BASE:-}"

cd "$(dirname "$0")/client"

if [[ -n "$API_BASE" ]]; then
  echo "Building full app with API base: $API_BASE"
  VITE_BASE_PATH="$BASE_PATH" VITE_API_BASE="$API_BASE" VITE_STATIC_DEMO=false npm run build
else
  echo "Building static demo (no backend configured)"
  VITE_BASE_PATH="$BASE_PATH" VITE_STATIC_DEMO=true npm run build
fi

PUBLISH_DIR="$(mktemp -d)"
cp -r dist/. "$PUBLISH_DIR/"
cd "$PUBLISH_DIR"
git init -q
git config user.name "${GIT_AUTHOR_NAME:-TRON Rescue Builder}"
git config user.email "${GIT_AUTHOR_EMAIL:-builder@users.noreply.github.com}"
git checkout -q -b gh-pages
git add .
git commit -q -m "Deploy frontend to GitHub Pages"
git remote add origin "https://github.com/${REPO_SLUG}.git"
git push -f origin gh-pages
rm -rf "$PUBLISH_DIR"
echo "Deployed to https://${REPO_SLUG%%/*}.github.io/${REPO_SLUG##*/}/"
