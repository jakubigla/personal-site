# PS-10 acceptance criteria

Source: taken from the ticket as written.

## Acceptance Criteria

- AC1: Champion status is rendered as text wherever it appears.
- AC2: When no badge file is configured in the content file, the page ships with no badge image and nothing broken in its place.
- AC3: When the official badge file and its verification URL are configured, the badge image renders and links to the verification page on credentials.databricks.com.
- AC4: The repo contains no Databricks logo or badge other than the official credential file.
- AC5: At launch the portrait slot shows an on-brand placeholder graphic such as initials or an abstract avatar.
- AC6: The placeholder is not a photograph and not a generated face.
- AC7: Changing the single portrait path in the content file replaces the placeholder with the given image, with no layout code change.
- AC8: The portrait image has meaningful alternative text.
- AC9: The contact section shows a mailto link to jakub.igla@gmail.com.
- AC10: The contact section links to https://www.linkedin.com/in/jakubigla and https://github.com/jacops.
- AC11: The page has no contact form, no scheduling link and makes no request to a backend.
- AC12: The contact values are read from the content file.
- AC13: The email address appears unobfuscated in the served HTML as a plain mailto link, and the link works with JavaScript off.
- AC14: All visible copy, numbers, links and section order come from the single content file.
- AC15: Setting a section's flag to off removes that section from the built page; setting it on shows it.
- AC16: Changing any fact in the content file changes the built page without editing layout code.
- AC17: A content file that does not match its schema fails the build with a message naming the bad field.
- AC18: The content file has a "How I deliver" section flag, set to off at launch.
- AC19: With the flag off, the built page shows no "How I deliver" section and no empty gap.
- AC20: The layout has a slot that renders the section when the flag is on and content is supplied.
