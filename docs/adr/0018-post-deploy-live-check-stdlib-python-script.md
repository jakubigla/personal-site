---
status: accepted
date: 2026-12-01
---

# The post-deploy live check is a standard-library Python script in scripts/

## Context and Problem Statement

Request RQ-002 adds a post-deploy live check (NFR-038): after the CloudFront invalidation, the
deploy job requests a fixed set of live URLs and fails the run on any mismatch: the legacy CV
redirect, the www redirect hops, the HTML cache header and the hashed-asset cache headers. The
same check must also run by hand after an attended apply (NFR-037), with no AWS credential
(NFR-038 AC4, AC5), and the deploy job installs nothing (NFR-033 AC2). What form does the check
take, and how does the deploy job get it? Context: autopilot decisions batch, Q2 (decided by the
agent, e2e).

Sources: .xpm/catalog/nfr/NFR-038.md#acceptance, .xpm/catalog/nfr/NFR-033.md#acceptance (AC2,
AC3), .xpm/catalog/nfr/NFR-037.md#acceptance (AC2, AC5), docs/architecture.md#module-map,
.github/workflows/ci.yml#deploy.

## Considered Options

- A Python standard-library script in `scripts/`, fetched by the deploy job through a pinned sparse
  checkout of the run's commit, run after the invalidation wait with the AWS credentials cleared,
  and run by hand through a mise task
- A bash script using curl in `scripts/`, with the same checkout, placement and mise task

## Decision Outcome

Chosen option: "A Python standard-library script in `scripts/`", because the stock
GitHub-hosted runner's `python3` can follow each redirect hop one at a time (redirects not
followed automatically, every hop's status and `Location` asserted) and parse the live home
page's HTML to find the content-hashed assets, with no install step (NFR-033 AC2). The same
script runs unchanged on Jakub's machine with no AWS credential, so a hand run after an attended
apply gives the same pass or fail (NFR-038 AC4, AC5). It matches the repo's existing
standard-library checks (`scripts/check-workflow-security.py`, `scripts/pdf-text.py`).

### Consequences

- Good, because the deploy job only adds a sparse checkout (an action already pinned to a full
  commit SHA, NFR-033 AC3) of the same commit it deploys, so no code from outside the run reaches
  the job that holds the deploy credential.
- Good, because the step runs with the AWS credentials cleared, so even a faulty check cannot use
  the deploy role.
- Good, because a mise task gives Jakub one command for the hand run after an attended apply.
- Bad, because the HTML parse for hashed assets is a small, hand-written parser that must keep up
  with how the build names its assets; its own test covers that.
- Bad, because the check does not test `Content-Type`; a hand re-stamp of older hashed assets
  (FR-025 AC10) must set each file's content type itself, or the `nosniff` header (NFR-012) stops
  browsers loading a file that lost it.
