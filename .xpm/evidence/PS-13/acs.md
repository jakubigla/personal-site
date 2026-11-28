# PS-13 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: The build produces a PDF file in the static output without manual steps. ([EN-009](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-009.md) AC1)
- AC2: Changing a fact in the content file and rebuilding changes the same fact in the generated PDF. ([EN-009](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-009.md) AC2)
- AC3: A section switched off by its flag is absent from the PDF. ([EN-009](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-009.md) AC3)
- AC4: The PDF text is selectable (not an image) and contains no real client name. ([EN-009](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-009.md) AC4)
- AC5: Every pull request, docs-only ones included, runs the build and test pipeline. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC1)
- AC6: [post-merge] A merge to main builds, tests and deploys the site, and the change is served from the live domain afterwards. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC2)
- AC7: [post-merge] A failing build or test on main stops the deploy and leaves the previous version live. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC3)
- AC8: The deploy authenticates to AWS through GitHub OIDC; no long-lived key exists in the repo or its CI settings. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC4)
- AC9: [post-merge] A change merged to main is served from the live domain within 10 min of the merge. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC5)
- AC10: [post-merge] The deploy job waits for the CloudFront invalidation to complete and reports success only after it has. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC6)
- AC11: [post-merge] Content-hashed assets are served with Cache-Control "public, max-age=31536000, immutable", and HTML is served with a max-age of 300 s or less. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC7)
- AC12: A deploy uploads the new hashed assets before the HTML and keeps the previous release's hashed assets in the same run, so a visitor holding the old HTML still loads every asset it references. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC8)
- AC13: The page offers a link to download the CV as a PDF. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC1)
- AC14: The PDF is generated from the content file during the build; no hand-maintained PDF is committed. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC2)
- AC15: Changing a fact in the content file changes both the page and the PDF. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC3)
- AC16: [post-merge] The 2020 CV PDF is no longer served. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC4)
- AC17: [post-merge] A request for the 2020 CV PDF's old URL (/files/jakub_igla_cv.pdf, /files/jakubigla_cv.pdf, or any other .pdf path) returns a permanent redirect (HTTP 301) to the current CV PDF. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC5)
- AC18: [post-merge] A request to https://www.jacops.pl/ returns a permanent redirect to https://jacops.pl/. ([FR-029](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-029.md) AC1)
- AC19: [post-merge] The redirect keeps the request path. ([FR-029](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-029.md) AC2)
- AC20: [post-merge] A request to http://www.jacops.pl/ ends on https://jacops.pl/. ([FR-029](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-029.md) AC3)
- AC21: Negative: a deploy started from a pull request or any branch other than main cannot assume the deploy role and publishes nothing.
