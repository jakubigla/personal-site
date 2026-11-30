# PS-79 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: The deploy job, the only job declaring id-token: write, runs on a fresh GitHub-hosted runner (a literal ubuntu-* label), never on a self-hosted runner or a runner label shared with the build, test or denylist jobs, and its runs-on takes no repository variable or fallback expression. ([NFR-033](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-033.md) AC6)
- AC2: Negative: a workflow change that points the deploy job's runs-on at a self-hosted label, a repository variable or any expression that can resolve to a self-hosted runner fails the CI workflow check. ([NFR-033](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-033.md) AC7)
- AC3: Every updates entry in .github/dependabot.yml declares cooldown.default-days of 7 or more, for every package-ecosystem and directory listed (today: npm /apps/web, github-actions /, terraform /infra/environments/prod, /infra/bootstrap and /foundation/github, pre-commit /). ([NFR-036](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-036.md) AC1)
- AC4: A CI check runs on every pull request and fails when any updates entry lacks a cooldown block or sets default-days below 7. ([NFR-036](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-036.md) AC2)
- AC5: Negative: a pull request that adds a new updates entry without cooldown, or lowers default-days to 3, fails the check. ([NFR-036](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-036.md) AC3)
- AC6: Dependabot security updates are not delayed by the cooldown and still open at once. ([NFR-036](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-036.md) AC4)
- AC7: The client-name denylist check also reads the pull request description and the branch name, besides the tracked files, commit messages and PR title, and fails the pull request when either holds a denylisted term. ([NFR-015](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-015.md) AC7)
- AC8: Negative: the PR description and the branch name reach the check script only through environment variables, quoted and read as data, never interpolated into a run step or evaluated; a description or branch name containing shell metacharacters does not execute. ([NFR-015](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-015.md) AC8)
