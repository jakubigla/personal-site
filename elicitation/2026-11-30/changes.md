requests: RQ-001

# Elicitation changes (2026-11-30)

| # | Change | Target | Source |
|---|---|---|---|
| 1 | edit (2 checks, notes): deploy job on a fresh GitHub-hosted runner, enforced by the workflow check | NFR-033 (AC6, AC7) | Q1 |
| 2 | new NFR: 7-day Dependabot cooldown on every updates entry, CI-checked; must, mvp | NFR-036 | Q2, Q5 |
| 3 | edit (2 checks, notes): denylist also reads the PR description and branch name, as data | NFR-015 (AC7, AC8) | Q3 |
| 4 | edit (1 check, notes): the real deploy is blocked by the CI-hardening ticket | FR-025 (AC9) | Q4 |
| 5 | link NFRs: NFR-033, NFR-036 | FR-025 | Q4, Q5 |
| 6 | waive performance | A-022 | Q6 |
| 7 | waive availability-and-recovery | A-023 | Q6 |
| 8 | waive scalability | A-024 | Q6 |
| 9 | waive data-retention-and-backup | A-025 | Q6 |
| 10 | waive observability | A-026 | Q6 |
| 11 | waive accessibility | A-027 | Q6 |
| 12 | waive internationalisation | A-028 | Q6 |
| 13 | waive maintainability | A-029 | Q6 |
| 14 | waive cost | A-030 | Q6 |

data-class: personal (NFR-031); unchanged security.block_severity = medium.

Answered hands-off (the request is not involved): every question took its recommendation.
