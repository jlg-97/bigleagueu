#!/usr/bin/env bash
# Build the website and upload it to S3, then tell CloudFront to serve the new version.
# Run from the repo root: ./scripts/deploy_site.sh
#
# Order matters so nobody sees a broken page mid-deploy:
#   1. new hashed files (JS, CSS, engine) go up first; old ones stay, so pages already open keep working
#   2. data files
#   3. the page itself, which switches visitors to the new files
#   4. CloudFront invalidation
#   5. hashed files from older deploys are removed only once they are 7 days old
set -euo pipefail
shopt -s nullglob   # a folder with no .wasm files is fine

# GitHub Actions passes these in; on your Mac they come from Terraform.
BUCKET=${SITE_BUCKET:-$(terraform -chdir=infra output -raw site_bucket)}
DIST=${DISTRIBUTION_ID:-$(terraform -chdir=infra output -raw distribution_id)}
YEAR="public, max-age=31536000, immutable"

(cd web && npm run build)
# Plain-HTML pages for search engines (/wru and friends), the sitemap and the home page's text summary.
python3 scripts/build_seo_pages.py --data data/site --dist web/dist
# One page per school (/ohio-state) and the list of them (/schools).
python3 scripts/build_school_pages.py --data data/site --dist web/dist

# 1a. Big .wasm files (the DuckDB engine and its Parquet extension) are stored brotli-compressed, because
#     CloudFront won't compress files over 10 MB. Their names never change content, so each is compressed
#     and uploaded only once.
upload_wasm() { # local file, S3 key
  if aws s3api head-object --bucket "$BUCKET" --key "$2" >/dev/null 2>&1; then return; fi
  node web/scripts/compress.mjs "$1"
  aws s3 cp "$1" "s3://$BUCKET/$2" --only-show-errors \
    --content-type application/wasm --content-encoding br --cache-control "$YEAR"
}
for f in web/dist/assets/*.wasm; do upload_wasm "$f" "assets/$(basename "$f")"; done
while IFS= read -r f; do upload_wasm "$f" "${f#web/dist/}"; done < <(find web/dist/duckdb-ext -name '*.wasm' 2>/dev/null)

# 1b. Other hashed files: never deleted here (see step 5).
aws s3 sync web/dist/assets "s3://$BUCKET/assets" --exclude "*.wasm" --size-only --cache-control "$YEAR"

# 2. Data files: browsers always re-check; CloudFront keeps a copy for up to 5 minutes.
aws s3 sync web/dist/data "s3://$BUCKET/data" --delete --cache-control "public, max-age=0, s-maxage=300, must-revalidate"

# 3. The page and root files (404 page, robots.txt, icons): re-checked after a minute.
aws s3 sync web/dist "s3://$BUCKET" --delete \
  --exclude "assets/*" --exclude "data/*" --exclude "duckdb-ext/*" --cache-control "public, max-age=60"

# 4. Serve the new version.
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query 'Invalidation.Id' --output text

# 5. Remove hashed files that this build no longer uses, once they are a week old.
aws s3api list-objects-v2 --bucket "$BUCKET" --prefix assets/ --output json \
  | python3 -c '
import json, os, sys
from datetime import datetime, timedelta, timezone
keep = set(os.listdir("web/dist/assets"))
cutoff = datetime.now(timezone.utc) - timedelta(days=7)
for o in json.load(sys.stdin).get("Contents", []):
    name = o["Key"].split("/", 1)[1]
    if name not in keep and datetime.fromisoformat(o["LastModified"].replace("Z", "+00:00")) < cutoff:
        print(o["Key"])
' | while IFS= read -r key; do aws s3 rm "s3://$BUCKET/$key" --only-show-errors; echo "Removed old $key"; done

echo "Deployed. Live at: ${SITE_URL:-$(terraform -chdir=infra output -raw site_url)}"
