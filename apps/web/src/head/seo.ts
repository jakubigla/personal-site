import type { Content } from "../content/schema";

// LinkedIn's large link card is 1.91:1; the build renders the image at exactly this size.
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 627;
export const OG_IMAGE_PATH = "/og.png";

// Everything the head says about the page, derived from the content file so no fact is written twice.
export function buildSeo(content: Content, site: URL) {
  const { hero, contact } = content;
  const canonical = new URL("/", site).href;
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: hero.name,
    jobTitle: hero.role,
    description: hero.value_statement,
    url: canonical,
    sameAs: [contact.linkedin, contact.github],
  };
  return {
    title: `${hero.name} - ${hero.role}`,
    description: hero.value_statement,
    canonical,
    image: new URL(OG_IMAGE_PATH, site).href,
    imageWidth: OG_IMAGE_WIDTH,
    imageHeight: OG_IMAGE_HEIGHT,
    imageAlt: `${hero.name}, ${hero.role}`,
    person,
    // `<` is escaped so a value holding "</script>" cannot end the block early.
    personJson: JSON.stringify(person).replace(/</g, "\\u003c"),
  };
}

// `noindex` marks a page that is not the home page's twin (the 404 page): it keeps only its own
// title and description, tells crawlers to skip it, and carries no canonical, og:url or Person data.
export type Seo = ReturnType<typeof buildSeo> & { noindex?: boolean };

// Astro leaves `<` and `>` raw inside an attribute value; escaping them here keeps a page that
// shows content as text from also carrying it as markup-looking text in the head.
const attr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const meta = (key: "name" | "property", name: string, value: string | number) =>
  `<meta ${key}="${name}" content="${attr(String(value))}">`;

// The preview tags as HTML, so every value goes through one escape.
export function previewTags(seo: Seo): string {
  return [
    `<link rel="canonical" href="${attr(seo.canonical)}">`,
    meta("property", "og:type", "website"),
    meta("property", "og:title", seo.title),
    meta("property", "og:description", seo.description),
    meta("property", "og:url", seo.canonical),
    meta("property", "og:image", seo.image),
    meta("property", "og:image:type", "image/png"),
    meta("property", "og:image:width", seo.imageWidth),
    meta("property", "og:image:height", seo.imageHeight),
    meta("property", "og:image:alt", seo.imageAlt),
    meta("name", "twitter:card", "summary_large_image"),
    `<script type="application/ld+json">${seo.personJson}</script>`,
  ].join("");
}
