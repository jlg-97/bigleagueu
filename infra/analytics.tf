# Cookie-free usage counts and the Monday report.
#
#  browser --(GET/POST /api/p?t=view&p=compare)--> CloudFront --> CloudFront Function answers 204 (no origin call)
#                                                       |
#                                     standard access logs (every request) --> S3 logs bucket (deleted after 30 days)
#                                                                                    |
#  EventBridge Scheduler, Mondays 8am PT --> report Lambda reads last week's logs --> SES email to analytics@
#
# Cost at this traffic: about $0 (logs are a few MB; Lambda, Scheduler and the function stay in the free tier or
# cost fractions of a cent; SES is $0.16 per 1,000 emails).

locals {
  report_to   = "analytics@${var.domain_name}"
  report_from = "Big League U reports <reports@${var.domain_name}>"
}

# --- Logs bucket --------------------------------------------------------------------------------------------------
# CloudFront's standard logs write with bucket ACLs, so this bucket keeps ACLs on (owner-preferred) and grants
# CloudFront's log delivery account write access. It is private and blocks all public access.
data "aws_canonical_user_id" "me" {}

resource "aws_s3_bucket" "logs" {
  bucket = "${var.project}-logs-${data.aws_caller_identity.me.account_id}"
}

resource "aws_s3_bucket_ownership_controls" "logs" {
  bucket = aws_s3_bucket.logs.id
  rule {
    object_ownership = "BucketOwnerPreferred"
  }
}

resource "aws_s3_bucket_acl" "logs" {
  bucket     = aws_s3_bucket.logs.id
  depends_on = [aws_s3_bucket_ownership_controls.logs]

  access_control_policy {
    owner {
      id = data.aws_canonical_user_id.me.id
    }
    grant {
      grantee {
        id   = data.aws_canonical_user_id.me.id
        type = "CanonicalUser"
      }
      permission = "FULL_CONTROL"
    }
    grant {
      # CloudFront log delivery (awslogsdelivery), the same ID in every AWS account
      grantee {
        id   = "c4c1ede66af53448b93c283ce9448c4ba468c9432aa01d700d3878632f77d2d0"
        type = "CanonicalUser"
      }
      permission = "FULL_CONTROL"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "logs" {
  bucket                  = aws_s3_bucket.logs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Raw logs hold IP addresses, so they are deleted after 30 days (the Privacy Policy says so).
resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id
  rule {
    id     = "expire-raw-logs"
    status = "Enabled"
    filter {
      prefix = ""
    }
    expiration {
      days = 30
    }
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# --- The counting endpoint ---------------------------------------------------------------------------------------
# /api/* never reaches S3: this function answers right at the edge. The log line is the count.
resource "aws_cloudfront_function" "ping" {
  name    = "${var.project}-ping"
  runtime = "cloudfront-js-2.0"
  comment = "Answers usage-count pings with an empty 204"
  publish = true
  code    = <<-EOT
    function handler(event) {
      return {
        statusCode: 204,
        statusDescription: 'No Content',
        headers: { 'cache-control': { value: 'no-store' } }
      };
    }
  EOT
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

# HSTS and a few standard safety headers for every page and file.
resource "aws_cloudfront_response_headers_policy" "security" {
  name    = "${var.project}-security"
  comment = "HSTS and basic security headers"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000 # one year: browsers always use https for this site
      include_subdomains         = true
      preload                    = false
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "SAMEORIGIN"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }
}

# --- Monday report -----------------------------------------------------------------------------------------------
data "archive_file" "report" {
  type        = "zip"
  source_file = "${path.module}/lambda/report.py"
  output_path = "${path.module}/.build/report.zip"
}

data "aws_iam_policy_document" "report" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.logs.arn]
  }
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.logs.arn}/cloudfront/*"]
  }
  statement {
    actions   = ["ses:SendEmail"]
    resources = ["*"] # limited below to our own From address
    condition {
      test     = "StringLike"
      variable = "ses:FromAddress"
      values   = ["reports@${var.domain_name}"]
    }
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.report.arn}:*"]
  }
}

resource "aws_iam_role" "report" {
  name               = "${var.project}-report"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

resource "aws_iam_role_policy" "report" {
  name   = "report"
  role   = aws_iam_role.report.id
  policy = data.aws_iam_policy_document.report.json
}

resource "aws_cloudwatch_log_group" "report" {
  name              = "/aws/lambda/${var.project}-report"
  retention_in_days = 14
}

resource "aws_lambda_function" "report" {
  function_name    = "${var.project}-report"
  role             = aws_iam_role.report.arn
  runtime          = "python3.13"
  handler          = "report.handler"
  filename         = data.archive_file.report.output_path
  source_code_hash = data.archive_file.report.output_base64sha256
  timeout          = 120
  memory_size      = 512

  environment {
    variables = {
      LOG_BUCKET      = aws_s3_bucket.logs.bucket
      LOG_PREFIX      = "cloudfront/"
      DISTRIBUTION_ID = aws_cloudfront_distribution.site.id
      REPORT_TO       = local.report_to
      REPORT_FROM     = local.report_from
      SITE_HOST       = var.domain_name
    }
  }

  depends_on = [aws_cloudwatch_log_group.report]
}

resource "aws_scheduler_schedule" "report" {
  name                         = "${var.project}-weekly-report"
  schedule_expression          = "cron(0 8 ? * MON *)" # Mondays 8am, covering Monday to Sunday of last week
  schedule_expression_timezone = "America/Los_Angeles"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.report.arn
    role_arn = aws_iam_role.scheduler.arn
  }
}

output "logs_bucket" {
  value = aws_s3_bucket.logs.bucket
}

output "report_function" {
  value = aws_lambda_function.report.function_name
}
