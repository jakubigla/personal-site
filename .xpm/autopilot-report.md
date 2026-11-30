# Autopilot run report

Run `20261127T081152Z` - done.

Brief: docs/source/brief-2026-11-27.md

## Tickets

| Ticket | PR | Evidence | State |
| --- | --- | --- | --- |
| PS-2 | #24 | [evidence](.xpm/evidence/PS-2/acs.md) | done |
| PS-3 | #21 | [evidence](.xpm/evidence/PS-3/acs.md) | done |
| PS-4 | #34 | [evidence](.xpm/evidence/PS-4/acs.md) | done |
| PS-5 | #35 | [evidence](.xpm/evidence/PS-5/acs.md) | done |
| PS-6 | #41 | [evidence](.xpm/evidence/PS-6/acs.md) | done |
| PS-7 | #49 | [evidence](.xpm/evidence/PS-7/acs.md) | done |
| PS-8 | #57 | [evidence](.xpm/evidence/PS-8/acs.md) | done |
| PS-9 | #27 | [evidence](.xpm/evidence/PS-9/acs.md) | done |
| PS-10 | #50 | [evidence](.xpm/evidence/PS-10/acs.md) | done |
| PS-11 | #51 | [evidence](.xpm/evidence/PS-11/acs.md) | done |
| PS-12 | #60 | [evidence](.xpm/evidence/PS-12/acs.md) | done |
| PS-13 | #42 | [evidence](.xpm/evidence/PS-13/acs.md) | done |
| PS-14 | #63 | [evidence](.xpm/evidence/PS-14/acs.md) | done |
| PS-15 | #65 | [evidence](.xpm/evidence/PS-15/acs.md) | done |
| PS-16 | #66 | [evidence](.xpm/evidence/PS-16/acs.md) | done |
| PS-17 | #70 | [evidence](.xpm/evidence/PS-17/acs.md) | done |
| PS-18 | #73 | [evidence](.xpm/evidence/PS-18/acs.md) | done |
| PS-43 | #44 | none | done |

## Decisions the PO made

- Q1: web (web-frontend, apps/web, astro), infra (terraform, infra, aws) - docs/adr/0001-two-components-web-and-infra.md (Components)
- Q2: Astro with TypeScript and plain CSS custom properties (static output, zero JS unless opted in) - docs/adr/0002-astro-static-site-framework.md (Static site framework)
- Q3: YAML validated by a Zod schema at build - docs/adr/0003-yaml-content-file-with-zod-schema.md (Content file format)
- Q4: Act 1 overlay is in the first frame, the hero HTML paints beneath it and stays the LCP element; amend NFR-002 AC3 to say Act 1 never delays the hero's paint - A-019 (Act 1 first frame versus hero painted first)
- Q5: A tiny same-origin gate script in the head (under 1 KB, cached immutable); CloudFront CSP stays script-src 'self' with no inline hashes - docs/adr/0004-same-origin-act-1-gate-script.md (Act 1 gate script and CSP)
- Q6: 50 KB gzipped total, of which at most 1 KB render-blocking - docs/adr/0005-javascript-budget-50kb.md (JavaScript size budget)
- Q7: hardwareConcurrency 4 or fewer, or deviceMemory 2 GB or less; drop when the median frame time stays over 25 ms for 1 s - docs/adr/0006-low-power-thresholds-and-frame-budget.md (Low-power thresholds and frame budget)
- Q8: Playwright Chromium at build: prints a /cv print page to PDF and screenshots an /og page to PNG, both from the same templates and tokens - docs/adr/0007-playwright-renders-cv-pdf-and-og-image.md (Build-time rendering of the CV PDF and OG image)
- Q9: Write fresh resources in infra/ with the current AWS provider; the old site and its resources are retired after the attended cut-over - docs/adr/0008-fresh-hosting-terraform.md (Hosting Terraform: reuse the 2021 module or write new)
- Q10: S3 backend with S3 native locking (use_lockfile) in a versioned, encrypted state bucket created by a small bootstrap stack; eu-central-1, ACM in us-east-1 - docs/adr/0009-s3-state-backend-native-locking.md (Terraform state backend and region)
- Q11: Every apply stays attended; CI runs fmt, validate and the static policy checks with no AWS credentials, and the only CI role is the narrow site-deploy role - docs/adr/0010-attended-terraform-applies.md (How infrastructure changes reach AWS after the first apply)
- Q12: Never delete content-hashed assets; delete only stale non-hashed files after the new HTML is live - docs/adr/0011-never-delete-hashed-assets.md (Pruning old hashed assets on deploy)
- Q13: GitHub Actions' built-in failed-run email to the merging account (Jakub), with no extra secret or AWS permission - docs/adr/0012-github-actions-failure-email.md (Deploy-failure alert channel)
- Q14: A GitHub Actions secret (one term per line) set by Jakub before the build starts, plus an optional gitignored local file for the pre-commit hook; the check fails closed when the secret is absent and never prints a term - docs/adr/0013-client-name-denylist-secret-fail-closed.md (Client-name denylist source)
- Q15: Vitest; Playwright with @axe-core/playwright; Lighthouse CI; tflint plus Checkov with custom policies for NFR-019 AC3 and NFR-031 AC3 - docs/adr/0014-automated-check-toolchain.md (Automated check toolchain)
- Q16: EN-005 provides design-system alongside design-direction-doc; FR tags stay as they are - docs/adr/0015-design-system-capability-tag.md (Design-system capability tag)
- Q17: Databricks Partner Champion, as written - A-001 (Exact Champion credential name)
- Q18: Confirmed: the brief table's labels and figures are cleared; cards add no client fact beyond them - A-015 (Work cards cleared against the traceability rule)
- Q19: Split jobs: build and test without id-token permission upload an artifact; a deploy job with no npm install holds id-token; actions pinned by commit SHA; installs from the lockfile with install scripts off - .xpm/catalog/nfr/NFR-033.md (Build dependency or action abuses the deploy role)
- Q20: Ship the NFR-032 AWS Budgets alert (80% and 100% of 2 USD) in the MVP and keep every response edge-cached so origin requests stay near zero - .xpm/catalog/nfr/NFR-034.md (Denial of wallet through traffic floods)

