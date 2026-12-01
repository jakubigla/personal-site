# Autopilot run report

Run `20261201T002019Z` - done.

Brief:

## Tickets

| Ticket | PR | Evidence | State |
| --- | --- | --- | --- |
| PS-91 | #94 | [evidence](.xpm/evidence/PS-91/acs.md) | done |
| PS-92 | #96 | [evidence](.xpm/evidence/PS-92/acs.md) | done |
| PS-97 | none | none | aborted |

finished with 1 aborted tickets

- PS-97

## Decisions the PO made

- Q1: Keep FR-026 AC6's catch-all and amend FR-028 AC1 to: an unknown path, other than a .pdf path FR-026 AC6 redirects, returns HTTP 404 - A-036 (Unknown .pdf paths: 301 to the CV or the 404 page)
- Q2: A Python standard-library script in scripts/ (redirects not followed, every hop and header asserted, hashed assets read from the live home page HTML), fetched by a pinned sparse checkout of the run's commit, run after the invalidation wait with the AWS credentials cleared, and by hand through a mise task - docs/adr/0018-post-deploy-live-check-stdlib-python-script.md (Post-deploy live check: form and placement)

## PO touches

2 PO touches; only class a should need the PO.

| Class | Stop kind | Touches | What |
| --- | --- | --- | --- |
| a | a genuine PO decision | 2 | resume 1, merge-review 1 |
| b | red evidence the run fixes | 0 | none |
| c | a mechanical or config cause xpm can repair | 0 | none |
| d | a wait | 0 | none |

## Decisions made autonomously

### architect (6)

- Delta tree for RQ-002 (FR-025, FR-026, FR-029, NFR-037, NFR-038) settled with every node pre-closed: live check per ADR-0018/NFR-038, attended infra apply per ADR-0010/NFR-037, .pdf catch-all per A-036, two www hops per FR-029 AC4, one attended re-stamp of older hashed assets per FR-025 AC10; no new component, store, threat, tag or enabler; no ADR clash (grill)
- No new ADR: the live check is ADR-0018 (decisions batch Q2) and the attended path for merged infra changes stays ADR-0010; architecture doc links ADR-0018 and states the path to live (5b)
- Capability tag vocabulary unchanged: every tag the scoped FRs need already has a provider; github-as-code already present and provided (5c)
- Needs table empty: foundation_gap reports no unreviewed FR; FR-025, FR-026, FR-029 needs stay as reviewed (6a)
- Enabler set unchanged: no new tag, existing EN-001..EN-011 cover every need; the live check and the attended-apply runbook are ticket work on FR-026 AC8, NFR-037 and NFR-038 (6b)
- Environments: foundation status step start, so lens 6 stays in the doc only (one prod environment, attended applies) (6f)

### tickets (8)

- backlog refine: 6 items reviewed; 2 narrowed (secret scan shipped in CI; deploy-role resource check now rejects wildcard buckets), 4 left open; no tombstone proposed (xpm-refine-backlog)
- composition: change-run scope FR-025, FR-026, FR-029 with NFR-037 and NFR-038 as constraints; no pending EN (plan-batch)
- fr-label and issue_keys writeback: yes (plan-batch)
- link style: Blocked by: (plan-batch)
- bundle 1: FR-025, FR-026 - slice delivery+cv/infra; change ticket ACs are the RQ-002 checks only (plan-batch)
- bundle 2: FR-029 - slice hosting/infra; kept apart from bundle 1 (over budget 23 > 20); sequenced after bundle 1 (shares infra/modules/site-hosting/main.tf, infra/policies/test.sh) (plan-batch)
- PS-91: removed the ui label the obvious-ui heuristic added from the word 'form' in 'the live check's form' (reworded); the ticket is CI and infra work with no screen (plan-batch)
- writeback: xpm plan file refused FR-025, FR-026, FR-029 (status done); keys appended with fr_to_issue_writeback --force, status left done (change run) (plan-batch)

## Parked and reverted

- Revert: PS-97

## Limits

