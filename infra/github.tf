# Lets GitHub Actions deploy the site by signing in to AWS with a short-lived token (OIDC).
# No AWS keys are stored in GitHub.

variable "github_owner" {
  type    = string
  default = "jlg-97"
}

variable "github_repo_name" {
  type    = string
  default = "bigleagueu"
}

# GitHub's numeric IDs never change, even if a repo is renamed or deleted and its name reused.
# Look them up with: gh api repos/jlg-97/bigleagueu --jq '.owner.id, .id'
variable "github_owner_id" {
  type    = string
  default = "267272928"
}

variable "github_repo_id" {
  type    = string
  default = "1506016609"
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "github_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Only workflows running on the main branch of this repo.
    # Newer repos send the ID-pinned format; the classic one is kept as a fallback.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:${var.github_owner}@${var.github_owner_id}/${var.github_repo_name}@${var.github_repo_id}:ref:refs/heads/main",
        "repo:${var.github_owner}/${var.github_repo_name}:ref:refs/heads/main",
      ]
    }
  }
}

resource "aws_iam_role" "github_deploy" {
  name               = "${var.project}-github-deploy"
  assume_role_policy = data.aws_iam_policy_document.github_trust.json
}

# Least privilege: read/write the site bucket and clear the CloudFront cache. Nothing else.
data "aws_iam_policy_document" "github_deploy" {
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.site.arn]
  }
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]
  }
  statement {
    actions   = ["cloudfront:CreateInvalidation"]
    resources = [aws_cloudfront_distribution.site.arn]
  }
}

resource "aws_iam_role_policy" "github_deploy" {
  name   = "deploy-site"
  role   = aws_iam_role.github_deploy.id
  policy = data.aws_iam_policy_document.github_deploy.json
}

output "github_actions_role_arn" {
  value = aws_iam_role.github_deploy.arn
}
