# PS-106 acceptance criteria

Source: assumed by an autonomous seat and not yet confirmed.

## Acceptance Criteria

- AC1: A certification whose content-file entry configures a badge file and a verification URL shows its badge image beside its name, and the name stays real HTML text. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC1)
- AC2: Each badge image links to its certification's verification page on the issuer's site. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC2)
- AC3: Each badge image is served from the site's own origin. The page loads no badge-platform embed script and no remotely hosted badge image. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC3)
- AC4: Each badge image has an explicit width and height and alt text that names the credential and its issuer. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC4)
- AC5: A certification with no badge file configured renders as text only, with no broken image and no empty placeholder. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC5)
- AC6: A lapsed certification is removed from the content file and does not appear on the page or in the CV PDF. No lapsed certification is ever shown as current. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC6)
- AC7: [po-signoff] Each badge file is the unaltered image issued to Jakub, resized only in proportion and never cropped, recoloured or redrawn. ([FR-034](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-034.md) AC7)
- AC8: A certification entry may carry an expiry field holding an ISO date or the literal `never`; a build whose content file lists a passed date exits non-zero and the error names that entry; a future date builds, and `never` builds. (ADR-0019)