| Ticket | Limit | Action | By | Cause | Reason |
| --- | --- | --- | --- | --- | --- |
| PS-91 | review-cap | another-round | decider | other | The one open finding (bc584364) is in scope (AC6) and is a new bypass, not the round-2 one, which is FIXED. Every round found a different gap in a checker built from substring and denylist tests, so close the whole class this time with an exact allowlist. In scripts/check-workflow-security.py live_check_failures: (1) require the 'Check the live site' run block, after whitespace and line continuations are collapsed, to fully match one anchored regex: 'env' followed only by the -u flags in LIVE_CLEARED, then 'python3 -I <folder>/scripts/live-check.py' where <folder> is the checkout's own path, then only the --expect-html argument. No extra command, separator (; && \| $( backtick) or prefix like site/ is allowed. Drop the substring test 'f"{folder}/{LIVE_CHECK}" in run'. (2) Refuse a live check step that sets working-directory or shell. (3) Refuse a sparse checkout step whose with: holds any key outside persist-credentials, path, sparse-checkout and sparse-checkout-cone-mode. In scripts/check-workflow-security.test.sh, add one negative case for each of the three bypasses in the finding (site/ prefix, working-directory: site, cp before env), plus a run block with an extra line after the python3 call. |
| PS-91 | review-cap | another-round | decider | other | The last round happened: a7372838 made the live check step an exact allowlist (fullmatch command, allowed step keys, allowed checkout keys), and bc584364's three bypasses are closed. The one open finding (e44ea2c7) is a new place, not stuck: env and actions set outside the live check step, which the step allowlist cannot see. Its repro still exits 0 at a7372838. Close that class with allowlists too, in scripts/check-workflow-security.py: (1) the workflow's top-level env may hold only MISE_VERSION (the one key ci.yml sets today), and the deploy job may set no job-level env at all; refuse anything else, BASH_ENV and ENV by name in the message. (2) No step of the deploy job may set BASH_ENV, ENV or PATH in its step env. (3) Every uses: in the deploy job must be one of exactly actions/download-artifact, aws-actions/configure-aws-credentials or actions/checkout, SHA-pinned; refuse a local ./ action, docker:// and any other action. In scripts/check-workflow-security.test.sh add one negative case each: BASH_ENV under the deploy job's env, BASH_ENV in the top-level env, '- uses: ./site/act' in the deploy job, and BASH_ENV in an upload step's env. Keep CI green. |

## Security audit

Security audit `20261201-155737-c1e3` (quick, autopilot) at `c8d1239e7773`: complete.

Checked 106 of 123 areas (117 carried from earlier runs). Confirmed: 8 (high 6, medium 1, low 1); waiting for the PO: 7; rejected by the verifier: 1; not verified: 0.

