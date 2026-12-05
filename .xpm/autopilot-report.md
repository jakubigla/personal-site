# Autopilot run report

Run `20261204T180416Z` - done.

Brief:

## Tickets

| Ticket | PR | Evidence | State |
| --- | --- | --- | --- |
| PS-103 | #108 | [evidence](.xpm/evidence/PS-103/acs.md) | done |
| PS-104 | #109 | [evidence](.xpm/evidence/PS-104/acs.md) | done |
| PS-105 | #110 | [evidence](.xpm/evidence/PS-105/acs.md) | done |
| PS-106 | #112 | [evidence](.xpm/evidence/PS-106/acs.md) | done |
| PS-113 | none | none | aborted |

finished with 1 aborted tickets

- PS-113

## Decisions the PO made

- Q1: Expiry date per certification in the content file; the schema check fails any build once a listed date has passed - docs/adr/0019-certification-expiry-date-fails-the-build.md (Certification lapse enforcement)

## PO touches

The PO touched nothing to keep the run going.

## Decisions made autonomously

### architect (6)

- Delta tree for RQ-003: every node pre-closed. Certification expiry fails the build (ADR-0019, decisions Q1); issued badges are self-hosted repo files with no remote embed (NFR-027 AC5-AC7, FR-034 AC3); hero, proof strip, offer and speaking copy changes stay inside the content and sections modules (ADR-0003); no ADR clashes. Threat model unchanged: image metadata is T-4, remote embeds barred by NFR-027 AC6 and CSP (ADR-0004). EN-006 AC1 supersession is recorded in NFR-029 AC4 notes; EN-006 stays as is. Glossary gains Certification and Issued badge. (grill)
- No new ADR: ADR-0019 (decisions batch Q1) is the only new decision; architecture doc links it and records the expiry rule and badge storage in the domain model (5b)
- Capability tags unchanged: FR-034 needs only content-model, already provided by EN-001 (5c)
- Needs table: no FR unreviewed; FR-034 needs [content-model] kept (matches FR-012 and FR-013) (6a)
- Enabler set unchanged: every tag has a provider, no new EN; components web and infra unchanged (6b)
- Environments: foundation step start, lens 6 stays doc-only; nothing new to enforce (6f)

### tickets (7)

- composition: change-run scope FR-001, FR-004, FR-005, FR-008, FR-012, FR-013, FR-034; FR-009 excluded (priority wont; its removal is FR-008 AC4); no pending EN (foundation check: no gap) (plan-batch step 2/4)
- fr-label and issue_keys writeback: yes (plan-batch step 4)
- link style: Blocked by: (plan-batch step 4)
- bundle 1: FR-001, FR-008, FR-012 (+ NFR-029 AC4 motion demo removal as a constraint check) - slice sections/none (xpm plan bundle)
- bundle 2: FR-004, FR-005 - slice sections+motion/none; same proof.items block (xpm plan bundle)
- bundle 3: FR-013 - slice sections/none; widens the badge rule (schema verify host, repo-assets allowlist) (xpm plan bundle)
- bundle 4: FR-034 - slice sections/none; blocked by bundle 3 (--edge FR-013:FR-034: consumes the widened badge schema and repo-assets rule); badge files wait on RAID D-011, text-only fallback until supplied (xpm plan bundle)

### build (1)

- PS-113 (make the certification expiry required on every entry) needs the owner's eight real expiry dates, which no agent may invent (ADR-0019; RAID D-011 covers owner-supplied certification data). The run is e2e, so the content gate is the agent's: decided 'skip for now'. The expiry field stays optional as PS-106 shipped it, with a past date failing the build. The pool row is aborted for this run. Issue #113 stays open as the owner-blocked follow-up for a later change run once the dates are supplied. (ticket:PS-113)

## Parked and reverted

Nothing was parked or reverted.

## Limits

| Ticket | Limit | Action | By | Cause | Reason |
| --- | --- | --- | --- | --- | --- |
| PS-106 | review-cap | merge-and-split-off | decider | vague-ac | CI is green and the PR meets AC8 as written: the expiry field is optional ("an entry may carry"), a passed date fails the build naming the entry, and future dates and never build. The one open finding asks that every entry carry an expiry, which AC8 does not require and which the earlier orchestrator answer under ADR-0019 deferred until the owner supplies the eight real dates (no date is invented). The PR's decisions.md records it as a known limitation with no ticket filed, so split it off as a follow-up so it is tracked. |

## Security audit

Security audit `20261205-103809-8615` (quick, autopilot) at `1f69c6a4e7e7`: complete.

Checked 106 of 125 areas (69 carried from earlier runs). Confirmed: 9 (high 6, medium 2, low 1); waiting for the PO: 16; rejected by the verifier: 1; not verified: 0.

