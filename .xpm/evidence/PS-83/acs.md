# PS-83 acceptance criteria

Source: assumed by an autonomous seat and not yet confirmed.

## Acceptance Criteria

- AC1: `mise run web:lint`, `mise run web:test` and `mise run web:build` each exit 0 on the fixed branch (local surface, exit codes).
- AC2: `mise run web:e2e` and `mise run web:lighthouse` each exit 0 against the production build on the fixed branch (web surface).
- AC3: The root cause of the red web job on 2c941b31388f is identified, and a test or check that fails without the fix and passes with it is added (or the failure is shown to be a CI-only flake with the evidence cited).
- AC4: [post-merge] The `web` job of the `ci` workflow on main concludes `success` for the merge commit of this fix.
