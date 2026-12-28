variable "project" {
  description = "Short name used in resource names and the Project tag."
  type        = string
  default     = "bigleagueu"
}

variable "region" {
  type    = string
  default = "us-west-2"
}

variable "domain_name" {
  description = "The site's domain, registered in Route 53."
  type        = string
  default     = "bigleagueu.com"
}
