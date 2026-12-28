#!/usr/bin/env bash
# No new data, but we did check: update "Last checked" on the live site without a rebuild.
# Needs SITE_BUCKET and AWS credentials. Run from the repo root.
set -euo pipefail

now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
aws s3 cp "s3://$SITE_BUCKET/data/meta.json" /tmp/meta.json --only-show-errors
jq --arg now "$now" '.last_checked = $now' /tmp/meta.json > /tmp/meta.new.json
aws s3 cp /tmp/meta.new.json "s3://$SITE_BUCKET/data/meta.json" --only-show-errors \
  --content-type application/json \
  --cache-control "public, max-age=0, s-maxage=300, must-revalidate"
echo "Last checked set to $now"
