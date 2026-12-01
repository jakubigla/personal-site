# PS-92 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: A request to http://www.jacops.pl/<path> reaches https://jacops.pl/<path> in at most two hops, each an HTTP 301 (HTTPS first, then the apex). The path and query are kept, and the chain ends on the https apex. ([FR-029](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-029.md) AC4)
