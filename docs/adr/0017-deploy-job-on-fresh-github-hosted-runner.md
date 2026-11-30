---
status: accepted
date: 2026-11-30
---

# The deploy job always runs on a fresh GitHub-hosted runner

## Context and Problem Statement

The `repo`, `web`, `infra` and `ci-ok` jobs of ci.yml may run on the self-hosted runner named by
the `CI_RUNNER` repository variable. A self-hosted runner that is not ephemeral keeps files,
caches and processes between jobs, so a package installed by the `web` job could tamper with a
later `deploy` job on the same machine and reach its OIDC token (threat T-1). Request RQ-001
(elicitation 2026-11-30 Q1, a follow-up from PR #24's security review) asks where the deploy job
may run. Which runners may the one job holding `id-token: write` use?

Sources: .xpm/catalog/nfr/NFR-033.md#acceptance, .xpm/catalog/fr/FR-025.md#acceptance,
.xpm/security/threat-model.md (T-1).

## Considered Options

- The deploy job runs on a literal GitHub-hosted label (`ubuntu-*`), never on a self-hosted runner,
  a repository variable or a fallback expression; a workflow check refuses anything else
- The deploy job shares the build jobs' runner expression, relying on the job split alone
- Every job of ci.yml moves to GitHub-hosted runners

## Decision Outcome

Chosen option: "The deploy job runs on a literal GitHub-hosted label", because a GitHub-hosted
runner is a fresh machine per job that no earlier install can have touched, it is free for this
public repo, and the build and test jobs keep the faster self-hosted runner where nothing they do
holds a credential. The PO chose it in elicitation 2026-11-30 Q1 (NFR-033 AC6 and AC7).

### Consequences

- Good, because nothing an earlier job installed can be on the machine that requests the OIDC
  token, closing the gap the job split (NFR-033 AC1, AC2) left on a shared runner.
- Good, because `scripts/check-workflow-security.py`, run by the `repo` job on every pull
  request, fails a change that points the deploy job's `runs-on` at a self-hosted label, a
  repository variable or any expression, so the rule cannot drift silently.
- Good, because the denylist jobs (ADR-0013) already follow the same rule; the deploy job joins
  them as a second class of job that never sees the self-hosted runner.
- Bad, because the deploy job waits for a GitHub-hosted machine and cannot reuse the self-hosted
  runner's warm caches; it installs nothing, so the cost is the queue time only.
- Neutral, because this ships before the real deploy is switched on: the ticket that sets the
  deploy role variable is blocked by the CI-hardening ticket (FR-025 AC9), and the first apply
  stays attended (ADR-0010).
