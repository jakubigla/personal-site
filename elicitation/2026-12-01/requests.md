# Raised requests

The PO's requests, verbatim. Refine only what they touch; the rest of the catalog stands.

## RQ-002 (soon)

About: FR-025, FR-026, FR-029

```text
AC17 fails live: https://jacops.pl/files/jakub_igla_cv.pdf returns 403, not a 301 to the current CV PDF (AC16 old PDF is gone, fine). Also AC20: http://www.jacops.pl/ takes two hops (301 to https://www.jacops.pl/, then to the apex) - fine if it ends on https://jacops.pl/. Re-check the other post-merge ACs against the live site: AC6, AC9, AC18, AC19 look met now (deploy at 12:45 served, www 301 keeps the path, HTML max-age=300); check AC10 and the hashed-asset cache header in AC11.
```
