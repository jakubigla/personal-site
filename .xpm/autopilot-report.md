# Autopilot run report

Run `20261130T192840Z` - done.

Brief:

## Tickets

| Ticket | PR | Evidence | State |
| --- | --- | --- | --- |
| PS-79 | #81 | [evidence](.xpm/evidence/PS-79/acs.md) | done |
| PS-83 | #84 | [evidence](.xpm/evidence/PS-83/acs.md) | done |

## Decisions the PO made

The PO answered no questions.

## PO touches

The PO touched nothing to keep the run going.

## Decisions made autonomously

### architect (7)

- Delta tree for RQ-001 (FR-025, NFR-015, NFR-033, NFR-036): every node pre-closed. Deploy runner topology: NFR-033 AC6/AC7 (elicitation 2026-11-30 Q1). Dependabot 7-day cooldown: NFR-036 (Q2). Denylist reads PR description and branch name as env data: NFR-015 AC7/AC8 (Q3), consistent with ADR-0013. Real deploy blocked by the CI-hardening ticket: FR-025 AC9 (Q4), consistent with ADR-0010. No ADR clash, no uncovered node; settled ADR-0001..0016 unchanged. (grill)
- One ADR written: ADR-0017 the deploy job always runs on a fresh GitHub-hosted runner (literal ubuntu-* label), never self-hosted or a variable/expression; enforced by repo:workflows. Cooldown and denylist inputs are NFR-level detail recorded in docs/architecture.md, no ADR. (5b)
- Capability Tags unchanged: RQ-001 adds no tag; ci-cd-oidc (EN-003) already covers the CI-hardening work. (5c)
- Needs table empty: foundation_gap reports no unreviewed FR; FR-025 keeps needs [ci-cd-oidc, aws-static-hosting, static-site-skeleton]. (6a)
- No new enabler: every tag already has a provider (gap empty); the new checks on NFR-033, NFR-036 and NFR-015 are change-ticket work filed by the tickets stage over scope.frs. (6b)
- Environments: foundation status step 'start', so lens 6 stays in the doc only; RQ-001 changes no environment. (6f)
- Threat model unchanged: the new attack paths (self-hosted runner persistence, PR description and branch name leaks, a hijacked dependency release) fall under T-1 and T-3, whose Becomes NFRs (NFR-033, NFR-015) now carry the RQ-001 checks; NFR-036 complements NFR-033. xpm security model check passes. (6e)

### tickets (6)

- refine backlog: no backlog store in this project, nothing to refine or close
- composition: one change ticket for the request's scope (FR-025 with NFR-015, NFR-033, NFR-036); no pending enablers
- fr-label and issue_keys writeback: yes
- link style: Blocked by:
- bundle 1: FR-025 - slice delivery/infra; adjusted: change ticket, its ACs are the request's new checks (NFR-033 AC6-7, NFR-036 AC1-4, NFR-015 AC7-8); constraints narrowed to NFR-015, NFR-025, NFR-033, NFR-036; FR-025 AC9 is met by planning (no deploy turn-on ticket exists yet; it must be filed blocked by this one)
- FR-025 writeback forced: the change ticket PS-79 joins its issue_keys; status stays done (the ticket adds checks on a shipped requirement)

### build (1)

- override of protected-paths:solo (pr=81 head=924db4825f7f960e8e5e2ad1d78fc6537f328fd2 ticket=PS-79) on solo-repo, review-pass-at, pr-ci-green: solo repo (github.mode = solo): .github/workflows/ci.yml are workflow, IaC or manifest paths; merged on a review pass and green CI at 924db48, no merge-review card (D4) (override:stage:build)

## Parked and reverted

