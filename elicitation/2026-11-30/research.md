# Elicitation research

## Queries

- `GitHub Actions OIDC id-token isolate deploy job self-hosted runner` - sent
- `Dependabot cooldown default-days configuration` - sent
- `GitHub Actions pull request body branch name script injection untrusted input` - sent
- `self-hosted runner security persistence between jobs public repository` - sent
- `Dependabot cooldown supported ecosystems terraform pre-commit github-actions` - sent
- `npm supply chain attack CI token exfiltration 2025` - sent
- `GitHub Actions deployment environment protection OIDC subject claim` - sent
- `GitHub Actions pull_request edited event body change rerun checks` - sent
- `GitHub squash merge commit message default pull request title and description setting` - sent

## Findings

- Only a job that declares id-token: write can request the OIDC token, and the token carries a runner_environment claim (github-hosted or self-hosted), so the cloud role's trust policy can refuse tokens minted on a self-hosted runner as a second line behind the workflow file ([OpenID Connect reference](https://docs.github.com/en/actions/reference/security/oidc))
- When a job references a deployment environment, the token's subject becomes repo:OWNER/REPO:environment:NAME; pinning the trust policy to that subject, plus environment branch rules, stops any other job or branch from assuming the deploy role ([OpenID Connect reference](https://docs.github.com/en/actions/reference/security/oidc))
- A non-ephemeral self-hosted runner keeps files, caches and processes between jobs, so a package that ran in one job can tamper with a later job on the same machine; guidance is ephemeral runners or GitHub-hosted runners for public repositories ([Self-hosted runner rule](https://docs.datadoghq.com/security/code_security/iac_security/iac_rules/cicd-github-self-hosted-runner/))
- Red-team reports show a workflow job on a persistent self-hosted runner used for persistence, privilege escalation and lateral movement ([Self-hosted runners as backdoors](https://www.praetorian.com/blog/self-hosted-github-runners-are-backdoors/))
- The 2025 npm worm campaigns ran from install hooks and harvested CI variables, GitHub tokens and cloud credentials from the build machine; the advised defence is to keep publishing and deploy credentials away from dependency installation ([Second wave of an npm worm, 2025](https://blog.checkpoint.com/research/shai-hulud-2-0-inside-the-second-coming-the-most-aggressive-npm-supply-chain-attack-of-2025/))
- Dependabot now applies a 3-day cooldown by default to version updates; a 7-day window needs an explicit cooldown block per updates entry, and security updates are exempt and still open at once ([Default package cooldown changelog](https://github.blog/changelog/2026-07-14-dependabot-version-updates-introduce-default-package-cooldown/))
- The cooldown key is set per updates entry, not once per file: every ecosystem supports default-days, but github-actions, terraform and pre-commit support only default-days, while npm also takes semver-major/minor/patch-days and include/exclude lists ([Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference))
- Some IaC scanners already flag any updates entry without cooldown.default-days of at least 7, which gives a ready check for "every ecosystem" ([Dependabot cooldown rule](https://docs.datadoghq.com/security/code_security/iac_security/iac_rules/cicd/github/dependabot_cooldown/))
- The PR body and the branch name are attacker-controlled input; interpolating them with an expression straight into a run step allows script injection, so they should reach a script only through environment variables and be read as data ([Script injections](https://docs.github.com/en/enterprise-server@3.20/actions/concepts/security/script-injections))
- Branch names cannot hold spaces or colons but can still carry shell metacharacters, so a branch-name check must quote the value and never evaluate it ([Untrusted input in workflows](https://securitylab.github.com/research/github-actions-untrusted-input))
- The edited activity type fires on a title or description change, but runs are not created for edited events caused by the workflow token, so a description written by automation with that token would not re-run the check ([Trigger a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow))
- The repository's squash commit message format decides whether the PR description lands in main's history; with the title-and-description format a name in the body becomes permanent, so the body check matters most when that format is in use ([Configuring commit squashing](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/configuring-commit-squashing-for-pull-requests))

## NFR checklist

| Area | Result | Ref |
|---|---|---|
| security | gap | NFR-033 does not name a separate runner for the deploy job as an AC; no NFR sets a dependency release cooldown |
| privacy-and-compliance | gap | NFR-015 AC5 check scope does not name the PR description or the branch name |
| performance | likely-n/a | the request changes CI only, not what visitors load |
| availability-and-recovery | likely-n/a | runner choice does not change site uptime; rollback stays NFR-030 |
| scalability | likely-n/a | a personal static site; CI hardening adds no load |
| data-retention-and-backup | likely-n/a | no stored data is touched |
| observability | likely-n/a | deploy-failure alerts already sit in NFR-032; the request adds none |
| accessibility | likely-n/a | no user-facing change |
| internationalisation | likely-n/a | no user-facing change |
| maintainability | likely-n/a | the cooldown only delays non-security updates by days; update tooling already exists |
| portability-and-deployment | covered | NFR-021 |
| cost | likely-n/a | GitHub-hosted runners are free for public repositories |
