# PS-11 acceptance criteria

Source: confirmed by the operator.

## Acceptance Criteria

- AC1: The proof strip shows between 4 and 6 items, each read from the content file. ([FR-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-004.md) AC1)
- AC2: Each item has a value and a short label that are real HTML text. ([FR-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-004.md) AC2)
- AC3: Changing a proof item in the content file changes the rendered strip without any layout code change. ([FR-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-004.md) AC3)
- AC4: No proof item names a client or combines facts that identify one. ([FR-004](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-004.md) AC4)
- AC5: The timeline lists every career entry from the content file, newest first. ([FR-010](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-010.md) AC1)
- AC6: [po-signoff] Each entry shows the employer or company, the years and a short description. ([FR-010](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-010.md) AC2)
- AC7: On a desktop-width viewport the entry cards alternate left and right of a centre line, with a node dot on the line per role. ([FR-010](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-010.md) AC3)
- AC8: On a 360 px wide viewport the entries show in a single column. ([FR-010](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-010.md) AC4)
- AC9: With JavaScript off the full timeline, including the centre line, is visible. ([FR-010](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-010.md) AC5)
- AC10: The footer shows a "How this site was built" note stating the site was built by AI agents under Jakub's own delivery framework. ([FR-020](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-020.md) AC1)
- AC11: The note links to the site's public GitHub repository. ([FR-020](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-020.md) AC2)
- AC12: The note does not name the delivery framework. ([FR-020](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-020.md) AC3)
- AC13: The footer shows the legal entity "Jakub Igla JacOps". ([FR-021](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-021.md) AC1)
- AC14: The footer shows a short privacy note stating there are no cookies and no tracking. ([FR-021](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-021.md) AC2)
- AC15: The legal entity and privacy note are read from the content file. ([FR-021](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-021.md) AC3)
- AC16: The footer shows the company tax number (NIP) next to the legal entity, read from the content file. ([FR-021](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-021.md) AC4)
- AC17: Negative: a proof item in the content file that holds a term from the client-name denylist fails CI without printing the term.
