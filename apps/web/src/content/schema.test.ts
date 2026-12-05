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

  it("states the hero value statement", () => {
    expect(parseContent(valid).hero.value_statement).toBe(
      "I design data platforms, mainly on Databricks, and lead the teams that run them.",
    );
  });

  it("rejects a motion demo entry and names it", () => {
    expect(() => parseContent(`${valid}motion_demo:\n  title: Any\n`)).toThrow(/motion_demo/);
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
      const two = valid.replace(/^( {4}- value: 6-7 years\n)/m, "$1      breakout: true\n");
      expect(() => parseContent(two)).toThrow(/proof\.items/);
    });

    const shipped = () => parseContent(valid).proof.items;
    const shippedItem = (value: string) => shipped().find((item) => item.value === value);

    it("names the resident architect title as held today", () => {
      expect(shippedItem("RSA")?.label).toBe(
        "Resident Solutions Architect, Databricks Professional Services",
      );
      expect(JSON.stringify(shipped())).not.toMatch(/\bformer\b/i);
    });

    it("describes the teams led in words, with no headcount", () => {
      expect(shippedItem("Large teams")?.label).toBe("platform teams and programs I lead");
      expect(JSON.stringify(shippedItem("Large teams"))).not.toMatch(/\d/);
      expect(JSON.stringify(shipped())).not.toMatch(/engineers led/i);
    });

    it("breaks out the years in technology and nothing else", () => {
      expect(shipped().filter((item) => item.breakout)).toEqual([
        { value: "20 years", label: "in technology", breakout: true },
      ]);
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

  const certificationBadge = (verifyUrl: string, file = "/test-badge.png") =>
    valid.replace(
      /^( {6}- name: CKA)$/m,
      `$1\n        badge: { file: ${file}, verify_url: "${verifyUrl}", alt: CKA badge, width: 64, height: 64 }`,
    );

  it("accepts a certification badge verified on an allowed issuer host", () => {
    for (const host of ["credentials.databricks.com", "www.credly.com", "learn.microsoft.com"]) {
      const content = parseContent(certificationBadge(`https://${host}/abc`));
      expect(content.credentials.certifications.items[2]?.badge?.verify_url).toBe(
        `https://${host}/abc`,
      );
    }
  });

  it("rejects a certification badge verified anywhere else or not self-hosted", () => {
    for (const bad of [
      "https://example.org/abc",
      "https://credentials.databricks.com.example.org/abc",
      "http://www.credly.com/abc",
    ]) {
      expect(() => parseContent(certificationBadge(bad))).toThrow(/items\.2\.badge\.verify_url/);
    }
    expect(() =>
      parseContent(certificationBadge("https://www.credly.com/abc", "//images.credly.com/a.png")),
    ).toThrow(/items\.2\.badge\.file/);
  });

  const withCka = (line: string) => valid.replace(/^( {6}- name: CKA)$/m, `$1\n        ${line}`);

  it("accepts a certification expiry that is a future date, today or never", () => {
    const today = new Date().toISOString().slice(0, 10);
    for (const expiry of ["2999-01-01", today, "never"]) {
      const content = parseContent(withCka(`expiry: ${expiry}`));
      expect(content.credentials.certifications.items[2]?.expiry).toBe(expiry);
    }
  });

  it("rejects a passed certification expiry, naming the entry", () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    expect(() => parseContent(withCka(`expiry: ${yesterday}`))).toThrow(
      `items.2.expiry: CKA expired on ${yesterday}`,
    );
  });

  it("rejects an expiry that is neither an ISO date nor never", () => {
    for (const bad of ["soon", "31/01/2999", "2999-02-30"]) {
      expect(() => parseContent(withCka(`expiry: ${bad}`))).toThrow(/items\.2\.expiry/);
    }
  });

  it("rejects a certification with both a url and a badge, which would give it two links", () => {
    const both = certificationBadge("https://www.credly.com/abc").replace(
      /^( {6}- name: CKA)$/m,
      "$1\n        url: https://example.org/cka",
    );
    expect(() => parseContent(both)).toThrow(/items\.2\.url/);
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
      "section_order: [hero, proof_strip, selected_work, how_i_can_help, how_i_deliver, timeline, credentials, hero]",
    );
    expect(() => parseContent(repeated)).toThrow(/section_order/);
  });

  it("shows the contact email as the hero button text, so the address is written once", () => {
    expect(parseContent(valid).hero.primary_link.label).toBe("jakub.igla@gmail.com");
    const changed = valid.replace(/^( {2}email:).*$/m, "$1 someone@example.org");
    const link = parseContent(changed).hero.primary_link;
    expect(link).toEqual({
      to: "email",
      label: "someone@example.org",
      href: "mailto:someone@example.org",
    });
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
    }
  });

  it("requires at least one tech pill on every work card", () => {
    const parsed = parse(valid) as { selected_work: { cards: { tech?: string[] }[] } };
    delete parsed.selected_work.cards[0].tech;
    expect(() => parseContent(stringify(parsed))).toThrow(/selected_work\.cards\.0\.tech/);
    parsed.selected_work.cards[0].tech = [];
    expect(() => parseContent(stringify(parsed))).toThrow(/selected_work\.cards\.0\.tech/);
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

  describe("work card labels", () => {
    type Work = { selected_work: { allowed_labels: string[]; cards: { label: string }[] } };
    const parsed = () => parse(valid) as Work;

    it("accepts only a label listed in the content file's allowed labels", () => {
      const file = parsed();
      file.selected_work.cards[0].label = "Some Named Client";
      expect(() => parseContent(stringify(file))).toThrow(/selected_work\.cards\.0\.label/);
    });

    it("takes a new label once the content file allows it, with no script change", () => {
      const file = parsed();
      file.selected_work.allowed_labels.push("A Cleared Label");
      file.selected_work.cards[0].label = "A Cleared Label";
      expect(parseContent(stringify(file)).selected_work.cards[0].label).toBe("A Cleared Label");
    });

    it("keeps the label text out of the schema: it lives in the content file alone", () => {
      const schema = readFileSync(new URL("./schema.ts", import.meta.url), "utf8");
      const { allowed_labels } = parseContent(valid).selected_work;
      expect(allowed_labels.length).toBeGreaterThan(0);
      for (const label of allowed_labels) expect(schema).not.toContain(label);
    });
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

  it("rejects a result line under How I can help and names it", () => {
    const broken = valid.replace(/^how_i_can_help:\n/m, "how_i_can_help:\n  result_line: Any\n");
    expect(() => parseContent(broken)).toThrow(/result_line/);
  });

  it("lists the eight certifications and speaking as one line", () => {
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
    expect(speaking).toEqual({
      title: "Speaking",
      line: "Public speaker at conferences, for example SQLDay.",
    });
  });

  it("accepts a public https URL on a certification and rejects a plain http one", () => {
    const set = (url: string) => valid.replace(/^( {6}- name: CKA)$/m, `$1\n        url: ${url}`);
    expect(
      parseContent(set("https://example.org/verify/1")).credentials.certifications.items[2]?.url,
    ).toBe("https://example.org/verify/1");
    expect(() => parseContent(set("http://example.org/verify/1"))).toThrow(/certifications/);
  });
});

describe("the graph's practice areas and the cards' link to them", () => {
  type File = {
    graph: { practice_areas: { id: string; label: string }[] };
    selected_work: { cards: { graph_area: string }[] };
  };

  it("holds the five practice areas from the brief, each named once", () => {
    const areas = parseContent(valid).graph.practice_areas;
    expect(areas.map((a) => a.id)).toEqual([
      "governance",
      "self-service",
      "iac",
      "streaming",
      "ai-delivery",
    ]);
    expect(areas.map((a) => a.label)).toEqual([
      "Governance and Unity Catalog at scale",
      "Self-service platforms from declarative config",
      "Infrastructure as code",
      "Streaming platforms",
      "AI-assisted engineering and delivery",
    ]);
  });

  it("rejects a practice area list that drops or repeats an area", () => {
    const file = parse(valid) as File;
    file.graph.practice_areas.pop();
    expect(() => parseContent(stringify(file))).toThrow(/practice_areas/);
    const repeated = parse(valid) as File;
    repeated.graph.practice_areas[4] = { ...repeated.graph.practice_areas[0] };
    expect(() => parseContent(stringify(repeated))).toThrow(/practice_areas/);
  });

  it("gives every work card the area of the graph it relates to", () => {
    for (const card of parseContent(valid).selected_work.cards) {
      expect(card.graph_area).toMatch(/^(governance|self-service|iac|streaming|ai-delivery)$/);
    }
  });

  it("rejects a card that names no area or one the graph does not have", () => {
    const missing = parse(valid) as { selected_work: { cards: Record<string, unknown>[] } };
    delete missing.selected_work.cards[0].graph_area;
    expect(() => parseContent(stringify(missing))).toThrow(/selected_work\.cards\.0\.graph_area/);
    const unknown = parse(valid) as File;
    unknown.selected_work.cards[1].graph_area = "no-such-area";
    expect(() => parseContent(stringify(unknown))).toThrow(/selected_work\.cards\.1\.graph_area/);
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
