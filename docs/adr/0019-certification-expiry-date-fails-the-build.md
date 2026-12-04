---
status: accepted
date: 2026-12-04
---

# Each certification carries an expiry date and a passed date fails the build

## Context and Problem Statement

From the autopilot decisions batch, Q1 (run 20261204T180416Z, request RQ-003). FR-034 AC6 and
NFR-027 AC7 say a lapsed certification, with its badge, must come out of the content file. They do
not say how anyone notices the lapse. The site lists about eight certifications with one to three
year terms, so one lapses every few months. Each language's content file is YAML, checked at build
by the Zod schema (ADR-0003). A malformed file already fails the build with a readable error
(NFR-023 AC2), and nothing in the architecture runs on a schedule (`docs/architecture.md`).

## Considered Options

- An expiry date on each certification in the content file; the schema check fails any build once a listed date has passed
- A manual check: the owner removes a lapsed entry, and the file holds no expiry field
- An expiry date in the content file plus a weekly scheduled CI run on main, which fails (and sends the failure email) once a date has passed

## Decision Outcome

Chosen option: "An expiry date on each certification in the content file; the schema check fails
any build once a listed date has passed". It catches a lapse on the next PR or main build and adds
no scheduled work to an architecture that has none.

### Consequences

- Good, because a lapsed certification cannot be published again: the build that would deploy it fails, and its error names the entry.
- Good, because the date sits next to the entry it governs, in the file the schema already checks (ADR-0003).
- Bad, because a lapse goes unnoticed until the next build. If nothing is pushed for a while, the live site keeps showing the lapsed entry until then.
- Bad, because a certification that never expires needs an explicit way to say so in the schema (for example an optional or `never` value), which the FR-034 ticket defines.
