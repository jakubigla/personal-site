# Runbook: switching the deploy job on

The deploy job in `.github/workflows/ci.yml` is skipped while the repository variable
`DEPLOY_ROLE_ARN` is unset. It assumes one role through GitHub's OIDC issuer and holds no key or
secret. The apply is attended (ADR-0010) and follows the hosting first apply
(`hosting-first-apply.md`), because the role is scoped to the bucket and distribution that apply
creates.

## 1. Apply

From `infra/environments/prod`, plan and apply as in the hosting runbook. The plan adds the
`site-deploy` role and its inline policy only. The account's GitHub OIDC provider
(`token.actions.githubusercontent.com`) belongs to another Terraform stack: the module reads it by
URL with a data source, so there is nothing to create or import. The plan must show no change to
the provider; if the lookup fails, the provider is missing from the account and that stack, not
this one, creates it.

## 2. Set the repository variables

Variables, not secrets: none of the three is sensitive.

```bash
cd infra/environments/prod
gh variable set DEPLOY_ROLE_ARN --body "$(terraform output -raw deploy_role_arn)"
gh variable set SITE_BUCKET     --body "$(terraform output -raw site_bucket)"
gh variable set DISTRIBUTION_ID --body "$(terraform output -raw distribution_id)"
```

Set `DEPLOY_ROLE_ARN` last: it is the switch.

## 3. Check

The next merge to main runs the deploy job: it uploads `_astro/` (hashed, immutable), then the
HTML (five minutes), then removes pages the release no longer has (never anything under
`_astro/`: the sync excludes it and the role is denied delete there), then invalidates and waits. The role trusts only the subject
`repo:jakubigla@204480/personal-site@1474254794:ref:refs/heads/main` (the repository's immutable subject form: `gh api repos/jakubigla/personal-site/actions/oidc/customization/sub` shows the prefix), so a pull request, a fork or another branch
cannot assume it. The job always runs on a GitHub-hosted runner, which ships the AWS CLI, and
never on the self-hosted one.
