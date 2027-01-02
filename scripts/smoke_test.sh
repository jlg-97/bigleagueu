#!/usr/bin/env bash
# After a deploy: check the live page loads and every script it points to exists.
# Retries for up to 5 minutes while CloudFront's invalidation finishes. Run from the repo root.
set -uo pipefail
URL=${SITE_URL:-https://bigleagueu.com}

for attempt in $(seq 1 10); do
  html=$(curl -fsS --max-time 20 -H 'Cache-Control: no-cache' "$URL/") || html=""
  scripts=$(printf '%s' "$html" | grep -oE 'src="\.?/?assets/[^"]+\.js"' | sed -E 's/^src="\.?\/?//; s/"$//')
  ok=1
  [ -n "$scripts" ] || ok=0
  for s in $scripts; do
    curl -fsS --max-time 20 -r 0-0 -o /dev/null "$URL/$s" || ok=0
  done
  curl -fsS --max-time 20 -o /dev/null "$URL/data/meta.json" || ok=0
  # A search page (/wru), served as plain HTML. Read it whole first: piping into `grep -q` can make curl
  # fail when grep stops reading early, which pipefail then counts as a broken page.
  wru=$(curl -fsS --max-time 20 "$URL/wru/index.html") || wru=""
  case "$wru" in *"is WRU"*) ;; *) echo "  /wru didn't load or has no verdict"; ok=0 ;; esac
  school=$(curl -fsS --max-time 20 "$URL/ohio-state/index.html") || school=""
  case "$school" in *"Ohio State players in the NFL"*) ;; *) echo "  The Ohio State page didn't load"; ok=0 ;; esac
  if [ "$ok" = 1 ]; then echo "Smoke test passed: page, scripts ($scripts), data and search pages load."; exit 0; fi
  echo "Attempt $attempt: not ready yet, retrying in 30s"
  sleep 30
done
echo "Smoke test FAILED: $URL or a file it needs did not load." >&2
exit 1
