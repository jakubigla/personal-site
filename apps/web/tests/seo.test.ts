import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  buildSeo,
  previewTags,
} from "../src/head/seo";
import { parseContent } from "../src/content/load";

const content = parseContent(readFileSync(join(__dirname, "../content/en.yaml"), "utf8"));
const site = new URL("https://example.test");

describe("buildSeo", () => {
  const seo = buildSeo(content, site);

  it("takes title and description from the content file", () => {
    expect(seo.title).toBe(`${content.hero.name} - ${content.hero.role}`);
    expect(seo.description).toBe(content.hero.value_statement);
  });

  it("builds an absolute canonical URL and an absolute image URL on the site's own origin", () => {
    expect(seo.canonical).toBe("https://example.test/");
    expect(seo.image).toBe(`https://example.test${OG_IMAGE_PATH}`);
    expect([seo.imageWidth, seo.imageHeight]).toEqual([OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT]);
    expect([OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT]).toEqual([1200, 627]);
  });

  it("describes a schema.org Person with name, job title, description and both profile links", () => {
    expect(seo.person).toEqual({
      "@context": "https://schema.org",
      "@type": "Person",
      name: content.hero.name,
      jobTitle: content.hero.role,
      description: content.hero.value_statement,
      url: "https://example.test/",
      sameAs: [content.contact.linkedin, content.contact.github],
    });
  });

  it("reads the Person description from the hero value statement, not a copy of it", () => {
    const restated = buildSeo(
      { ...content, hero: { ...content.hero, value_statement: "A different value line." } },
      site,
    );
    expect(restated.person.description).toBe("A different value line.");
    expect(JSON.parse(restated.personJson).description).toBe("A different value line.");
  });

  it("serialises JSON-LD so content can never close the script element", () => {
    const hostile = buildSeo(
      { ...content, hero: { ...content.hero, role: "</script><b>x" } },
      site,
    );
    expect(hostile.personJson).not.toContain("<");
    expect(JSON.parse(hostile.personJson).jobTitle).toBe("</script><b>x");
  });

  it("escapes markup in content inside the head tags", () => {
    const hostile = buildSeo({ ...content, hero: { ...content.hero, role: '<b>"x"</b>' } }, site);
    const tags = previewTags(hostile);
    expect(tags).toContain('content="Jakub Igla - &lt;b&gt;&quot;x&quot;&lt;/b&gt;"');
    expect(tags).not.toContain("<b>");
  });
});
