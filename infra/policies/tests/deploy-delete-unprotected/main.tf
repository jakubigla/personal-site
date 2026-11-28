# Delete on the whole site bucket with nothing protecting the hashed assets (ADR-0011).
resource "aws_iam_role_policy" "deploy" {
  name = "fixture-deploy"
  role = "fixture-deploy"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = "s3:DeleteObject", Resource = "arn:aws:s3:::site-bucket/*" },
    ]
  })
}
