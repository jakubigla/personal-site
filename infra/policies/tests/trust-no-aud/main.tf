# The right subject and no audience condition at all.
resource "aws_iam_role" "deploy" {
  name = "fixture-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {

          "token.actions.githubusercontent.com:sub" = "repo:jakubigla@204480/personal-site@1474254794:ref:refs/heads/main"
        }
      }
    }]
  })
}
