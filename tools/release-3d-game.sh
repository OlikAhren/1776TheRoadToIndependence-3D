#!/usr/bin/env bash
# One-shot publish for the 3D game ("1776: The Road to Independence - 3D").
#
#   tools/release-3d-game.sh [commit message]
#
# Does the whole publish in a single pass:
#   1. builds the Vite/Three.js app in game/
#   2. commits + pushes the repo (main -> GitHub Actions -> GitHub Pages)
#   3. waits for GitHub Pages and verifies the live bundle
#   4. boots the live page in a real browser and checks the scene renders
#
# One commit + one push per batch of work. No separate mirror repo, no second copy
# of the source tree: this repository is the source of truth and Pages builds from it.
set -euo pipefail

REPO="/data/games/1776TheRoadToIndependence-3D"
MSG="${1:-Publish 3D game build}"
LIVE="https://olikahren.github.io/1776TheRoadToIndependence-3D/"

export GIT_SSH_COMMAND="ssh -F /dev/null -i ~/.ssh/id_ed25519_github_declaration -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

step() { printf '\n=== %s ===\n' "$1"; }

step "build"
cd "$REPO/game"
npm run build

step "commit + push"
cd "$REPO"
git add -A
if git diff --cached --quiet; then
  echo "no changes to publish"
else
  git commit -q -m "$MSG"
fi
git push -q origin main

step "check the Pages source is set to GitHub Actions"
# configure-pages@v5 fails the workflow when the repository setting still points at a
# branch. The deploy key cannot change repo settings, so this has to be done in the UI:
#   https://github.com/OlikAhren/1776TheRoadToIndependence-3D/settings/pages
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$LIVE" || true)
if [ "$CODE" != "200" ]; then
  echo "WARNING: $LIVE returns HTTP $CODE - the Pages source is probably not set to"
  echo "         'GitHub Actions' yet. Set it at:"
  echo "         https://github.com/OlikAhren/1776TheRoadToIndependence-3D/settings/pages"
  echo "         then re-run this script (or the workflow) to publish."
fi

step "verify the live site"
BUNDLE=$(grep -o 'index-[A-Za-z0-9_-]*\.js' "$REPO/game/dist/index.html" | head -1)
OK=0
for i in $(seq 1 18); do
  sleep 10
  LIVE_BUNDLE=$(curl -s "$LIVE" | grep -o 'index-[A-Za-z0-9_-]*\.js' | head -1 || true)
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$LIVE/assets/$BUNDLE" || true)
  echo "  live bundle: ${LIVE_BUNDLE:-none}  (want $BUNDLE, http $CODE)"
  if [ "$LIVE_BUNDLE" = "$BUNDLE" ] && [ "$CODE" = "200" ]; then OK=1; break; fi
done
[ "$OK" = "1" ] || { echo "LIVE VERIFY FAILED (bundle $BUNDLE never appeared)"; exit 1; }
echo
echo "published $BUNDLE -> $LIVE"

step "boot the live game in a browser"
node "$REPO/tools/verify-live.mjs" "$LIVE" || { echo "the live page does not work"; exit 1; }
echo
echo "published $BUNDLE -> $LIVE"
