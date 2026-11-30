# Raised requests

The PO's requests, verbatim. Refine only what they touch; the rest of the catalog stands.

## RQ-001 (soon)

```text
Harden CI before the first real deploy (follow-up from PR #24's security review). 1) The deploy job holds id-token: write but runs on the same runner as the web job, which runs freshly installed npm code: give deploy its own runner (its own label, or GitHub-hosted) so build code can never reach the OIDC token. 2) Add a 7-day Dependabot cooldown to every package-ecosystem in .github/dependabot.yml. 3) The client-name denylist must also read the PR description and the branch name, not only the tree, commit messages and title. This must land before the hosting module turns on the real deploy.
```