## PO touches

28 PO touches; only class a should need the PO.

| Class | Stop kind | Touches | What |
| --- | --- | --- | --- |
| a | a genuine PO decision | 23 | resume 5, unpark 8, merge-review 10 |
| b | red evidence the run fixes | 1 | resume 1 |
| c | a mechanical or config cause xpm can repair | 4 | resume 3, unpark 1 |
| d | a wait | 0 | none |

## Decisions made autonomously

### mvp (1)

- MVP boundary: the brief's MVP as written (the scope map is not built yet)

### architect (5)

- Settled design tree: all nine lenses closed by the decisions batch (ADR-0001 to ADR-0015, A-019, A-001, A-015, NFR-033, NFR-034) plus derivations: web modules content/sections/motion/graph/head/print routes, infra roots bootstrap and prod with hosting, deploy-role and budget modules, deploy job inert until the role variable is set, no uncovered node (grill)
- Capability tag diff: add arch-direction, design-system (ADR-0015) and github-as-code (foundation deferred, the architecture uses Terraform); no tag removed or renamed (5c)
- Needs table: all 33 FRs keep their ingest needs (already reviewed, no gap); UI FRs keep design-direction-doc per ADR-0015, no FR needs github-as-code or quality-budget-checks (6a)
- Tiers: web standard (NFR-001 Lighthouse and JS budgets), infra starter (one personal site, attended applies, CI without cloud credentials; NFR-030 availability is should and non-MVP). EN set: EN-001 to EN-009 kept and updated with the ADRs (EN-005 also provides design-system), EN-010 architecture direction (done on arrival), EN-011 GitHub settings as code (non-MVP, after aws-static-hosting). Walking skeleton EN-001 with foundation, local-run (web:install, web:dev, web:test) and main regression (ci.yml job web) acceptance (6b)
- Delta pass after the CI-runner halt: no catalog, ADR or doc change since the architecture commit, every settled node stays closed; doc, disciplines, threat model and foundation gap re-verified clean; design direction already approved (grill)

### tickets (17)

