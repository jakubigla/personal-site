import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ContentError, parseContent } from "./load";

const valid = readFileSync(new URL("../../content/en.yaml", import.meta.url), "utf8");

describe("content file", () => {
  it("accepts the committed content file", () => {
    const content = parseContent(valid);
    expect(content.hero.role.length).toBeGreaterThan(0);
  });

  it("keeps the How I deliver flag present and off", () => {
    expect(parseContent(valid).sections.how_i_deliver).toBe(false);
  });

  it("rejects a missing required field and names it", () => {
    const broken = valid.replace(/^ {2}role:.*$/m, "");
    expect(() => parseContent(broken)).toThrow(ContentError);
    expect(() => parseContent(broken)).toThrow(/hero\.role/);
  });

  it("rejects an unknown section flag and names it", () => {
    const broken = valid.replace(/^sections:\n/m, "sections:\n  surprise: true\n");
    expect(() => parseContent(broken)).toThrow(/surprise/);
  });

  it("rejects a link to a contact fact that does not exist and names it", () => {
    const broken = valid.replace(/^( {4}to:) linkedin$/m, "$1 mastodon");
    expect(() => parseContent(broken)).toThrow(/hero\.secondary_link\.to/);
  });

  it("rejects text that is not YAML with a readable error", () => {
    expect(() => parseContent("sections: [unclosed")).toThrow(ContentError);
  });

  it("accepts a badge only with a verification URL on credentials.databricks.com", () => {
    const withBadge = valid.replace(
      /^champion:\n/m,
      "champion:\n  badge:\n    file: /champion.png\n    verify_url: https://credentials.databricks.com/abc\n    alt: Databricks Champion badge\n    width: 64\n    height: 64\n",
    );
    expect(parseContent(withBadge).champion.badge?.file).toBe("/champion.png");
    const elsewhere = withBadge.replace(
      "https://credentials.databricks.com/abc",
      "https://example.org/abc",
    );
    expect(() => parseContent(elsewhere)).toThrow(/champion\.badge\.verify_url/);
  });

  it("ships with no badge configured", () => {
    expect(parseContent(valid).champion.badge).toBeUndefined();
  });

  it("allows the portrait path to be absent and builds the alt text from the name", () => {
    const portrait = parseContent(valid).portrait;
    expect(portrait.path).toBeUndefined();
    expect(portrait.alt).toBe("Portrait of Jakub Igla");
  });

  it("accepts only site paths for the portrait and badge files", () => {
    const set = (path: string) => valid.replace(/^portrait: \{\}$/m, `portrait:\n  path: ${path}`);
    expect(parseContent(set("/portrait.jpg")).portrait.path).toBe("/portrait.jpg");
    for (const bad of ["//evil.example/x.png", "/../secret.png", "/a/../b.png"]) {
      expect(() => parseContent(set(bad))).toThrow(/portrait\.path/);
    }
  });

  it("requires the section order to list each section once", () => {
    const broken = valid.replace(/^section_order:.*$/m, "section_order: [hero, hero]");
    expect(() => parseContent(broken)).toThrow(/section_order/);
    const repeated = valid.replace(
      /^section_order:.*$/m,
      "section_order: [hero, how_i_deliver, motion_demo, hero]",
    );
    expect(() => parseContent(repeated)).toThrow(/section_order/);
  });

  it("shows the contact email as the hero button text, so the address is written once", () => {
    expect(parseContent(valid).hero.primary_link.label).toBe("jakub.igla@gmail.com");
    const changed = valid.replace(/^( {2}email:).*$/m, "$1 someone@example.org");
    const link = parseContent(changed).hero.primary_link;
    expect(link).toEqual({ label: "someone@example.org", href: "mailto:someone@example.org" });
  });

  it("requires a label on a link that does not go to email", () => {
    const broken = valid.replace(/^ {4}label: LinkedIn\n/m, "");
    expect(() => parseContent(broken)).toThrow(/hero\.secondary_link\.label/);
  });
});
