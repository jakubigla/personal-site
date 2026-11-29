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

  describe("proof strip", () => {
    const item = (n: number) => `    - value: "V${n}"\n      label: "Label ${n}"\n`;
    const withProof = (count: number) =>
      valid.replace(
        /^proof:\n {2}items:\n(?: {4}.*\n| {6}.*\n)+/m,
        `proof:\n  items:\n${Array.from({ length: count }, (_, i) => item(i + 1)).join("")}`,
      );

    it("holds between 4 and 6 items from the content file", () => {
      const items = parseContent(valid).proof.items;
      expect(items.length).toBeGreaterThanOrEqual(4);
      expect(items.length).toBeLessThanOrEqual(6);
    });

    it("accepts the 4 and 6 item edges", () => {
      expect(parseContent(withProof(4)).proof.items).toHaveLength(4);
      expect(parseContent(withProof(6)).proof.items).toHaveLength(6);
    });

    it("rejects 3 and 7 items and names the list", () => {
      expect(() => parseContent(withProof(3))).toThrow(/proof\.items/);
      expect(() => parseContent(withProof(7))).toThrow(/proof\.items/);
    });

    it("names the breakout figure in the content file, at most one", () => {
      const items = parseContent(valid).proof.items;
      expect(items.filter((item) => item.breakout)).toHaveLength(1);
      const none = valid.replace(/^ {6}breakout: true\n/m, "");
      expect(parseContent(none).proof.items.some((item) => item.breakout)).toBe(false);
      const two = valid.replace(/^( {4}- value: 20 years\n)/m, "$1      breakout: true\n");
      expect(() => parseContent(two)).toThrow(/proof\.items/);
    });

    it("gives every item a value and a label", () => {
      for (const { value, label } of parseContent(valid).proof.items) {
        expect(value.length).toBeGreaterThan(0);
        expect(label.length).toBeGreaterThan(0);
      }
    });
  });

  describe("timeline", () => {
    it("lists the career entries newest first", () => {
      const entries = parseContent(valid).timeline.entries;
      expect(entries.length).toBeGreaterThan(1);
      const starts = entries.map((e) => e.start);
      expect(starts).toEqual([...starts].sort((a, b) => b - a));
    });

    it("sorts by start year when the file lists oldest first", () => {
      const reversed = reverseEntries(valid);
      const starts = parseContent(reversed).timeline.entries.map((e) => e.start);
      expect(starts).toEqual([...starts].sort((a, b) => b - a));
    });

    it("shows the years as a range, ending in now for a current role", () => {
      const years = parseContent(valid).timeline.entries.map((e) => e.years);
      expect(years[0]).toMatch(/^\d{4}-now$/);
      expect(years.slice(1).every((y) => /^\d{4}-\d{4}$/.test(y))).toBe(true);
    });

    it("rejects an entry that ends before it starts", () => {
      // Inside the year bounds, so only the end-after-start rule can reject it.
      const broken = valid.replace(/^( {6}end: )2025$/m, "$12019");
      expect(broken).not.toBe(valid);
      expect(() => parseContent(broken)).toThrow(/timeline\.entries\.1: end is before start/);
    });

    it("parses a role with and without a description", () => {
      const withDescription = valid.replace(
        /^( {4}- employer: Xebia\n {6}start: \d+)$/m,
        "$1\n      description: A fixture line about the role.",
      );
      expect(withDescription).not.toBe(valid);
      const entries = parseContent(withDescription).timeline.entries;
      expect(entries.find((e) => e.employer === "Xebia")?.description).toBe(
        "A fixture line about the role.",
      );
      expect(entries.some((e) => e.description === undefined)).toBe(true);
      expect(() => parseContent(valid)).not.toThrow();
    });

    it("ends the current role's years with the label from the content file", () => {
      const relabelled = valid.replace(/^( {2}current_label:).*$/m, "$1 present");
      expect(parseContent(relabelled).timeline.entries[0].years).toMatch(/^\d{4}-present$/);
    });
  });
  describe("footer", () => {
    it("rejects a tax number whose checksum fails", () => {
      const nip = parseContent(valid).footer.nip;
      const typo = `${nip.slice(0, 9)}${(Number(nip[9]) + 1) % 10}`;
      expect(() => parseContent(valid.replace(nip, typo))).toThrow(/footer\.nip/);
    });

    it("resolves the built note's link from the contact facts", () => {
      const note = parseContent(valid).footer.built_note;
      expect(note.href).toMatch(/^https:\/\/github\.com\//);
      expect(note.text.length).toBeGreaterThan(0);
    });

    it("rejects a repository link that is not https", () => {
      const broken = valid.replace(/^( {2}repo:).*$/m, "$1 http://github.com/x/y");
      expect(() => parseContent(broken)).toThrow(/contact\.repo/);
    });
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

function reverseEntries(source: string): string {
  const [head, rest] = source.split(/^ {2}entries:\n/m);
  const [list, ...tail] = rest.split(/^(?=\S)/m);
  const blocks = list
    .split(/^(?= {4}- )/m)
    .filter(Boolean)
    .reverse();
  return `${head}  entries:\n${blocks.join("")}${tail.join("")}`;
}
