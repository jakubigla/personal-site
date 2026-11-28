# PS-6 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: A Lighthouse CI run on every pull request asserts a score of 95 or more for performance, accessibility, best practices and SEO, with a mobile profile, and fails the check below that. ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC1)
- AC2: The Lighthouse run asserts LCP under 2.5 s and fails the check above it. ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC2)
- AC3: An automated accessibility scan (WCAG 2.2 AA rules) runs on the built page in light and dark themes and fails on any violation. ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC3)
- AC4: A JavaScript size budget is enforced on the build output and the check fails when it is exceeded. ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC4)
- AC5: A check fails when the built page references a script, font or other runtime resource from an external origin, or sets a cookie. ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC5)
- AC6: A check fails a pull request that adds an em or en dash to the content file or source code ([NFR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-025.md) AC3). ([EN-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-004.md) AC6)
- AC7: Negative: a test build that loads a script from another origin, or sets a cookie, fails the third-party origin check on the pull request.