Confirmed:
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - A fork pull request that touches mise.toml makes github-config run on the self-hosted CI_RUNNER (no fork check there), and the job then runs a task the PR itself defines. A fork can also rewrite ci.yml:29 to drop its fork check, so unless GitHub's fork-PR approval gate stops the run, outside code executes on the developer's Mac. (proof `tests/test_security_fork_pr_on_self_hosted_runner_1d5874fa91db85c1_2.sh::test_github_config_has_fork_guard`; ticket PS-85)
- high retire-before-unlink-dns `docs/runbooks/hosting-first-apply.md:158` - Retirement step 6.2 deletes the old distribution and empties and deletes the old bucket before step 6.3 removes the old non-apex/www records that pointed at them. Any such record aimed at an S3 website or bucket endpoint dangles until step 6.3, and another AWS account could claim it by creating a bucket with the same name. (proof `tests/test_security_retire_before_unlink_dns_2e877ed4edcc4551.sh`; ticket PS-87)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on pull_request from any fork that touches foundation/github/** or mise.toml. It selects the self-hosted CI_RUNNER (the site-mac developer machine) without the head.repo fork guard ci.yml uses. The fork's own mise.toml or policy scripts then run there, which defeats the repo's stated rule that fork code never reaches that runner. (proof `tests/test_security_fork_pr_on_self_hosted_runner_ee2bcc9157200a1c_3.sh`; ticket PS-75)
- high fork-pr-reaches-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on fromJSON(vars.CI_RUNNER) for any pull_request that touches mise.toml, with no check that the head repo is this repo. A fork PR's own mise.toml tasks and tools therefore run on the persistent self-hosted runner. That defeats the fork guard ci.yml:27-29 promises ('A PR from a fork never reaches the self-hosted runner'), and whatever the code leaves there feeds the next main web build that deploy publishes. (proof `tests/test_security_fork_pr_reaches_self_hosted_runner_6689b6a8ef86ecb1_3.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-74)
- low hook-repo-mutable-tag `.pre-commit-config.yaml:6` - The pre-commit-hooks repo is pinned to the mutable git tag v6.0.0 rather than a commit SHA, and CI's repo:lint installs and runs it on the shared self-hosted runner on every PR and main push. Whoever can move that tag decides code that runs beside the release build. The repo SHA-pins every action but not this hook repo. (proof `tests/test_security_hook_repo_mutable_tag_bc953111e54a5aae_3.sh::test_remote_hook_repos_pinned_to_sha`; ticket PS-76)
- medium unlocked-transitive-tool-deps-on-self-hosted-runner `mise.toml:9` - mise.toml pins only the top-level checkov package. Every CI job using jdx/mise-action installs it on the self-hosted CI_RUNNER, so pipx resolves checkov's whole PyPI dependency tree fresh, with no lock, no hashes and no cooldown, and the repo's 'installs are locked' check covers npm only. A newly published dependency release therefore runs on the shared runner that also builds the 'site' artifact the deploy job publishes. (proof `tests/test_security_unlocked_transitive_tool_deps_on_self_hosted_runner_4761d971c826307b_2.sh::test_checkov_transitive_deps_locked`; ticket PS-88)
- high fork-guard-enforced-in-one-workflow-only `.github/workflows/github-config.yml:27` - ci.yml applies a fork guard before choosing the self-hosted CI_RUNNER, but github-config.yml picks fromJSON(vars.CI_RUNNER) for any pull_request touching mise.toml or foundation/github/** with no head-repo check, and the workflow gate (check-workflow-security.py, which says it checks every workflow file) has no runner rule for non-deploy jobs, so the fork's own mise.toml github:check task runs on the owner's self-hosted site-mac runner. (proof `tests/test_security_fork_guard_enforced_in_one_workflow_only_3c32d9e973e6fe2f_2.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-86)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs fork pull requests that touch mise.toml or foundation/github/** on the self-hosted CI_RUNNER (site-mac) with no same-repo head check, then runs mise tasks and scripts defined by the PR. The fork-PR approval policy, which the GitHub settings stack does not manage, is recorded as first_time_contributors. So a returning outside contributor's code runs on the owner's persistent Mac without approval. (proof `tests/test_security_fork_pr_on_self_hosted_runner_179ad8e03dee63b1.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-100)
- medium unlocked-tool-deps-in-release-build-job `mise.toml:9` - The web job builds the release artifact that deploy publishes, but its mise-action step first installs pipx:checkov with an unlocked, cooldown-free PyPI dependency tree, so a hijacked in-range dependency release can run code (sdist build or a .pth hook) in that workspace before the build, outside the 'lockfile installs with scripts off' rule that check-workflow-security.py enforces for npm only. (proof `tests/test_security_unlocked_tool_deps_in_release_build_job_51840335517526ec.sh::test_web_job_installs_no_unlocked_pipx_tools`; ticket PS-114)

Waiting for the PO:
- persistent-runner-poisons-deploy-build `.github/workflows/ci.yml:29` - Is the self-hosted runner that vars.CI_RUNNER names a persistent machine whose home directory (mise tools, pre-commit environments, Playwright Chromium, npm cache) survives between pull-request runs and main-push runs, rather than a fresh ephemeral runner for each job? (card security-20261205T104910Z-19ed74)
- release-built-on-runner-shared-with-unreviewed-pr-code `.github/workflows/ci.yml:29` - Is the self-hosted runner that vars.CI_RUNNER names a persistent machine whose home directory (mise tools, npm cache, Playwright Chromium) survives between pull-request runs and main-push runs, rather than a fresh ephemeral runner for each job? (card security-20261205T104910Z-19ed74)
- unreviewed-pr-state-reaches-release-build `.github/workflows/ci.yml:29` - Is the self-hosted runner named by the CI_RUNNER variable persistent, so that mise installs, Playwright browsers and the home directory survive between a PR job and a later main-push web job? (card security-20261205T104910Z-19ed74)
- pr-job-state-feeds-release-render `.github/workflows/ci.yml:62` - Is the self-hosted runner that CI_RUNNER names persistent, so that ~/.cache/ms-playwright and the mise installs survive from a PR's web job to the next main-push web job? Or is it ephemeral or wiped between jobs? (card security-20261205T104910Z-19ed74)
- promoted-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Is the repository's Actions setting for fork pull request approval set to require approval for all external contributors, or only for first-time contributors? (card security-20261205T104910Z-19ed74)
- release-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Is the self-hosted runner named by the CI_RUNNER repository variable a persistent, non-ephemeral machine that is set and reachable from fork pull requests? (card security-20261205T104910Z-19ed74)
- unlocked-tool-deps-on-shared-build-runner `mise.toml:9` - Whether the self-hosted runner named by CI_RUNNER keeps files and processes between jobs (persistent, shared with the web job) rather than being a fresh machine per job (card security-20261205T104910Z-19ed74)
- deployed-artifact-built-on-shared-runner-reachable-by-fork-pr `.github/workflows/github-config.yml:27` - whether the repository's Actions fork-PR approval policy is set to require approval for all external contributors (card security-20261205T104910Z-19ed74)
- pr-job-state-feeds-release-build `.github/workflows/ci.yml:62` - Whether the self-hosted runner named by CI_RUNNER keeps its home directory (mise tool installs, Playwright browser cache) between jobs rather than being a fresh ephemeral machine per job (card security-20261205T104910Z-19ed74)
- fork-guard-in-pr-controlled-workflow `.github/workflows/ci.yml:29` - Whether the repository's Actions fork-PR approval setting requires approval for all outside contributors, not only first-time contributors (card security-20261205T104910Z-19ed74)
- fork-pr-reaches-self-hosted-runner-via-unguarded-workflow `.github/workflows/github-config.yml:27` - Whether GitHub requires approval before running workflows for fork PRs from all outside contributors (card security-20261205T104910Z-19ed74)
- fork-pr-runs-on-self-hosted-runner `.github/workflows/github-config.yml:27` - whether fork pull request workflow runs require approval for all outside contributors (card security-20261205T104910Z-19ed74)
- fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - whether fork PR workflows require maintainer approval for every outside contributor (card security-20261205T104910Z-19ed74)
- release-artifact-built-on-shared-runner `.github/workflows/ci.yml:170` - whether the self-hosted runner persists tool installs and browsers between jobs (card security-20261205T104910Z-19ed74)
- unmerged-pr-code-shares-release-build-runner `.github/workflows/ci.yml:29` - Whether the self-hosted runner keeps state (mise installs, Playwright browsers, home-directory files) between jobs (card security-20261205T104910Z-19ed74)
- retire-before-repoint-dangling-record `docs/runbooks/hosting-first-apply.md:158` - Whether the jacops.pl zone holds any record, other than the apex and www site records, that points at an S3 website or bucket endpoint or at the old distribution (card security-20261205T104910Z-19ed74)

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
- web/cross-site-websocket-request-use: out_of_scope - No WebSocket client or server exists in the static web component.
- web/service-worker-cache-and-identity-confusion: out_of_scope - No service worker exists in the web component.
- web/update-metadata-and-rollback-confusion: out_of_scope - There is no updater, update metadata or install/rollback mechanism in this component; deploy ordering is the only related code and it was checked.
- web/database-and-downstream-query-amplification: out_of_scope - No database or downstream query code in apps/web; the site is static with no request-time backend
- web/pre-authentication-work-imbalance: out_of_scope - No authentication and no request-time server code in apps/web; static site only
- Anything outside the ledger: code outside its 5 component(s), and attack classes outside the selected guides (core, client-side, web-protocol-and-auth, cloud-and-deployment, supply-chain-and-release, resource-exhaustion-and-availability).

## Time

Seat-working time per day:

- 2026-12-04: 1.78 h
- 2026-12-05: 0.27 h

Wall time per phase:

- elicitation: 0.27 h
- decisions: 0.06 h
- architect: 0.15 h
- tickets: 0.40 h
- build: 15.65 h

## Run it locally

Copy and paste, from a clean clone of main:

```sh
mise run web:install
mise run web:e2e-install
mise run web:dev
```