Confirmed:
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - A fork pull request that touches mise.toml makes github-config run on the self-hosted CI_RUNNER (no fork check there), and the job then runs a task the PR itself defines. A fork can also rewrite ci.yml:29 to drop its fork check, so unless GitHub's fork-PR approval gate stops the run, outside code executes on the developer's Mac. (proof `tests/test_security_fork_pr_on_self_hosted_runner_1d5874fa91db85c1_2.sh::test_github_config_has_fork_guard`; ticket PS-85)
- high retire-before-unlink-dns `docs/runbooks/hosting-first-apply.md:158` - Retirement step 6.2 deletes the old distribution and empties and deletes the old bucket before step 6.3 removes the old non-apex/www records that pointed at them. Any such record aimed at an S3 website or bucket endpoint dangles until step 6.3, and another AWS account could claim it by creating a bucket with the same name. (proof `tests/test_security_retire_before_unlink_dns_2e877ed4edcc4551.sh`; ticket PS-87)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on pull_request from any fork that touches foundation/github/** or mise.toml. It selects the self-hosted CI_RUNNER (the site-mac developer machine) without the head.repo fork guard ci.yml uses. The fork's own mise.toml or policy scripts then run there, which defeats the repo's stated rule that fork code never reaches that runner. (proof `tests/test_security_fork_pr_on_self_hosted_runner_ee2bcc9157200a1c_3.sh`; ticket PS-75)
- high fork-pr-reaches-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on fromJSON(vars.CI_RUNNER) for any pull_request that touches mise.toml, with no check that the head repo is this repo. A fork PR's own mise.toml tasks and tools therefore run on the persistent self-hosted runner. That defeats the fork guard ci.yml:27-29 promises ('A PR from a fork never reaches the self-hosted runner'), and whatever the code leaves there feeds the next main web build that deploy publishes. (proof `tests/test_security_fork_pr_reaches_self_hosted_runner_6689b6a8ef86ecb1_3.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-74)
- low hook-repo-mutable-tag `.pre-commit-config.yaml:6` - The pre-commit-hooks repo is pinned to the mutable git tag v6.0.0 rather than a commit SHA, and CI's repo:lint installs and runs it on the shared self-hosted runner on every PR and main push. Whoever can move that tag decides code that runs beside the release build. The repo SHA-pins every action but not this hook repo. (proof `tests/test_security_hook_repo_mutable_tag_bc953111e54a5aae_3.sh::test_remote_hook_repos_pinned_to_sha`; ticket PS-76)
- medium unlocked-transitive-tool-deps-on-self-hosted-runner `mise.toml:9` - mise.toml pins only the top-level checkov package. Every CI job using jdx/mise-action installs it on the self-hosted CI_RUNNER, so pipx resolves checkov's whole PyPI dependency tree fresh, with no lock, no hashes and no cooldown, and the repo's 'installs are locked' check covers npm only. A newly published dependency release therefore runs on the shared runner that also builds the 'site' artifact the deploy job publishes. (proof `tests/test_security_unlocked_transitive_tool_deps_on_self_hosted_runner_4761d971c826307b_2.sh::test_checkov_transitive_deps_locked`; ticket PS-88)
- high fork-guard-enforced-in-one-workflow-only `.github/workflows/github-config.yml:27` - ci.yml applies a fork guard before choosing the self-hosted CI_RUNNER, but github-config.yml picks fromJSON(vars.CI_RUNNER) for any pull_request touching mise.toml or foundation/github/** with no head-repo check, and the workflow gate (check-workflow-security.py, which says it checks every workflow file) has no runner rule for non-deploy jobs, so the fork's own mise.toml github:check task runs on the owner's self-hosted site-mac runner. (proof `tests/test_security_fork_guard_enforced_in_one_workflow_only_3c32d9e973e6fe2f_2.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-86)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs fork pull requests that touch mise.toml or foundation/github/** on the self-hosted CI_RUNNER (site-mac) with no same-repo head check, then runs mise tasks and scripts defined by the PR. The fork-PR approval policy, which the GitHub settings stack does not manage, is recorded as first_time_contributors. So a returning outside contributor's code runs on the owner's persistent Mac without approval. (proof `tests/test_security_fork_pr_on_self_hosted_runner_179ad8e03dee63b1.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-100)

Waiting for the PO:
- persistent-runner-poisons-deploy-build `.github/workflows/ci.yml:29` - Is the self-hosted runner that vars.CI_RUNNER names a persistent machine whose home directory (mise tools, pre-commit environments, Playwright Chromium, npm cache) survives between pull-request runs and main-push runs, rather than a fresh ephemeral runner for each job? (card security-20261201T160248Z-19ed74)
- release-built-on-runner-shared-with-unreviewed-pr-code `.github/workflows/ci.yml:29` - Is the self-hosted runner that vars.CI_RUNNER names a persistent machine whose home directory (mise tools, npm cache, Playwright Chromium) survives between pull-request runs and main-push runs, rather than a fresh ephemeral runner for each job? (card security-20261201T160248Z-19ed74)
- unreviewed-pr-state-reaches-release-build `.github/workflows/ci.yml:29` - Is the self-hosted runner named by the CI_RUNNER variable persistent, so that mise installs, Playwright browsers and the home directory survive between a PR job and a later main-push web job? (card security-20261201T160248Z-19ed74)
- pr-job-state-feeds-release-render `.github/workflows/ci.yml:62` - Is the self-hosted runner that CI_RUNNER names persistent, so that ~/.cache/ms-playwright and the mise installs survive from a PR's web job to the next main-push web job? Or is it ephemeral or wiped between jobs? (card security-20261201T160248Z-19ed74)
- promoted-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Is the repository's Actions setting for fork pull request approval set to require approval for all external contributors, or only for first-time contributors? (card security-20261201T160248Z-19ed74)
- release-artifact-built-on-fork-reachable-runner `.github/workflows/ci.yml:91` - Is the self-hosted runner named by the CI_RUNNER repository variable a persistent, non-ephemeral machine that is set and reachable from fork pull requests? (card security-20261201T160248Z-19ed74)
- unlocked-tool-deps-on-shared-build-runner `mise.toml:9` - Whether the self-hosted runner named by CI_RUNNER keeps files and processes between jobs (persistent, shared with the web job) rather than being a fresh machine per job (card security-20261201T160248Z-19ed74)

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
- Anything outside the ledger: code outside its 4 component(s), and attack classes outside the selected guides (core, client-side, web-protocol-and-auth, cloud-and-deployment, supply-chain-and-release, resource-exhaustion-and-availability).

## Time

Seat-working time per day:

- 2026-12-01: 1.97 h

Wall time per phase:

- elicitation: 0.19 h
- decisions: 0.09 h
- architect: 0.14 h
- tickets: 0.23 h
- build: 14.93 h

## Run it locally

Copy and paste, from a clean clone of main:

```sh
mise run web:install
mise run web:e2e-install
mise run web:dev
```
