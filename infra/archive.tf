# Private archive for one-time source downloads (e.g. the Wikipedia pages behind the pre-1999 stats).
# Not served by CloudFront. A few MB, so well under $0.01/month.
resource "aws_s3_bucket" "archive" {
  bucket = "${var.project}-archive-${data.aws_caller_identity.me.account_id}"
}

resource "aws_s3_bucket_public_access_block" "archive" {
  bucket                  = aws_s3_bucket.archive.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "archive" {
  bucket = aws_s3_bucket.archive.id
  versioning_configuration {
    status = "Enabled"
  }
}

output "archive_bucket" {
  value = aws_s3_bucket.archive.bucket
}
