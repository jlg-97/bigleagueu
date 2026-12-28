# AWS EventBridge Scheduler starts the GitHub Actions refresh on time.
# GitHub's own cron is best-effort and can skip runs, so AWS is the clock and GitHub does the work.
# Times are Pacific. Runs check nflverse and only rebuild when it has new data.

locals {
  refresh_schedules = {
    nightly  = "cron(0 1 * * ? *)"            # 1:00am every day
    saturday = "cron(0,30 9-23 ? * SAT *)"    # Saturday 9:00am to 11:30pm, every 30 min
    sunday   = "cron(0,30 9-23 ? * SUN *)"    # Sunday 9:00am to 11:30pm
    monday   = "cron(0,30 17-23 ? * MON *)"   # Monday 5:00pm to 11:30pm
    thursday = "cron(0,30 17-23 ? * THU *)"   # Thursday 5:00pm to 11:30pm
  }
}

# The GitHub token lives here, encrypted. Terraform creates a placeholder;
# you set the real value once with the AWS CLI, so it never touches Terraform state or git.
resource "aws_ssm_parameter" "github_token" {
  name  = "/${var.project}/github-dispatch-token"
  type  = "SecureString"
  value = "set-me"

  lifecycle {
    ignore_changes = [value]
  }
}

data "archive_file" "dispatcher" {
  type        = "zip"
  source_file = "${path.module}/lambda/dispatcher.py"
  output_path = "${path.module}/.build/dispatcher.zip"
}

resource "aws_iam_role" "dispatcher" {
  name               = "${var.project}-dispatcher"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

data "aws_iam_policy_document" "dispatcher" {
  statement {
    actions   = ["ssm:GetParameter"]
    resources = [aws_ssm_parameter.github_token.arn]
  }
  statement {
    actions   = ["kms:Decrypt"]
    resources = ["*"]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["ssm.${var.region}.amazonaws.com"]
    }
  }
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alerts.arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.dispatcher.arn}:*"]
  }
}

resource "aws_iam_role_policy" "dispatcher" {
  name   = "dispatcher"
  role   = aws_iam_role.dispatcher.id
  policy = data.aws_iam_policy_document.dispatcher.json
}

resource "aws_cloudwatch_log_group" "dispatcher" {
  name              = "/aws/lambda/${var.project}-dispatcher"
  retention_in_days = 14
}

resource "aws_lambda_function" "dispatcher" {
  function_name    = "${var.project}-dispatcher"
  role             = aws_iam_role.dispatcher.arn
  runtime          = "python3.13"
  handler          = "dispatcher.handler"
  filename         = data.archive_file.dispatcher.output_path
  source_code_hash = data.archive_file.dispatcher.output_base64sha256
  timeout          = 30
  memory_size      = 128

  environment {
    variables = {
      GITHUB_REPO   = "${var.github_owner}/${var.github_repo_name}"
      WORKFLOW_FILE = "refresh.yml"
      TOKEN_PARAM   = aws_ssm_parameter.github_token.name
      TOPIC_ARN     = aws_sns_topic.alerts.arn
    }
  }

  depends_on = [aws_cloudwatch_log_group.dispatcher]
}

resource "aws_scheduler_schedule" "refresh" {
  for_each = local.refresh_schedules

  name                         = "${var.project}-refresh-${each.key}"
  schedule_expression          = each.value
  schedule_expression_timezone = "America/Los_Angeles"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.dispatcher.arn
    role_arn = aws_iam_role.scheduler.arn

    retry_policy {
      maximum_retry_attempts = 0 # the next run is at most 30 minutes away
    }
  }
}

output "dispatcher_function" {
  value = aws_lambda_function.dispatcher.function_name
}
