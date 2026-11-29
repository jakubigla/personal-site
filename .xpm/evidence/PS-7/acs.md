# PS-7 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: A demo section on the skeleton page animates with scroll progress using the engine, in a browser with and without native scroll-driven animation support. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC1)
- AC2: With prefers-reduced-motion set, the engine shows final states with opacity-only or no transitions. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC2)
- AC3: With JavaScript disabled, every section renders in its final state and all text is visible. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC3)
- AC4: When low hardware concurrency or device memory is reported, or frame time exceeds budget for one second, the engine switches to the reduced variant. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC4)
- AC5: Loading the page with a section hash such as #work scrolls to that section with its act in the final state. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC5)
- AC6: Animation callbacks stop while the tab is hidden, and the engine never prevents default scrolling. ([EN-006](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-006.md) AC6)
