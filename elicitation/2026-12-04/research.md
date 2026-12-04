# Elicitation research

## Queries

- `personal consulting website certification badge images best practice` - sent
- `digital credential badge image usage guidelines share on personal website` - sent
- `cloud certification badge logo usage trademark guidelines` - sent
- `scroll-driven animation accessibility prefers-reduced-motion` - sent
- `alt text for certification badge images accessibility` - sent
- `consultant website public speaking section best practice` - sent
- `B2B consultant website credibility vague claims versus specific proof` - sent
- `expired IT certification badge still shown on resume or website` - sent

## Findings

- Issuers that allow a badge on a personal website ask for the full, unaltered badge image with clear space, resized only in proportion, never cropped, recoloured or redrawn ([Digital badge guidelines - an enterprise software vendor's brand standards](https://www.redhat.com/en/about/brand/standards/digital-badges))
- A badge image should sit beside the credential's full name in text and link to the issuer's verification page; the badge should not dominate the holder's own name or imply endorsement by the issuer ([Can I use a badge image on a printed business card - a standards body help centre](https://help.opengroup.org/hc/en-us/articles/35240005433874-Can-I-Use-a-Credly-Badge-Image-on-a-Printed-Business-Card))
- Badge platforms offer embed code that loads the badge from their servers; on this site that would add a third-party runtime origin, so any badge must be a self-hosted file of the issued image ([Sharing your digital badges - a university guide](https://information-services.ed.ac.uk/learning-technology/more-about-learning-technology/badged-open-digital-badges/guidance-and-0/sharing-your-badge))
- Certification marks are usually tied to current program status and an unaltered design; use stops when the holder leaves the program, and some marks need explicit permission beyond stating the certification in text ([Trademark guidelines - a cloud network provider](https://cloudflare.com/trademark))
- Issuers vary, so each issuer's own badge policy decides; several of the eight listed certifications come from different issuers with different rules ([Certification mark usage guidelines - an open source cloud foundation](https://www.cloudfoundry.org/wp-content/uploads/2017/01/CFF_Certification_Mark_Usage_Guidelines.pdf))
- Badge images should be square PNG or SVG that stay legible at small sizes; give explicit width and height so they do not shift the layout ([Recommended specifications for badge images - a learning platform community](https://community.canvaslms.com/t5/Canvas-Badges/Recommended-specifications-for-badge-images/ta-p/528724))
- A badge that conveys a credential is a meaningful image: its alt text names the credential and issuer, or the image is marked decorative when the same name is already adjacent text; a linked badge's alt text describes the link's purpose ([Images and accessibility - a university digital accessibility office](https://wsu.edu/digital-accessibility/core-concepts/images/images-and-accessibility/))
- Expired certifications should be removed or labelled expired, never shown as active; issuers publish verification pages, so a lapsed badge is checkable by any reader ([How to list expiring certifications on a resume](https://www.resumemate.io/blog/how-to-list-expiring-certifications-on-a-resume-examples/))
- A speaking section for a consultant earns trust through evidence of past engagements and a short list of topics; a single line that states the person speaks at conferences, with one or two named examples, is a common lightweight form ([Best practices for public speaking pages](https://www.christopherspenn.com/2020/12/best-practices-for-public-speaking-pages/))
- Buyers read vague or inflated claims as noise; specific, checkable proof carries weight, while an unquantified "big contract" line reads as a superlative ([Why claims without proof are not believed on websites](https://www.leanlabs.com/faq/b2b-websites/why-claims-without-proof-are-not-believed-on-websites))
- Browsers do not force reduced motion on scroll-linked animation; the page must honour prefers-reduced-motion itself, and a JavaScript-driven effect must check the preference and jump to its end state ([prefers-reduced-motion: sometimes less movement is more](https://web.dev/articles/prefers-reduced-motion))
- Scroll-linked motion is motion triggered by user interaction and is in scope of the animation-from-interactions criterion ([Understanding SC 2.3.3 Animation from Interactions](https://w3c.github.io/wcag/understanding/animation-from-interactions.html))
- Codebase: every item in the request lives in the one content file apps/web/content/en.yaml (FR-022, NFR-023), so most changes are content edits plus catalog and test updates ([content file](apps/web/content/en.yaml))
- Codebase, platform focus: the hero line names a single platform in hero.value_statement; the same field feeds the link preview image (og page), the structured-data description (head/seo.ts) and the CV PDF, so a reword reaches FR-024 and FR-026 outputs too; the certifications (two clouds, Kubernetes, IaC) already back a multi-platform claim ([hero section](apps/web/src/sections/Hero.astro))
- Codebase, current title: the proof strip item reads "Former" plus the resident architect title; the wording comes from the brief's fact list and FR-004's Capability text ("former Resident Solutions Architect"), so FR-004's text needs an edit; the role headline and timeline currently show a different current employer, so how both current titles read together is a PO wording call ([FR-004 catalog entry](.xpm/catalog/fr/FR-004.md))
- Codebase, team size: "About 15 platform engineers" is the one breakout figure of FR-005 (the bar that outgrows its card) and is asserted by e2e proof tests; the brief also records "architect-lead for programs of up to 30 people"; replacing the number with words such as "leads large platform teams" leaves FR-005 AC1 without a breakout figure unless another numeric item takes the role ([FR-005 catalog entry](.xpm/catalog/fr/FR-005.md))
- Codebase, contract line: how_i_can_help.result_line is a required schema field, rendered on the page and in the CV, asserted by an e2e test, and mandated word for word by FR-009 AC1; removing it means retiring FR-009 and making the field optional or dropping it; NFR-015 AC4 already forbids any contract value, so removal only tightens that rule ([FR-009 catalog entry](.xpm/catalog/fr/FR-009.md))
- Codebase, badges: certification items carry only name and optional url; the Champion entry already has a badge shape (file, verify_url, alt, width, height) that a per-certification badge could reuse; FR-013 AC4 and NFR-027 allow only the one official Champion credential file and ban any other vendor logo or badge, so badge images per certification need those two entries widened to "the issued credential image per certification, self-hosted, linked to its verification page" ([NFR-027 catalog entry](.xpm/catalog/nfr/NFR-027.md))
- Codebase, speaking: speaking renders one full session card; FR-012 AC3 pins exactly that one session and "no other session"; the request asks instead for a short statement that the owner is a public speaker with examples, which changes FR-012 AC3 and possibly moves the mention nearer the top (NFR-029 cold-read) ([FR-012 catalog entry](.xpm/catalog/fr/FR-012.md))
- Codebase, scroll element: the screenshot is the "Motion engine demo" section (motion_demo, id motion-demo), a scaffold from EN-006 AC1 whose content-file comment says to switch it off once real acts use the engine; acts 1 to 6 are now done, no FR asks for the demo, and it is not in the brief's section list; turning sections.motion_demo off is one line, but e2e motion and sections tests target it and need to move to a real act ([motion demo section](apps/web/src/sections/MotionDemo.astro))
- Codebase, side observation: in the screenshots the background graph's practice-area labels sit under headings and body text (one label is clipped behind a heading), which bears on NFR-003 contrast over the animated background ([NFR-003 catalog entry](.xpm/catalog/nfr/NFR-003.md))

## NFR checklist

| Area | Result | Ref |
|---|---|---|
| security | covered | NFR-017 (badge files self-hosted, no badge-platform embed scripts) |
| privacy-and-compliance | gap | NFR-027 and FR-013 AC4 allow only the Champion credential file; per-certification issued badge images, each issuer's mark rules and expired-credential handling are not covered; NFR-015 covers the contract line |
| performance | covered | NFR-001 (eight extra small images; explicit dimensions to avoid layout shift) |
| availability-and-recovery | likely-n/a | content and copy changes only |
| scalability | likely-n/a | content and copy changes only |
| data-retention-and-backup | likely-n/a | no data stored; credential currency is a content rule under privacy-and-compliance |
| observability | likely-n/a | content and copy changes only |
| accessibility | covered | NFR-003 (badge alt text, contrast), NFR-005 and NFR-008 (scroll motion) |
| internationalisation | likely-n/a | English-only copy changes; NFR-024 unaffected |
| maintainability | covered | NFR-023 (badge paths and new wording live in the content file) |
| portability-and-deployment | likely-n/a | existing static deploy unchanged |
| cost | likely-n/a | a few small static images; NFR-019 unaffected |
