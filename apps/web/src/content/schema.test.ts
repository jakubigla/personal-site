import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parse, stringify } from "yaml";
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
      "section_order: [hero, selected_work, how_i_can_help, credentials, how_i_deliver, motion_demo, hero]",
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

  it("keeps the Selected work cards between four and six, each with every field", () => {
    const cards = parseContent(valid).selected_work.cards;
    expect(cards.length).toBeGreaterThanOrEqual(4);
    expect(cards.length).toBeLessThanOrEqual(6);
    for (const card of cards) {
      for (const field of [card.label, card.years, card.problem, card.built, card.outcome]) {
        expect(field.length).toBeGreaterThan(0);
      }
      expect(card.tech.length).toBeGreaterThan(0);
    }
  });

  it("rejects fewer than four or more than six work cards", () => {
    const parsed = parse(valid) as { selected_work: { cards: unknown[] } };
    const withCards = (count: number) =>
      stringify({
        ...parsed,
        selected_work: {
          ...parsed.selected_work,
          cards: Array.from({ length: count }, (_, i) => parsed.selected_work.cards[i % 4]),
        },
      });
    expect(() => parseContent(withCards(3))).toThrow(/selected_work\.cards/);
    expect(() => parseContent(withCards(7))).toThrow(/selected_work\.cards/);
    expect(parseContent(withCards(4)).selected_work.cards).toHaveLength(4);
  });

  it("accepts only the default anonymized labels on a work card", () => {
    const broken = valid.replace(
      /^( {4}- label:) Large European retailer$/m,
      "$1 Some Named Client",
    );
    expect(() => parseContent(broken)).toThrow(/selected_work\.cards\.0\.label/);
  });

  it("lists exactly the four offer items, each saying who it is for and what they get", () => {
    const { items } = parseContent(valid).how_i_can_help;
    expect(items.map((item) => item.title)).toEqual([
      "Platform audit and target architecture",
      "Architect-lead for a platform or data mesh program",
      "Pre-sales and RFP support",
      "Advisory",
    ]);
    for (const item of items) {
      expect(item.for.length).toBeGreaterThan(0);
      expect(item.get.length).toBeGreaterThan(0);
    }
    const parsed = parse(valid) as { how_i_can_help: { items: unknown[] } };
    parsed.how_i_can_help.items.pop();
    expect(() => parseContent(stringify(parsed))).toThrow(/how_i_can_help\.items/);
  });

  it("carries the pre-sales result line verbatim", () => {
    expect(parseContent(valid).how_i_can_help.result_line).toBe(
      "RFP response that won a multi-million contract",
    );
  });

  it("lists the eight certifications and the one SQLDay Lite session", () => {
    const { certifications, speaking } = parseContent(valid).credentials;
    expect(certifications.items.map((item) => item.name)).toEqual([
      "Databricks Data Engineer Associate",
      "Databricks Data Engineer Professional",
      "CKA",
      "Terraform Associate",
      "Azure Solutions Architect Expert",
      "Azure Security Engineer",
      "Azure Administrator",
      "AWS Solutions Architect Associate",
    ]);
    expect(speaking.sessions).toEqual([
      {
        event: "SQLDay Lite 2026",
        place: "Gdansk",
        date: "25 Sep 2026",
        talk: "SQL Server to Databricks Migration - A Practical Guide Using GenAI",
      },
    ]);
  });

  it("accepts a public https URL on a certification and rejects a plain http one", () => {
    const set = (url: string) => valid.replace(/^( {6}- name: CKA)$/m, `$1\n        url: ${url}`);
    expect(
      parseContent(set("https://example.org/verify/1")).credentials.certifications.items[2]?.url,
    ).toBe("https://example.org/verify/1");
    expect(() => parseContent(set("http://example.org/verify/1"))).toThrow(/certifications/);
  });
});