- backlog refine: backlog empty, no tombstones to leave
- composition: every MVP FR (FR-001..FR-029, none wont) and every pending EN in scope; enablers EN-001, EN-002, EN-003, EN-004, EN-005, EN-006, EN-007, EN-011 get wave-0 tickets; EN-008 and EN-009 fold into their bundles
- fr-label and issue_keys writeback: yes
- link style: Blocked by
- bundling at plan.ticket_size large (20 ACs) with consumption edges FR-004:FR-005, FR-006:FR-007, FR-010:FR-011, FR-015:FR-016; all bundles fit; no overlaps found
- bundle 1: FR-001, FR-006, FR-008, FR-009, FR-012 - slice sections/none
- bundle 2: FR-002, FR-003, FR-007, FR-016 - slice motion/none; kept apart from bundle 1: over budget (acs 39 > 20)
- bundle 3: FR-004, FR-010, FR-020, FR-021 - slice sections+footer/none; split from bundle 1: ui gate (FR-001 has a UI, FR-004 does not); FR-010 split from bundle 1: ui gate (FR-001 has a UI, FR-010 does not); kept apart from bundle 2: ui gate (FR-002 has a UI, FR-004 does not); kept apart from bundle 1: ui gate (FR-001 has a UI, FR-020 does not); kept apart from bundle 2: ui gate (FR-002 has a UI, FR-020 does not)
- bundle 4: FR-013, FR-014, FR-015, FR-022, FR-023 - slice sections+contact+content/none; split from bundle 1: over budget (acs 23 > 20); split from bundle 3: ui gate (FR-013 has a UI, FR-004 does not); FR-014 split from bundle 1: over budget (acs 23 > 20); FR-014 split from bundle 3: ui gate (FR-014 has a UI, FR-004 does not); kept apart from bundle 1: over budget (acs 27 > 20); kept apart from bundle 2: over budget (acs 28 > 20); kept apart from bundle 1: over budget (acs 24 > 20); kept apart from bundle 2: over budget (acs 25 > 20); kept apart from bundle 3: ui gate (FR-015 has a UI, FR-004 does not); kept apart from bundle 1: over budget (acs 26 > 20); kept apart from bundle 2: over budget (acs 27 > 20); kept apart from bundle 3: ui gate (FR-022 has a UI, FR-004 does not)
- bundle 5: FR-024, FR-027, EN-008 - slice seo+theming/none; kept apart from bundle 1: over budget (acs 26 > 20); kept apart from bundle 2: over budget (acs 27 > 20); kept apart from bundle 3: ui gate (FR-024 has a UI, FR-004 does not); kept apart from bundle 4: over budget (acs 27 > 20); kept apart from bundle 1: over budget (acs 22 > 20); kept apart from bundle 2: over budget (acs 23 > 20); kept apart from bundle 3: ui gate (FR-027 has a UI, FR-004 does not); kept apart from bundle 4: over budget (acs 23 > 20); en EN-008 folded: only this bundle needs seo-link-preview
- bundle 6: FR-025, FR-026, FR-029, EN-009 - slice delivery+cv+hosting/infra; FR-029 split from bundle 9: ui gate (FR-028 has a UI, FR-029 does not); en EN-009 folded: only this bundle needs cv-pdf-build
- bundle 7: FR-005 - slice motion/none; split from bundle 2: ui gate (FR-002 has a UI, FR-005 does not); kept apart from bundle 1: ui gate (FR-001 has a UI, FR-005 does not); kept apart from bundle 3: over budget (acs 21 > 20); kept apart from bundle 4: ui gate (FR-013 has a UI, FR-005 does not); kept apart from bundle 5: ui gate (FR-024 has a UI, FR-005 does not)
- bundle 8: FR-011, FR-017, FR-018, FR-019 - slice motion/none; split from bundle 2: over budget (acs 21 > 20); split from bundle 7: ui gate (FR-011 has a UI, FR-005 does not); FR-017 split from bundle 2: over budget (acs 24 > 20); FR-017 split from bundle 7: ui gate (FR-017 has a UI, FR-005 does not); FR-018 split from bundle 2: over budget (acs 24 > 20); FR-018 split from bundle 7: ui gate (FR-018 has a UI, FR-005 does not); FR-019 split from bundle 2: over budget (acs 23 > 20); FR-019 split from bundle 7: ui gate (FR-019 has a UI, FR-005 does not); kept apart from bundle 1: over budget (acs 34 > 20); kept apart from bundle 2: over budget (acs 35 > 20); kept apart from bundle 3: ui gate (FR-011 has a UI, FR-004 does not); kept apart from bundle 4: over budget (acs 35 > 20); kept apart from bundle 5: over budget (acs 22 > 20)
- bundle 9: FR-028 - slice hosting/infra; kept apart from bundle 6: ui gate (FR-028 has a UI, FR-025 does not)
- EN-011 (GitHub settings as code) filed blocked by the hosting enabler; RAID D-002 (read-only plan identity needs a PO decision and ADR) gates it
- added consumption edges FR-015:FR-001 (hero call to action targets the contact links) and FR-002:FR-017 (a section hash skips Act 1); grouping unchanged, bundle 1 now after bundle 4 and bundle 8 after bundles 2 and 3
- removed the ui label obvious-ui put on PS-3 (hosting Terraform enabler): it only serves the 404 page, and ui never goes on an infrastructure-as-code enabler

### build (8)

