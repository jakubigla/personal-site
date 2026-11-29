# PS-12 acceptance criteria

Source: assumed by an autonomous seat and not yet confirmed.

## Acceptance Criteria

- AC1: The built HTML contains title, meta description, canonical URL, og:title, og:description, og:image, og:url and og:type tags whose values come from the content file. ([EN-008](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-008.md) AC1)
- AC2: The Open Graph image is served from the site's own origin at 1200 x 627 pixels ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC5) and its URL in og:image is absolute. ([EN-008](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-008.md) AC2)
- AC3: The page contains a JSON-LD Person block that parses as valid schema.org Person data. ([EN-008](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-008.md) AC3)
- AC4: A link preview check (for example a card validator or a scripted parse of the built head) shows the expected title, description and image. ([EN-008](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/en/EN-008.md) AC4)
- AC5: The page has a title and a meta description read from the content file. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC1)
- AC6: The page has Open Graph title, description, url and image tags, and the image URL is absolute and returns the image. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC2)
- AC7: The page has valid JSON-LD of type Person with name, job title and links to LinkedIn and GitHub. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC3)
- AC8: [po-signoff] The LinkedIn Post Inspector shows a card with the title, description and image. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC4)
- AC9: The Open Graph image is 1200 x 627 px, PNG or JPEG, under 5 MB, and the page declares og:image:width 1200 and og:image:height 627. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC5)
- AC10: The build generates the Open Graph image from the content file (name and headline), and no hand-made preview image is committed. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC6)
- AC11: [post-merge] Changing the headline in the content file changes the Open Graph image after the next deploy. ([FR-024](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-024.md) AC7)
- AC12: With the system set to dark, the page shows the dark (deep navy) theme. ([FR-027](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-027.md) AC1)
- AC13: With the system set to light, the page shows the light theme with the graph in ink on paper. ([FR-027](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-027.md) AC2)
- AC14: Changing the system setting while the page is open switches the theme without a reload. ([FR-027](https://github.com/jakubigla/personal-site/blob/main/.xpm/catalog/fr/FR-027.md) AC3)