- Revert: PS-83 (PR #84)

## Security audit

Security audit `20261201-000303-6495` (quick, autopilot) at `cf3d54d59266`: complete.

Checked 105 of 122 areas (69 carried from earlier runs). Confirmed: 7 (high 5, medium 1, low 1); waiting for the PO: 7; rejected by the verifier: 2; not verified: 0.

Confirmed:
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - A fork pull request that touches mise.toml makes github-config run on the self-hosted CI_RUNNER (no fork check there), and the job then runs a task the PR itself defines. A fork can also rewrite ci.yml:29 to drop its fork check, so unless GitHub's fork-PR approval gate stops the run, outside code executes on the developer's Mac. (proof `tests/test_security_fork_pr_on_self_hosted_runner_1d5874fa91db85c1.sh::test_fork_pr_never_reaches_self_hosted`; ticket PS-85)
- high retire-before-unlink-dns `docs/runbooks/hosting-first-apply.md:158` - Retirement step 6.2 deletes the old distribution and empties and deletes the old bucket before step 6.3 removes the old non-apex/www records that pointed at them. Any such record aimed at an S3 website or bucket endpoint dangles until step 6.3, and another AWS account could claim it by creating a bucket with the same name. (confirmed by the PO; ticket PS-87)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on pull_request from any fork that touches foundation/github/** or mise.toml. It selects the self-hosted CI_RUNNER (the site-mac developer machine) without the head.repo fork guard ci.yml uses. The fork's own mise.toml or policy scripts then run there, which defeats the repo's stated rule that fork code never reaches that runner. (proof `tests/test_security_fork_pr_on_self_hosted_runner_ee2bcc9157200a1c_2.sh`; ticket PS-75)
- high fork-pr-reaches-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on fromJSON(vars.CI_RUNNER) for any pull_request that touches mise.toml, with no check that the head repo is this repo. A fork PR's own mise.toml tasks and tools therefore run on the persistent self-hosted runner. That defeats the fork guard ci.yml:27-29 promises ('A PR from a fork never reaches the self-hosted runner'), and whatever the code leaves there feeds the next main web build that deploy publishes. (proof `tests/test_security_fork_pr_reaches_self_hosted_runner_6689b6a8ef86ecb1_2.sh::test_fork_pr_guard`; ticket PS-74)
- low hook-repo-mutable-tag `.pre-commit-config.yaml:6` - The pre-commit-hooks repo is pinned to the mutable git tag v6.0.0 rather than a commit SHA, and CI's repo:lint installs and runs it on the shared self-hosted runner on every PR and main push. Whoever can move that tag decides code that runs beside the release build. The repo SHA-pins every action but not this hook repo. (proof `tests/test_security_hook_repo_mutable_tag_bc953111e54a5aae_2.sh::test_remote_hook_repos_pinned_to_sha`; ticket PS-76)
- medium unlocked-transitive-tool-deps-on-self-hosted-runner `mise.toml:9` - mise.toml pins only the top-level checkov package. Every CI job using jdx/mise-action installs it on the self-hosted CI_RUNNER, so pipx resolves checkov's whole PyPI dependency tree fresh, with no lock, no hashes and no cooldown, and the repo's 'installs are locked' check covers npm only. A newly published dependency release therefore runs on the shared runner that also builds the 'site' artifact the deploy job publishes. (proof `tests/test_security_unlocked_transitive_tool_deps_on_self_hosted_runner_4761d971c826307b.sh::test_checkov_transitive_deps_are_locked`; ticket PS-88)
- high fork-guard-enforced-in-one-workflow-only `.github/workflows/github-config.yml:27` - ci.yml applies a fork guard before choosing the self-hosted CI_RUNNER, but github-config.yml picks fromJSON(vars.CI_RUNNER) for any pull_request touching mise.toml or foundation/github/** with no head-repo check, and the workflow gate (check-workflow-security.py, which says it checks every workflow file) has no runner rule for non-deploy jobs, so the fork's own mise.toml github:check task runs on the owner's self-hosted site-mac runner. (proof `tests/test_security_fork_guard_enforced_in_one_workflow_only_3c32d9e973e6fe2f.sh`; ticket PS-86)

Waiting for the PO:
- unlocked-transitive-tool-deps-on-shared-runner `mise.toml:9` - Is the self-hosted runner that CI_RUNNER names ephemeral, meaning a fresh machine for every job? If it is, the infra job's install cannot reach the web job. (card security-20261201T001308Z-19ed74)
- persistent-runner-poisons-deploy-build `.github/workflows/ci.yml:29` - Is the self-hosted runner that vars.CI_RUNNER names set to a persistent machine whose home directory (mise tools, pre-commit environments, Playwright Chromium, npm cache) survives between pull-request runs and main-push runs, rather than a fresh ephemeral runner for each job? (card security-20261201T001308Z-19ed74)
- release-built-on-runner-shared-with-unreviewed-pr-code `.github/workflows/ci.yml:29` - Does the self-hosted runner that CI_RUNNER names keep state between jobs (home directory, mise installs, caches, background processes), and do Dependabot PR jobs run on it? (card security-20261201T001308Z-19ed74)
- unreviewed-pr-state-reaches-release-build `.github/workflows/ci.yml:29` - Is the self-hosted runner named by CI_RUNNER (site-mac) persistent, so that its mise installs, Playwright browsers and home directory survive from a same-repo PR job to the next main-push web job? (card security-20261201T001308Z-19ed74)
- pr-job-state-feeds-release-render `.github/workflows/ci.yml:62` - Whether the self-hosted runner named by CI_RUNNER keeps its home directory (~/.cache/ms-playwright, mise installs) between a PR job and a later main-push job, rather than starting each job clean. (card security-20261201T001308Z-19ed74)
- promoted-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Whether the repo's fork PR approval policy is still first_time_contributors, rather than all_external_contributors, while CI_RUNNER points at the persistent self-hosted Mac. (card security-20261201T001308Z-19ed74)
- release-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Whether a fork pull request from an outside contributor who has contributed before can still run workflows on this repo's self-hosted runner without the owner approving that run (RAID D-004 recorded approval_policy=first_time_contributors as open). (card security-20261201T001308Z-19ed74)

Not covered (a run never claims completeness):
- infra/request-framing-and-desynchronization: out_of_scope - No component in this repo parses or forwards request framing; edge-to-origin framing is entirely AWS-managed CloudFront to S3.
- infra/cache-deception-and-private-response-caching: out_of_scope - No private or identity-dependent responses exist; all content is public static files.
- infra/ordinary-csrf: out_of_scope - No cookie-authenticated or state-changing HTTP endpoint exists in this component; it serves a static, GET/HEAD-only site.
- infra/session-fixation-and-invalidation: out_of_scope - No browser session or login flow exists in this component.
- infra/cookie-scope-and-transport: out_of_scope - No cookie is issued or consumed in this component.
- infra/saml-signed-object-and-assertion-binding: out_of_scope - infra has no SAML code of any kind. It is Terraform for S3, CloudFront, Budgets and one OIDC-federated IAM role.
- infra/mfa-enrollment-and-assurance-downgrade: out_of_scope - infra defines no MFA enrollment, factor management or user authentication.
- infra/step-up-binding-and-bypass: out_of_scope - infra has no step-up authentication or assurance-gated operations.
- infra/webauthn-and-passkey-verification: out_of_scope - infra has no WebAuthn or passkey code.
- infra/account-linking-and-identity-collision: out_of_scope - infra has no user accounts or account-linking flows.
- infra/password-reset-and-broader-recovery: out_of_scope - No password reset or account recovery code exists in the infra component; the static site has no user accounts.
- infra/api-key-scope-and-resource-binding: out_of_scope - No API keys are issued or checked in the infra component.
- infra/mtls-peer-and-application-identity-confusion: out_of_scope - No mTLS or client-certificate identity exists in the infra component.
- infra/poison-record-and-head-of-line-blocking: out_of_scope - No message, queue or record-processing code in this component; checked only that none exists.
- web/database-and-downstream-query-amplification: out_of_scope - No database, API or downstream query code exists in apps/web. The deployed site is static and has no request-time logic.
- web/quota-accounting-scope-and-reset-gaps: out_of_scope - No quota or rate accounting code exists: this is a statically generated site with no server-side runtime.
- web/poison-record-and-head-of-line-blocking: out_of_scope - No message, queue or record-processing code exists in apps/web.
- Anything outside the ledger: code outside its 5 component(s), and attack classes outside the selected guides (core, client-side, web-protocol-and-auth, cloud-and-deployment, supply-chain-and-release, resource-exhaustion-and-availability).

## Time

Seat-working time per day:

- 2026-11-30: 1.27 h
- 2026-12-01: 0.00 h

Wall time per phase:

- elicitation: 0.22 h
- decisions: 0.04 h
- architect: 0.15 h
- tickets: 0.21 h
- build: 3.92 h

## Run it locally

Copy and paste, from a clean clone of main:

```sh
mise run web:install
mise run web:e2e-install
mise run web:dev
```
