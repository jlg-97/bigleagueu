# The hosted zone Route 53 created automatically when the domain was registered.
data "aws_route53_zone" "site" {
  name         = var.domain_name
  private_zone = false
}

# ---------- Free HTTPS certificate for bigleagueu.com and www.bigleagueu.com ----------
resource "aws_acm_certificate" "site" {
  provider                  = aws.us_east_1
  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# AWS proves we own the domain by checking these DNS records.
resource "aws_route53_record" "cert_validation" {
  for_each = {
    for o in aws_acm_certificate.site.domain_validation_options : o.domain_name => {
      name   = o.resource_record_name
      type   = o.resource_record_type
      record = o.resource_record_value
    }
  }

  zone_id         = data.aws_route53_zone.site.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "site" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for r in aws_route53_record.cert_validation : r.fqdn]
}

# ---------- Point bigleagueu.com and www at CloudFront ----------
resource "aws_route53_record" "site" {
  for_each = toset(flatten([
    for host in [var.domain_name, "www.${var.domain_name}"] : [for type in ["A", "AAAA"] : "${host}|${type}"]
  ]))

  zone_id = data.aws_route53_zone.site.zone_id
  name    = split("|", each.value)[0]
  type    = split("|", each.value)[1]

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

# ---------- Send www.bigleagueu.com visitors to bigleagueu.com ----------
resource "aws_cloudfront_function" "www_redirect" {
  name    = "${var.project}-www-redirect"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = <<-JS
    // Paths people type or share without the "#", sent to the matching tab.
    var ROUTES = {
      '/stats': 'stats', '/compare': 'compare', '/u': 'u', '/position-u': 'u', '/leaders': 'u', '/leaderboard': 'u',
      '/about': 'about', '/faq': 'about', '/terms': 'terms', '/privacy': 'privacy'
    };
    // Any other one-word address (/wru, /ohio-state, /schools) is a plain-HTML page for search engines, stored as
    // <name>/index.html (scripts/build_seo_pages.py and build_school_pages.py). One that doesn't exist gets the 404 page.
    var PAGE = /^\/[a-z0-9-]+$/;

    function handler(event) {
      var host = event.request.headers.host.value;
      if (host.startsWith('www.')) {
        return {
          statusCode: 301,
          statusDescription: 'Moved Permanently',
          headers: { location: { value: 'https://${var.domain_name}' + event.request.uri } }
        };
      }
      var path = event.request.uri.toLowerCase().replace(/\/+$/, '');
      if (ROUTES[path]) {
        return {
          statusCode: 302,
          statusDescription: 'Found',
          headers: { location: { value: 'https://${var.domain_name}/#/' + ROUTES[path] } }
        };
      }
      if (PAGE.test(path)) event.request.uri = path + '/index.html';
      return event.request;
    }
  JS
}
