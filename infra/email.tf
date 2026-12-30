# Email for bigleagueu.com.
#
#  Receiving: ImprovMX (free) forwards contact@, support@, jose@, analytics@ (and a catch-all) to one Gmail.
#             Set the aliases in the ImprovMX dashboard; these MX records point the domain at ImprovMX.
#  Sending:   Amazon SES sends the Monday report, and Gmail's "Send mail as" sends replies as jose@ through
#             SES's SMTP endpoint, using the SMTP user below. About $0.16 per 1,000 emails.
#  Trust:     SPF (who may send), DKIM (signed by SES) and DMARC (policy) so mail lands in inboxes, not spam.

data "aws_region" "current" {}

# --- Receiving: ImprovMX ---------------------------------------------------------------------------------------------
resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "MX"
  ttl     = 3600
  records = ["10 mx1.improvmx.com", "20 mx2.improvmx.com"]
}

resource "aws_route53_record" "spf" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = var.domain_name
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=spf1 include:spf.improvmx.com include:amazonses.com ~all",
    # Proves to Google Search Console that we own the domain. Must stay in this same record.
    "google-site-verification=TFFTgazuv-DwXLXUjU-SG_XHlB5DCICXqlJSdfwFGRA",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "_dmarc.${var.domain_name}"
  type    = "TXT"
  ttl     = 3600
  records = ["v=DMARC1; p=none; adkim=r; aspf=r"]
}

# --- Sending: Amazon SES ---------------------------------------------------------------------------------------------
resource "aws_sesv2_email_identity" "domain" {
  email_identity = var.domain_name
}

# Easy DKIM: three CNAMEs prove SES may sign mail for the domain.
resource "aws_route53_record" "ses_dkim" {
  count   = 3
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}._domainkey.${var.domain_name}"
  type    = "CNAME"
  ttl     = 3600
  records = ["${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"]
}

# SMTP login for Gmail's "Send mail as". It can only send mail from @bigleagueu.com.
resource "aws_iam_user" "ses_smtp" {
  name = "${var.project}-ses-smtp"
}

resource "aws_iam_user_policy" "ses_smtp" {
  name = "send-as-domain"
  user = aws_iam_user.ses_smtp.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["ses:SendRawEmail", "ses:SendEmail"]
      Resource = "*"
      Condition = {
        StringLike = { "ses:FromAddress" = "*@${var.domain_name}" }
      }
    }]
  })
}

resource "aws_iam_access_key" "ses_smtp" {
  user = aws_iam_user.ses_smtp.name
}

output "smtp_server" {
  value = "email-smtp.${data.aws_region.current.region}.amazonaws.com (port 587, TLS)"
}

output "smtp_username" {
  value = aws_iam_access_key.ses_smtp.id
}

output "smtp_password" {
  value     = aws_iam_access_key.ses_smtp.ses_smtp_password_v4
  sensitive = true
}
