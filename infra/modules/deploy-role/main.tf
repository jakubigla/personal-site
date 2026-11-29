terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.74"
    }
  }
}

variable "role_name" {
  description = "Name of the one role CI assumes"
  type        = string
  default     = "site-deploy"
}

variable "bucket_arn" {
  description = "ARN of the site bucket the role may write"
  type        = string
}

variable "distribution_arn" {
  description = "ARN of the distribution the role may invalidate"
  type        = string
}

locals {
  issuer = "token.actions.githubusercontent.com"
  # Written out, not passed in: the module then states the one subject it trusts, so the policy
  # check proves it on the module alone, and trusting another repository is a change to this line.
  subject = "repo:jakubigla@204480/personal-site@1474254794:ref:refs/heads/main"
}

# GitHub's OIDC provider already exists in the account, owned elsewhere. This module only reads
# it: it never creates, imports or changes it.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://${local.issuer}"
}

# The subject claim of a push to main is exactly this string. The repository issues immutable
# subjects (owner and repository ids after the names: a re-created or renamed repository gets a
# new id, so it is never trusted by accident). A pull request's ends :pull_request, a fork's names
# the fork, another branch's names its ref, so an exact match on it rejects them all; StringLike
# or a wildcard would not.
resource "aws_iam_role" "deploy" {
  name                 = var.role_name
  max_session_duration = 3600
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = data.aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "${local.issuer}:aud" = "sts.amazonaws.com"
          "${local.issuer}:sub" = local.subject
        }
      }
    }]
  })
}

# Writing objects, pruning stale pages and invalidating one distribution is all a deploy does.
# ADR-0011: stale non-hashed files go, content-hashed assets never do. The Deny below makes that
# a property of the role, not only of the sync command: it wins over the Allow on the same bucket.
resource "aws_iam_role_policy" "deploy" {
  name = "site-deploy"
  role = aws_iam_role.deploy.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListSiteBucket"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = var.bucket_arn
      },
      {
        Sid      = "WriteSiteObjects"
        Effect   = "Allow"
        Action   = "s3:PutObject"
        Resource = "${var.bucket_arn}/*"
      },
      {
        Sid      = "PruneStaleSiteObjects"
        Effect   = "Allow"
        Action   = "s3:DeleteObject"
        Resource = "${var.bucket_arn}/*"
      },
      {
        Sid      = "NeverDeleteHashedAssets"
        Effect   = "Deny"
        Action   = "s3:DeleteObject"
        Resource = "${var.bucket_arn}/_astro/*"
      },
      {
        Sid      = "InvalidateSiteDistribution"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
        Resource = var.distribution_arn
      },
    ]
  })
}

output "role_arn" {
  description = "Value of the DEPLOY_ROLE_ARN repository variable"
  value       = aws_iam_role.deploy.arn
}
