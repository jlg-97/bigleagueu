#!/usr/bin/env bash
# Build the website and upload it to S3, then tell CloudFront to serve the new version.
# Run from the repo root: ./scripts/deploy_site.sh
set -euo pipefail

# GitHub Actions passes these in; on your Mac they come from Terraform.
BUCKET=${SITE_BUCKET:-$(terraform -chdir=infra output -raw site_bucket)}
DIST=${DISTRIBUTION_ID:-$(terraform -chdir=infra output -raw distribution_id)}

(cd web && npm run build)

# Hashed asset files never change, so browsers can keep them for a year.
aws s3 sync web/dist/assets "s3://$BUCKET/assets" --delete --cache-control "public, max-age=31536000, immutable"
# Data files: browsers always re-check; CloudFront keeps a copy for up to 5 minutes.
aws s3 sync web/dist/data "s3://$BUCKET/data" --delete --cache-control "public, max-age=0, s-maxage=300, must-revalidate"
# The page itself: re-checked after a minute.
aws s3 sync web/dist "s3://$BUCKET" --delete --exclude "assets/*" --exclude "data/*" --cache-control "public, max-age=60"

aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query 'Invalidation.Id' --output text
echo "Deployed. Live at: ${SITE_URL:-$(terraform -chdir=infra output -raw site_url)}"
