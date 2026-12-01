# PS-97 acceptance criteria

Source: assumed by an autonomous seat and not yet confirmed.

## Acceptance Criteria

- AC1: The branch's diff against main is the exact inverse of commit 1269666ec6e5 (reverting it leaves `git diff` between the branch tree and the tree of 1269666ec6e5's parent empty).
- AC2: `mise run web:test` (the web Vitest checks) exits 0 on the branch head.
- AC3: [post-merge] The `web` job of ci.yml is green on main after the fix merges.
