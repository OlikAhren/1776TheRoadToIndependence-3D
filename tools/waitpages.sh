#!/usr/bin/env bash
# Wait for a GitHub Pages deployment to publish a given bundle, then check the live assets.
# Usage: waitpages.sh <pages-path> <expected-index-bundle> [expected-scene-bundle]
# Polls every 15s instead of sleeping a fixed amount, so it returns as soon as Pages is live.
set -u
path="${1:-}"
want_index="${2:-}"
want_scene="${3:-}"
base="https://olikahren.github.io/${path}"
for i in $(seq 1 40); do
  html=$(curl -s --max-time 20 "$base/?cb=$RANDOM")
  got=$(printf '%s' "$html" | grep -oE 'assets/[^"]+\.js' | head -1 | sed 's|assets/||')
  if [ -n "$want_index" ] && [ "$got" != "$want_index" ]; then
    sleep 15; continue
  fi
  idx_code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$base/assets/$got")
  scene_code="-"
  if [ -n "$want_scene" ]; then
    scene_code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$base/assets/$want_scene")
  fi
  echo "index=$got http=$idx_code scene=$want_scene http=$scene_code"
  exit 0
done
echo "TIMEOUT waiting for $want_index at $base"
exit 1
