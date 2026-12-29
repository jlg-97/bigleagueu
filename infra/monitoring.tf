# Alerts: a watchdog that checks the live site twice a day, and a monthly AWS budget.
# Both email var.alert_email (set in terraform.tfvars, which is not committed).

variable "alert_email" {
  description = "Where alerts are sent. Set in terraform.tfvars."
  type        = string
}

variable "monthly_budget_usd" {
  type    = number
  default = 5
}

# --- Email topic ---------------------------------------------------------------
resource "aws_sns_topic" "alerts" {
  name = "${var.project}-alerts"
}

# AWS emails a confirmation link first; alerts only arrive after you click it.
resource "aws_sns_topic_subscription" "alerts_email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# --- Watchdog Lambda -----------------------------------------------------------
data "archive_file" "watchdog" {
  type        = "zip"
  source_file = "${path.module}/lambda/watchdog.py"
  output_path = "${path.module}/.build/watchdog.zip"
}

data "aws_iam_policy_document" "lambda_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "watchdog" {
  name               = "${var.project}-watchdog"
  assume_role_policy = data.aws_iam_policy_document.lambda_trust.json
}

data "aws_iam_policy_document" "watchdog" {
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alerts.arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.watchdog.arn}:*"]
  }
}

resource "aws_iam_role_policy" "watchdog" {
  name   = "watchdog"
  role   = aws_iam_role.watchdog.id
  policy = data.aws_iam_policy_document.watchdog.json
}

# Keep logs 14 days so they never pile up into a storage bill.
resource "aws_cloudwatch_log_group" "watchdog" {
  name              = "/aws/lambda/${var.project}-watchdog"
  retention_in_days = 14
}

resource "aws_lambda_function" "watchdog" {
  function_name    = "${var.project}-watchdog"
  role             = aws_iam_role.watchdog.arn
  runtime          = "python3.13"
  handler          = "watchdog.handler"
  filename         = data.archive_file.watchdog.output_path
  source_code_hash = data.archive_file.watchdog.output_base64sha256
  timeout          = 30
  memory_size      = 128

  environment {
    variables = {
      SITE_URL      = "https://${var.domain_name}"
      TOPIC_ARN     = aws_sns_topic.alerts.arn
      MAX_AGE_HOURS = "26"
    }
  }

  depends_on = [aws_cloudwatch_log_group.watchdog]
}

resource "aws_scheduler_schedule" "watchdog" {
  name                         = "${var.project}-watchdog"
  schedule_expression          = "cron(15 8,20 * * ? *)" # 8:15am and 8:15pm
  schedule_expression_timezone = "America/Los_Angeles"

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = aws_lambda_function.watchdog.arn
    role_arn = aws_iam_role.scheduler.arn
  }
}

data "aws_iam_policy_document" "scheduler_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "scheduler" {
  name               = "${var.project}-scheduler"
  assume_role_policy = data.aws_iam_policy_document.scheduler_trust.json
}

resource "aws_iam_role_policy" "scheduler" {
  name = "invoke-lambdas"
  role = aws_iam_role.scheduler.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "lambda:InvokeFunction"
      Resource = [aws_lambda_function.watchdog.arn, aws_lambda_function.dispatcher.arn, aws_lambda_function.report.arn]
    }]
  })
}

# --- Monthly budget ------------------------------------------------------------
resource "aws_budgets_budget" "monthly" {
  name         = "${var.project}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}

output "watchdog_function" {
  value = aws_lambda_function.watchdog.function_name
}

# Email if any of the site's Lambdas fail (the dispatcher that starts refreshes, the watchdog, the Monday
# report). Without these, a failing Lambda would just go quiet. Within CloudWatch's free tier of 10 alarms.
locals {
  watched_lambdas = {
    dispatcher = aws_lambda_function.dispatcher.function_name
    watchdog   = aws_lambda_function.watchdog.function_name
    report     = aws_lambda_function.report.function_name
  }
}

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  for_each            = local.watched_lambdas
  alarm_name          = "${var.project}-${each.key}-errors"
  alarm_description   = "The ${each.value} Lambda failed. Check its logs in CloudWatch."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = each.value }
  statistic           = "Sum"
  period              = 3600
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
