# Design direction: Editorial Stage

The look and feel every UI ticket builds on. The tokens live in one file,
`apps/web/src/design/tokens.css`, which the base layout imports; nothing else defines a colour,
type size, space, radius, shadow, easing or duration.

## Approval

- Direction: approved by the site owner at the design gate on 2026-11-27 (round 1 options A, B
  and C; the owner picked C, "Editorial Stage"). The working record is
  `.xpm/design/design-direction/` (`direction.md`, `tokens.json`, `screens.json`).
- Mockups: the hero, one work card and the mobile hero were approved by the site owner at the
  design gate on 2026-11-29. They are kept in `docs/design/mockups/`.

| Mockup    | Desktop                         | Mobile                         |
| --------- | ------------------------------- | ------------------------------ |
| Hero      | `mockups/hero@desktop.png`      | `mockups/hero@mobile.png`      |
| Work card | `mockups/work-card@desktop.png` | `mockups/work-card@mobile.png` |

The mockups use a placeholder name and no portrait: the portrait slot is initials or an abstract
shape, never a stock photo or a generated face. No client name or logo appears in any of them.

## The direction

A calm, senior, cinematic page. Each scroll step makes one big statement set in a serif
(Fraunces) beside one moving object. The dark theme is a warm near-black stage with ivory text
and a single coral accent; the light theme is warm ivory paper with ink text and a brick-red
accent, and follows the system setting. Body text, labels and buttons are Manrope. Corners are
softly rounded, shadows soft, spacing generous.

Proof is stated in words (years, roles, the kind of work), never as counts of catalogs,
datasets or certifications, and no labelled flow diagram appears.

Techniques taken from the references are the ideas only (a flat sheet that tilts back into a
dark space, data that outgrows its frame, one idea per step); no asset, copy or layout is copied.

## Tokens

| Group    | Tokens                                                                                                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Colour   | `--bg`, `--surface`, `--text`, `--muted`, `--accent`, `--on-accent`, `--border`, each with a dark and a light value                                                                        |
| Type     | `--font-heading`, `--font-body`, `--text-xs` 12, `--text-sm` 14, `--text-base` 16, `--text-md` 19, `--text-lg` 24, `--text-xl` 26, `--text-2xl` 36, `--text-3xl` 40, `--text-hero` 68 (px) |
| Spacing  | `--space-1` to `--space-8`: 4, 8, 12, 16, 24, 32, 48, 72 (px)                                                                                                                              |
| Radius   | `--radius-sm` 4, `--radius-md` 10, `--radius-lg` 16 (px)                                                                                                                                   |
| Shadow   | `--shadow-sm`, `--shadow-md`, `--shadow-lg`, with a dark and a light value                                                                                                                 |
| Easing   | `--ease-standard` for reveals, `--ease-stage` for the sheet and camera moves                                                                                                               |
| Duration | `--duration-fast` 150, `--duration-base` 300, `--duration-slow` 600, `--duration-stage` 900, `--duration-follow` 220 (the constellation graph's follow time) (ms)                          |

Every duration stays between 150 and 900 ms; only the Act 1 sequence may fall outside that range
and it does not use a shared token.

## Contrast

Text on background pairs meet WCAG 2.2 AA (4.5:1) in both themes: text, muted and accent on bg
and on surface, and on-accent on accent. `apps/web/src/design/tokens.test.ts` computes each pair
from `tokens.css` and fails when one drops below the bar.
