# PS-91 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: Every content-hashed asset served from the live domain carries Cache-Control "public, max-age=31536000, immutable", including the hashed assets kept from earlier releases. Hashed assets uploaded before this header was set are re-stamped once with a metadata-replacing copy, so a sample of any hashed asset the live HTML references shows the header. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC10)
- AC2: The deploy run's log shows the CloudFront invalidation reached status Completed before the run reported success. A request to the live domain made right after the run returns the HTML that run uploaded, not the previous release's HTML. ([FR-025](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-025.md) AC11)
- AC3: On the live site, each named 2020 CV path (https://jacops.pl/files/jakub_igla_cv.pdf and https://jacops.pl/files/jakubigla_cv.pdf) and any other request path ending in .pdf (any letter case), apart from /cv.pdf, returns HTTP 301 with Location https://jacops.pl/cv.pdf. This holds for the same paths on www.jacops.pl. A 403 or 404 on any of these paths fails this check. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC6)
- AC4: A request to https://jacops.pl/cv.pdf returns HTTP 200 with the current CV PDF and no redirect. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC7)
- AC5: The post-deploy live check requests https://jacops.pl/files/jakub_igla_cv.pdf after every deploy and fails the deploy run when the answer is not a 301 to https://jacops.pl/cv.pdf. ([FR-026](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-026.md) AC8)
- AC6: Negative: the live check step in the deploy job runs with the AWS credentials cleared and installs nothing; a deploy job that runs the live check with an AWS credential in its environment, installs a package, or fetches the script from anything but a SHA-pinned sparse checkout of its own commit is refused by the workflow security check in CI. ([NFR-033](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/nfr/NFR-033.md) AC2)