- override of protected-paths:solo (pr=27 head=1a7f9f83b2692614b1c76ee8dab7c4c3ec069371 ticket=PS-9) on solo-repo, review-pass-at, pr-ci-green: solo repo (github.mode = solo): .github/workflows/ci.yml are workflow, IaC or manifest paths; merged on a review pass and green CI at 1a7f9f8, no merge-review card (D4) (override:stage:build)
- Passed the PO's guidance to PS-5's seat: read the existing GitHub OIDC provider with a data lookup, drop the provider resource and its import step from the runbook. (guidance:g-3b59fe87)
- Passed the PO's guidance to PS-13's seat: legacy_cv_paths defaults to the two real 2020 CV paths, keeping the .pdf fallback; AC17 names them, with no RAID row. (guidance:g-30326874)
- PS-16, PS-18 wait for PS-11: their tickets are blocked by it, and it is parked (needs the company tax number (NIP) for the footer, a fact only the PO has) (park)
- PS-16, PS-18 wait for PS-11: their tickets are blocked by it, and it is parked (the PO chose to supply the NIP but the answer held no number) (park)
- PS-16, PS-18 wait for PS-11: their tickets are blocked by it, and it is parked (AC6 needs sourced career descriptions only the PO can write, or the PO's deferral) (park)
- PS-17, PS-18 wait for PS-8: their tickets are blocked by it, and it is parked (merged PR #57: reap failed twice: reap_ticket_session.sh PS-8 failed: reap: worktree for PS-8 has uncommitted changes - refusing:
?? apps/web/e2e/exercise-ps8.spec.ts
?? apps/web/playwright.exercise.config.ts) (park)
- override of protected-paths:solo (pr=63 head=4516c8e4dd93329da160a362e1b812b4318f9429 ticket=PS-14) on solo-repo, review-pass-at, pr-ci-green: solo repo (github.mode = solo): infra/policies/checks/distribution_custom_404.py, infra/policies/test.sh are workflow, IaC or manifest paths; merged on a review pass and green CI at 4516c8e, no merge-review card (D4) (override:stage:build)

## Parked and reverted

- Run halted: master_start_failed
- Run halted: master_start_failed
- Run halted: master_start_failed
- Run halted: foundation_unmergeable: PR #1 CI never starts: no self-hosted runner is registered to this repo (the two local personal-site runners were registered to the earlier repo of the same name, before it was re-created today), so jobs on the CI_RUNNER labels self-hosted, site-mac stay queued. Fix: re-register the local runners to this repo, or set CI_RUNNER for GitHub-hosted runners, then resume

## Limits

| Ticket | Limit | Action | By | Cause | Reason |
| --- | --- | --- | --- | --- | --- |
| PS-2 | review-cap | restart | default | other | the safe default after two refused decisions (last: escalate is for a blocker only the PO can clear, and .xpm/evidence/PS-2/decisions.md\|spec-gap\|0c95697e, apps/web/tests/build.test.ts\|bug\|f2fe649d, apps/web/tests/build.test.ts\|vacuous-test\|bf3f4135 is still open for the seat to fix) |
| PS-9 | park | escalate | decider | other | PS-9 cannot be built as written. AC3 and AC5 need a read-only cloud role in CI to plan the github stack, but accepted ADR-0010 says CI holds only the site-deploy role and it explicitly rejected 'CI plans with a read-only OIDC role'. RAID D-002 says only you can change that, through a new ADR, and no seat can write it for you. Recommend Accept. (a) Accept: you approve a new ADR that amends ADR-0010 for the github stack only. It adds a plan-only OIDC role, trusted only by this repo's pull_request github-config workflow, with read access to the state bucket under the github key. The workflow runs terraform plan with -lock=false so the role needs no write, and it uses a read-only GitHub token secret. Applies stay local and attended. Then PS-9 is re-dispatched with AC3 and AC5 as they are [checked: read ADR-0010 (it rejects this option, so a superseding ADR is needed), NFR-013 AC3 (it bounds only the deploy role, and a separate role does not widen it) and ADR-0009 (use_lockfile writes a .tflock object, so a strictly read-only role needs -lock=false for AC5's 'any write refused')]. (b) Keep ADR-0010: you rewrite AC3 so the github-config workflow runs only fmt, validate and static checks with no cloud credentials, and AC5 so only you plan and apply locally. PS-9 then goes ahead on that basis [checked: read ADR-0010, whose chosen option is exactly this; AC3 as written requires a real role-assuming CI plan run, so it must be rewritten]. What I need from you: pick Accept or Keep. For Accept, approve the ADR and add the read-only GitHub token secret. |
| PS-9 | park | restart | default | other | the safe default after two refused decisions (last: an end-to-end run decides its own ADR clashes: another-round, with the option you pick, why, and the ADR change the seat makes in its PR (a new ADR that amends the old one, or the AC rewritten to fit it)) |
| PS-9 | park | another-round | decider | vague-ac | Option (a): keep ADR-0010 and reword AC1 to fit it. Why: the ticket's goal (GitHub settings managed as Terraform, planned and applied by the PO locally, CI runs only fmt/validate/static checks) holds fully under ADR-0010, and the PO already ruled to keep it; only AC1's wording assumes a CI plan role. Checked in xpm lib/xpm_core/onboarding: FOUNDATION_STEPS orders start, pinned, rendered, bootstrap-planned, bootstrap-applied, migrated, github-planned, github-applied, vars-set, landed; _deferred() is true unless step is vars-set, landed or skipped; vars-set is set only by _set_variables(), which writes GH_SETTINGS_PLAN_ROLE_ARN from the plan role output; rendered is set by render after pin(). So 'deferred false' needs the role ADR-0010 forbids, and 'rendered or later' needs none. Plan for the seat, now, in its PR: (1) rewrite AC1 in the issue body and in .xpm/evidence/PS-9/acs.md to: 'AC1: after the owner pins and renders the foundation, xpm init foundation status answers step rendered or later; deferred stays true by design under ADR-0010 (no CI plan role, no repo variable) (EN-011 AC1, reworded to fit ADR-0010)', verified post-merge once the PO has run pin and render locally; (2) align the issue's stale assumed-AC section with the reworded AC1 and the kept ADR-0010; (3) add one RAID entry for the xpm gap: xpm has no attended-only path to vars-set or deferred false (its github apply always calls _set_variables, which needs a CI plan role), so status stays deferred under ADR-0010; (4) make no Terraform, workflow, IAM role, secret or repo variable change for this; (5) no new ADR, ADR-0010 stands unchanged. Then continue with AC2 to AC5 as written. |
| PS-9 | park | another-round | decider | vague-ac | Option (a): keep ADR-0010 and confirm the reworded AC4. Why: same root cause as AC1 (round 3); the ticket's goal (GitHub settings as Terraform, planned and applied by the PO locally) holds under ADR-0010, and only AC4's wording assumes doctor can reach ok. Checked in xpm lib/xpm_core/doctor.py _github_as_code_rows: ok is returned only when step is vars-set or landed; with deferred and step None/start it returns info 'settings set by API'; any other step (rendered and later short of vars-set) returns warn 'GitHub settings are not managed as code (stopped at <step>)'; the free-plan gap rows (st['gaps']) are only listed past vars-set. vars-set needs the CI plan role ADR-0010 forbids (A-021). The live doctor row in this repo is info today. Plan for the seat, now, in PR #27: (1) the confirmed AC4 text is exactly: 'AC4: xpm doctor's github-as-code row shows only the states ADR-0010 leaves: info (settings set by API) before the owner renders the foundation, and warn naming the step it stopped at (stopped at rendered or later) after the render; ok is not reachable by design, since doctor's ok needs step vars-set, which needs a CI plan identity (ADR-0010, A-021) (EN-011 AC4, reworded to fit ADR-0010)'; write it into .xpm/evidence/PS-9/acs.md, EN-011 AC4 and the PR body, replacing the current acs.md line (drop its 'or named free-plan gaps' clause: doctor lists gaps only past vars-set); (2) sync issue #9's AC4 to that exact text; (3) tick AC4 on the reworded text with evidence: the live xpm doctor github-as-code row (info, settings set by API) and the doctor.py branch for the rendered warn; (4) record the decision in the PR's Decisions & assumptions: AC4 reworded to fit kept ADR-0010, citing ADR-0010 and A-021, decided by the run's agent (end-to-end mode); no new ADR, ADR-0010 stands unchanged; no Terraform, workflow, IAM, secret or repo variable change for this; (5) continue the round in progress: fix the gate's two majors (the adopt.tftest.hcl mutations, and this AC4 drift, closed by steps 1 to 4), push, run the head review step at the final head, then finalize to ready. |
| PS-13 | park | another-round | decider | vague-ac | Do not wait for the exact path. The seat can't find it (issue, repo, catalog, RAID and brief only say 'a CV PDF from 2020'; live jacops.pl already serves the new build with no PDF link), and the redirect can be built so the exact path doesn't matter. Take option (b) and widen it. Plan: (1) Put the legacy paths in a Terraform variable, legacy_cv_paths (list(string)), on the CloudFront Function that already handles www-to-apex. Default: ["/CV.pdf", "/resume.pdf", "/Resume.pdf", "/cv/cv.pdf", "/files/cv.pdf", "/assets/cv.pdf", "/static/cv.pdf", "/jakub-igla-cv.pdf", "/Jakub_Igla_CV.pdf", "/JakubIglaCV.pdf"]. Each one returns a 301 to https://jacops.pl/cv.pdf. (2) Add a fallback: any other request whose path ends in .pdf, case-insensitive, except /cv.pdf itself, also gets a 301 to /cv.pdf. The new site serves only that one PDF, so the unknown 2020 path is covered whatever it is. (3) When www and a legacy path come together, answer with one 301 straight to https://jacops.pl/cv.pdf, not a chain of two. (4) Tests on the function code: every default path gives a 301 to /cv.pdf, an unlisted /x/old-cv.PDF gives a 301, /cv.pdf is served with no redirect loop, a non-PDF path passes through untouched, and www keeps its path (AC19). Also a Terraform plan or static check that the variable reaches the function. (5) AC16: assert that the build output holds exactly one PDF (cv.pdf) and that the deploy writes a fresh bucket, so no 2020 file is served (ADR-0008). (6) In the PR, reword AC17 to: 'A request for the 2020 CV PDF's old URL (any path in legacy_cv_paths, or any other .pdf path) returns HTTP 301 to the current CV PDF.' Add a RAID assumption row: the 2020 path is unconfirmed and covered by the .pdf fallback, and the PO can add the exact path to legacy_cv_paths later with no code change. It does not block the merge. The ticket's prerequisite 'owner confirms the path before start' becomes that RAID row. |
| PS-11 | park | escalate | decider | other | PS-11 AC16 (FR-021 AC4, settled in elicitation Q8) needs the footer to show Jakub's company tax number (NIP), but the number itself is recorded nowhere: not in the brief, summary, catalog, RAID (A-004 still open) or content file, and the run must not invent a tax ID. The code side is done: the footer renders 'NIP <value>' when the content file has footer.nip, and the build test proves it with a fixture. Recommend (a). Need from the PO: the 10-digit NIP, or permission to ship without it. Options: (a) PO gives the 10-digit NIP; the seat commits it as footer.nip in the content file, makes the field required in the schema, AC16 met and A-004 closed [checked: schema.ts has nip as text.optional(), Footer.astro renders it, build.test.ts covers it with fixture 0000000000]; (b) ship now without a NIP, AC16 stays unmet on the page and gets a follow-up, and the PO adds the number later with no layout change [checked: field is optional, so the build passes when it is absent]. |
| PS-11 | park | escalate | decider | other | PS-11 AC16 (FR-021 AC4) needs the footer to show the JacOps company tax number (NIP). Last round the PO picked 'Supply NIP', but the answer carried only that choice and no digits, and the number is still recorded nowhere in the repo, brief, catalog, RAID (A-004 open) or content file. The run must not look it up or invent a tax ID, so only the PO can give it. CI is green at 2745bf0 and the code side is done; nothing but the value is missing. Need from the PO: type the 10 digits of the NIP as the answer text itself (picking the option button alone sends no number), or say 'ship without'. Recommend (a). Options: (a) PO types the 10-digit NIP; the seat commits it as footer.nip in the content file, makes the field required in the schema, AC16 met and A-004 closed [checked: schema.ts has nip as text.optional(), Footer.astro renders 'NIP <value>', build.test.ts covers it with fixture 0000000000]; (b) ship now without a NIP: merge with AC16 unmet on the page and a follow-up to add the number later with no layout change [checked: field is optional, CI is green at the PR head with it absent]. |
| PS-8 | review-cap | another-round | decider | other | Round 1's two majors (hub contrast, hidden-tab test) are fixed at 2879523 and CI is green. Round 2 has two new in-scope majors, not stuck, each with a clear fix on this branch, and both have one root cause: the graph runs its own loop instead of being driven by motion. Plan: (1) in apps/web/src/motion/engine.ts, choose and set root.dataset.motion before the `acts.length === 0` early return, so the reduced variant is set even when motion_demo is false; add a test that loads with no [data-act] on a slow device and sees data-motion=reduced and a static graph. (2) Have the engine publish one page progress value and the variant (a callback/subscribe API or a CSS variable plus event), and make apps/web/src/graph/graph.ts draw from that, removing its own scroll read, visibility handling and idle-rest rAF loop; keep the hidden-tab and rest-within-2s tests passing against the engine-driven path. The env items (AC1-AC6 exercise not_run) are not code findings: the exercise run must record real verdicts with reasons after this round. |
| PS-11 | park | escalate | decider | other | PS-11 AC6 (FR-010 AC2: each timeline entry shows a short description) is unmet. The brief (docs/source/brief-2026-11-27.md line 53) gives only employer and years for each role (Xebia, GetInData, Zuhlke, Valtech London, own company), and no other record in the repo says which fact belongs to which role. So the run cannot write the copy without inventing career facts, and a deferral of a Must AC is the PO's scope call. CI is green at 6fa1f02 and everything else in the PR is done. Need from the PO: pick one. Recommend (a) if the copy is to hand, else (b). Options: (a) type one short sourced description per role (five lines, plain hyphens only, no client names) as the answer text itself, because picking the button alone sends no copy. The seat commits them as description in en.yaml, adds a test that a present description renders, and AC6 passes [checked: schema.ts line 71 has description as text.optional(), Timeline.astro line 20 and cv.astro line 60 render it when set; today's tests only check that it is absent, so the seat must add the render test]; (b) defer AC6: this PR merges with AC6 marked deferred (unticked in the PR, FR-010 kept in progress, the verification record corrected), and a follow-up adds the copy later with no layout change [checked: the review brief and chain.py accept a po_signoff verdict for an AC the PO settles, and the field is optional, so CI stays green with no description]. |
| PS-17 | review-cap | another-round | decider | vague-ac | Round 1's footer contrast is FIXED and the background-tab Act 1 cover was addressed in e6efdc3; the one open finding (graph labels and lit parts at alpha 0.05, about 1.07:1) is in scope and has a clear fix on this branch. Plan: first sync the branch with main (PR #70 conflicts). Then in apps/web/src/graph/graph.ts split GRAPH_STRONG_ALPHA from GRAPH_MAX_ALPHA. Draw the five practice-area labels (AC12) so they reach at least 4.5:1 against the background in both themes: either render them as real HTML text placed over the canvas, or draw them at the alpha that reaches 4.5:1. Draw the lit nodes and edges (AC15/AC16) at an alpha that reaches at least 3:1 non-text contrast. Keep the base graph at 0.05 so body text over it stays AA (RAID A-013). Update the contrast test in graph.test.ts to check labels at >=4.5:1 and lit parts at >=3:1 against the bare background, and to check that body text over a lit part still meets 4.5:1. |
| PS-17 | review-cap | another-round | decider | missing-tests | Last decision's finding (graph.ts:16, labels and lit parts at 0.05, 1.07:1) is FIXED in 96ea0bf: a second pass at GRAPH_OPEN_ALPHA 0.7 is cleared out of text boxes, the base graph stays at 0.05, and the reviewer did not raise it again. The one open finding is new, not stuck: a different file and a different failure. It is a stale cache in the text-box scan that 96ea0bf added, and it has a clear fix on this branch. CI at 96ea0bf is still queued, not red. Plan: in apps/web/src/graph/text.ts stop caching `holders` for good. Either re-query the text holders on each call, or keep the cache and drop it from a MutationObserver (childList, characterData, subtree) on the root, so text that lands later is measured. The <strong data-count> figure is one example: after proof/main's count it holds its own text and the spans are gone. Add a text.test.ts case for that sequence (spans first, then the figure's own text) that asserts the figure's box is returned after it lands. While there: labels at 0.7 are 5.1:1 in dark but only 3.3:1 in light. They are 12px text, so raise the light-theme label alpha (or the colour) to reach 4.5:1, as the last round's plan asked, and assert it in graph.test.ts. |
| PS-18 | review-cap | another-round | decider | vague-ac | Round 1's blocker and majors are gone; the one open finding is a new, milder major with a clear fix, and CI at head 827cb3c is still running (not green), so merge is not possible yet. Fix in apps/web/src/motion/engine.ts settleAt: keep the hash-landing final state for AC4/AC6, but do not pin the timeline's [data-draw] list to data-act-state=final for the rest of the visit. Release that pin (delete actState) once the visitor scrolls and the timeline's live scroll progress reaches 1 or the section leaves the viewport, so there is no visible jump and the line then follows scroll forwards and backwards again (AC1). Add an e2e test: open /#timeline, assert fully drawn, scroll back above the section and into it, assert the drawn length tracks scroll. |
| PS-18 | review-cap | another-round | decider | missing-tests | The previous finding (engine.ts settleAt pinning the line final for the whole visit) is fixed in 716a602: timeline/main.ts now drops data-act-state=final once the list is off screen or progress reaches 1, and CI is green at 716a602. The one open finding is new, not stuck: the off-screen branch of that hand-back has no test, and the fix is just a test. Add an e2e test in apps/web/e2e/sections.spec.ts: open /#timeline, assert data-act-state=final, scroll up until the list is fully above the viewport (without ever reaching progress 1), assert data-act-state is gone, then scroll back into the list (scrollListTo 0.3 then 0.7) and assert the drawn length tracks it (about 0.3, then about 0.7). Check it goes red when `offScreen \|\|` is removed from timeline/main.ts, as the reviewer's repro does. No source change is needed. |

## Security audit

Security audit `20261130-190310-886f` (quick, autopilot) at `2f39a53fd6fb`: complete.

Checked 102 of 122 areas. Confirmed: 4 (high 3, low 1); waiting for the PO: 8; rejected by the verifier: 0; not verified: 0.

Confirmed:
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs pull_request jobs on the self-hosted CI_RUNNER with no fork check, so a fork PR that edits mise.toml (which triggers the workflow by its path filter) rewrites the `github:check` task and runs arbitrary commands on the owner's persistent self-hosted Mac runner. That defeats the control ci.yml:27-29 states explicitly ('A PR from a fork never reaches the self-hosted runner'), and the runner it lands on later builds the site artifact that deploy publishes. (proof `tests/test_security_fork_pr_on_self_hosted_runner_e7d31eb3b26f6a90.sh::test_fork_pr_never_reaches_self_hosted_runner`; ticket PS-75)
- high fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on pull_request from any fork that touches foundation/github/** or mise.toml. It selects the self-hosted CI_RUNNER (the site-mac developer machine) without the head.repo fork guard ci.yml uses. The fork's own mise.toml or policy scripts then run there, which defeats the repo's stated rule that fork code never reaches that runner. (proof `tests/test_security_fork_pr_on_self_hosted_runner_ee2bcc9157200a1c.sh::test_fork_pr_never_selects_self_hosted_runner`; ticket PS-75)
- high fork-pr-reaches-self-hosted-runner `.github/workflows/github-config.yml:27` - github-config.yml runs on fromJSON(vars.CI_RUNNER) for any pull_request that touches mise.toml, with no check that the head repo is this repo. A fork PR's own mise.toml tasks and tools therefore run on the persistent self-hosted runner. That defeats the fork guard ci.yml:27-29 promises ('A PR from a fork never reaches the self-hosted runner'), and whatever the code leaves there feeds the next main web build that deploy publishes. (proof `tests/test_security_fork_pr_reaches_self_hosted_runner_6689b6a8ef86ecb1.sh::test_fork_pr_guard_on_runs_on`; ticket PS-74)
- low hook-repo-mutable-tag `.pre-commit-config.yaml:6` - The pre-commit-hooks repo is pinned to the mutable git tag v6.0.0 rather than a commit SHA, and CI's repo:lint installs and runs it on the shared self-hosted runner on every PR and main push. Whoever can move that tag decides code that runs beside the release build. The repo SHA-pins every action but not this hook repo. (proof `tests/test_security_hook_repo_mutable_tag_bc953111e54a5aae.sh::test_remote_hook_repos_pinned_to_sha`; ticket PS-76)

Waiting for the PO:
- fork-pr-routed-to-self-hosted-runner `.github/workflows/github-config.yml:27` - Whether the repository requires owner approval before running workflows from every outside contributor's fork pull request, rather than only first-time contributors. (card security-20261130T191831Z-19ed74)
- unlocked-transitive-tool-deps-on-shared-runner `mise.toml:9` - Whether vars.CI_RUNNER routes main-branch infra and web jobs to a persistent self-hosted runner that is not wiped between jobs (card security-20261130T191831Z-19ed74)
- fork-pr-on-self-hosted-runner `.github/workflows/github-config.yml:27` - Whether the repository's Actions setting requires approval before any fork pull request workflow runs, for all outside contributors (not only first-time ones) (card security-20261130T191831Z-19ed74)
- persistent-runner-poisons-deploy-build `.github/workflows/ci.yml:29` - Whether the site-mac self-hosted runner keeps its home directory (mise installs, ~/.cache/pre-commit, ~/.cache/ms-playwright) between jobs rather than starting each job from a clean VM or container (card security-20261130T191831Z-19ed74)
- release-built-on-runner-shared-with-unreviewed-pr-code `.github/workflows/ci.yml:29` - Whether the self-hosted site-mac runner keeps state between jobs (home directory, ~/.cache/ms-playwright, mise tool installs, background processes), and whether Dependabot-triggered PR jobs actually reach it (card security-20261130T191831Z-19ed74)
- retire-before-unlink-dns `docs/runbooks/hosting-first-apply.md:158` - Whether the jacops.pl hosted zone holds any record other than the apex and www A/AAAA records that points (as a CNAME or alias) at the old site's S3 website or bucket endpoint whose bucket name matches the record's host name. (card security-20261130T191831Z-19ed74)
- unreviewed-pr-state-reaches-release-build `.github/workflows/ci.yml:29` - Is the self-hosted runner that the CI_RUNNER variable names persistent, meaning the same machine and home directory serve PR jobs and later main-push jobs? Or is it ephemeral and wiped for each job? (card security-20261130T191831Z-19ed74)
- rerun-fallback-bypasses-fork-guard `.github/workflows/ci.yml:29` - Whether the repository variable CI_FALLBACK names a self-hosted runner rather than a GitHub-hosted one. (card security-20261130T191831Z-19ed74)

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
- web/database-and-downstream-query-amplification: out_of_scope - No database or downstream service calls in this component (static site).
- web/pre-authentication-work-imbalance: out_of_scope - No authentication boundary or request-time work in this component (static site).
- web/quota-accounting-scope-and-reset-gaps: out_of_scope - No quota or rate accounting exists in this component. It is a static Astro site with no runtime backend.
- web/retry-storm-and-fail-open-amplification: out_of_scope - No retry or dependency-call code exists in this component.
- web/poison-record-and-head-of-line-blocking: out_of_scope - No queue or record-processing pipeline exists in this component.
- web/unsafe-recovery-and-capacity-rollback: out_of_scope - No recovery or capacity-management code exists in this component.
- Anything outside the ledger: code outside its 5 component(s), and attack classes outside the selected guides (core, client-side, web-protocol-and-auth, cloud-and-deployment, supply-chain-and-release, resource-exhaustion-and-availability).

## Time

Seat-working time per day:

- 2026-11-27: 4.58 h
- 2026-11-28: 3.91 h
- 2026-11-29: 6.88 h
- 2026-11-30: 6.89 h

Wall time per phase:

- setup: 0.05 h
- setup: 1.69 h
- brief: 0.17 h
- ingest: 0.12 h
- elicitation: 1.88 h
- mvp: 0.00 h
- decisions: 0.35 h
- architect: 1.33 h
- tickets: 0.25 h
- build: 75.52 h
- build: 0.03 h
- build: 1.41 h

## Run it locally

Copy and paste, from a clean clone of main:

```sh
mise run web:install
mise run web:e2e-install
mise run web:dev
```
