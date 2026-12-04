import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseContent } from "../src/content/load";
import { budgetViolations, scriptWeight } from "./script-weight";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");
// Facts are read from the committed content, never typed here: the tax number, the contact
// email, the work cards and the offer items.
const facts = parseContent(committed);
const nip = facts.footer.nip;

// A content value as it appears in the HTML: escaped text.
const asHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
// The same, ready to sit inside a RegExp.
const inHtml = (value: string) => asHtml(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A field's lead-in label followed by its value in the same paragraph, so an empty value fails.
const field = (label: string, value: string) =>
  new RegExp(`<strong[^>]*>${inHtml(label)}</strong>\\s+${inHtml(value)}\\s*</p>`);
// The CSP is script-src 'self', so only a script loaded from a file may ship.
// A JSON-LD block is data the browser never runs, so the CSP does not govern it.
const inlineScript = /<script(?![^>]* src=)(?![^>]* type="application\/ld\+json")/i;
const work = mkdtempSync(join(tmpdir(), "site-build-"));

function build(name: string, contentText: string, extraEnv: Record<string, string> = {}) {
  const contentFile = join(work, `${name}.yaml`);
  const outDir = join(work, `${name}-dist`);
  writeFileSync(contentFile, contentText);
  const run = spawnSync("npx", ["astro", "build", "--outDir", outDir], {
    cwd: root,
    // The PDF has its own test file; these builds only read the page, so they skip the browser.
    env: {
      ...process.env,
      CONTENT_FILE: contentFile,
      PUBLIC_DIR: join(work, "public"),
      SKIP_BROWSER_RENDER: "1",
      ...extraEnv,
    },
    encoding: "utf8",
  });
  const html = existsSync(join(outDir, "index.html"))
    ? readFileSync(join(outDir, "index.html"), "utf8")
    : "";
  return { run, outDir, html, output: `${run.stdout}\n${run.stderr}` };
}

// The status line itself: a match inside the champion element, never the headline or other copy.
const CHAMPION_TEXT = (status: string) =>
  new RegExp(`<p class="champion"[^>]*>\\s*<span[^>]*>${status}</span>`);

// Files the content may name must exist under public/. The build checks them in this temporary
// directory (PUBLIC_DIR), so a test never writes into the real public/ that a build ships.
const publicDir = join(work, "public");
function addStandIns() {
  mkdirSync(publicDir, { recursive: true });
  for (const name of ["test-badge.png", "test-portrait.jpg"]) {
    writeFileSync(join(publicDir, name), "stand-in");
  }
}

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("static build", () => {
  let base: ReturnType<typeof build>;
  beforeAll(() => {
    base = build("base", committed);
  });

  it("emits plain static files and nothing that needs a server", () => {
    expect(base.run.status).toBe(0);
    const files = readdirSync(base.outDir, { recursive: true }).map(String);
    expect(files).toContain("index.html");
    // The CDN maps missing paths to /404.html (infra, CKV_PS_005): the build must emit that file.
    expect(files).toContain("404.html");
    expect(files.some((f) => f.endsWith(".css")) || base.html.includes("<style")).toBe(true);
    expect(files.some((f) => /\.(mjs|cjs)$/.test(f) && f.includes("server"))).toBe(false);
  });

  it("renders the headline from the content file", () => {
    const changed = build(
      "headline",
      committed.replace(/^( {2}role:).*$/m, '$1 "A brand new headline"'),
    );
    expect(changed.run.status).toBe(0);
    // Inside the hero's headline element: the role also sits in <title>, so a loose match would
    // survive the headline going.
    expect(changed.html).toMatch(
      /<p class="headline"[^>]*>A brand new headline\. Databricks Partner Champion\.<\/p>/,
    );
    expect(base.html).not.toContain("A brand new headline");
    expect(base.html).toMatch(
      /<p class="headline"[^>]*>Principal Data Platform Architect\. Databricks Partner Champion\.<\/p>/,
    );
  });

  it("makes the person's name the one main heading, and keeps the brand name out of the hero", () => {
    expect(base.html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(base.html).toMatch(/<h1[^>]*>Jakub Igla<\/h1>/);
    const hero = /<header id="hero"[\s\S]*?<\/header>/.exec(base.html)?.[0] ?? "";
    expect(hero).not.toContain("JacOps");
  });

  it("has the hero call to action as real text in the HTML, linking to a contact fact", () => {
    const hero = /<header id="hero"[\s\S]*?<\/header>/.exec(base.html)?.[0] ?? "";
    const email = inHtml(facts.contact.email);
    expect(hero).toMatch(
      new RegExp(`<a class="button primary" href="mailto:${email}"[^>]*>\\s*${email}\\s*</a>`),
    );
    expect(hero).toMatch(new RegExp(`>\\s*${inHtml(facts.hero.value_statement)}\\s*<`));
  });

  describe("selected work", () => {
    const work = () => /<section[^>]*id="work"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";

    it("shows one article per card from the content file, each with every field", () => {
      const { labels, cards } = facts.selected_work;
      const articles = work().match(/<article[\s\S]*?<\/article>/g) ?? [];
      expect(articles).toHaveLength(cards.length);
      cards.forEach((card, i) => {
        const article = articles[i];
        expect(article).toMatch(/class="tile"[^>]*aria-hidden="true"[^>]*><svg/);
        expect(article).toMatch(new RegExp(`<h3[^>]*>${inHtml(card.label)}</h3>`));
        expect(article).toMatch(new RegExp(`class="years"[^>]*>${inHtml(card.years)}</p>`));
        expect(article).toMatch(field(labels.problem, card.problem));
        expect(article).toMatch(field(labels.built, card.built));
        expect(article).toMatch(field(labels.outcome, card.outcome));
        // Pills only for the tools the content names; a card naming none has no pill list.
        const pills = /<ul class="pills"[\s\S]*?<\/ul>/.exec(article)?.[0] ?? "";
        const names = [...pills.matchAll(/<li[^>]*>([^<]*)<\/li>/g)].map((m) => m[1]);
        expect(names).toEqual((card.tech ?? []).map(asHtml));
      });
    });

    it("reads a card's text from the content file", () => {
      const changed = build(
        "card-text",
        committed.replace("A streaming paved road.", "A distinct streaming road."),
      );
      expect(changed.html).toContain("A distinct streaming road.");
      expect(base.html).not.toContain("A distinct streaming road.");
    });

    it("fails the build on a card label that is not in the content file's allowed labels", () => {
      const { label } = facts.selected_work.cards[4];
      const bad = build(
        "card-label",
        committed.replace(`- label: ${label}\n`, "- label: Some Named Client\n"),
      );
      expect(bad.run.status).not.toBe(0);
      expect(bad.output).toMatch(/selected_work\.cards\.4\.label/);
    });

    it("takes the card field labels and the offer item labels from the content file", () => {
      const relabel: [string, string, string][] = [
        ["problem", "Problem.", "Label One."],
        ["built", "Built.", "Label Two."],
        ["outcome", "Outcome.", "Label Three."],
        ["for", "For.", "Label Four."],
        ["get", "You get.", "Label Five."],
      ];
      const changed = build(
        "field-labels",
        relabel.reduce(
          (text, [key, from, to]) =>
            text.replace(
              new RegExp(`^( {4}${key}:) ${from.replace(".", "\\.")}$`, "m"),
              `$1 ${to}`,
            ),
          committed,
        ),
      );
      expect(changed.run.status).toBe(0);
      for (const [, from, to] of relabel) {
        expect(changed.html).toContain(`${to}</strong> `);
        expect(changed.html).not.toContain(`>${from}</strong>`);
        expect(base.html).toContain(`>${from}</strong> `);
      }
    });

    it("is removed while its flag is off", () => {
      const off = build(
        "work-off",
        committed.replace(/selected_work: true/, "selected_work: false"),
      );
      expect(off.run.status).toBe(0);
      expect(off.html).not.toContain('id="work"');
    });
  });

  describe("how I can help", () => {
    const help = () => /<section[^>]*id="help"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";

    it("shows the four offer items, each saying who it is for and what they get", () => {
      const { labels, items } = facts.how_i_can_help;
      const articles = help().match(/<article[\s\S]*?<\/article>/g) ?? [];
      expect(articles).toHaveLength(4);
      items.forEach((item, i) => {
        expect(articles[i]).toMatch(new RegExp(`<h3[^>]*>${inHtml(item.title)}</h3>`));
        expect(articles[i]).toMatch(field(labels.for, item.for));
        expect(articles[i]).toMatch(field(labels.get, item.get));
      });
    });

    it("shows the result line from the content file and no rates, banner or date", () => {
      expect(help()).toContain("RFP response that won a multi-million contract");
      expect(help()).not.toMatch(/for hire|\bavailab|\brates?\b|\$|€|£|per day|per hour/i);
      const changed = build(
        "result-line",
        committed.replace(
          "RFP response that won a multi-million contract",
          "A different result line",
        ),
      );
      expect(changed.html).toContain("A different result line");
      expect(changed.html).not.toContain("RFP response that won");
    });
  });

  describe("certifications and speaking", () => {
    const credentials = () =>
      /<section[^>]*id="credentials"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";

    it("lists the eight certifications and only the SQLDay Lite session", () => {
      const html = credentials();
      const certs = /<ul class="certifications"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
      expect(certs.match(/<li[\s>]/g)).toHaveLength(8);
      expect(certs).toContain("AWS Solutions Architect Associate");
      const sessions = html.match(/<article[\s\S]*?<\/article>/g) ?? [];
      expect(sessions).toHaveLength(1);
      expect(sessions[0]).toContain("SQLDay Lite 2026");
      expect(sessions[0]).toContain("Gdansk");
      expect(sessions[0]).toContain("25 Sep 2026");
      expect(sessions[0]).toContain(
        "SQL Server to Databricks Migration - A Practical Guide Using GenAI",
      );
    });

    it("renders an item that has a public URL as a link and the rest as plain text", () => {
      expect(credentials()).not.toContain("<a ");
      const linked = build(
        "cert-url",
        committed
          .replace(/^( {6}- name: CKA)$/m, "$1\n        url: https://example.org/verify/cka")
          .replace(/^( {8}talk: SQL.*)$/m, "$1\n        url: https://example.org/events/sqlday"),
      );
      expect(linked.run.status).toBe(0);
      expect(linked.html).toMatch(
        /<a[^>]*href="https:\/\/example\.org\/verify\/cka"[^>]*>\s*CKA\s*<\/a>/,
      );
      expect(linked.html).toMatch(/<a[^>]*href="https:\/\/example\.org\/events\/sqlday"/);
    });
  });

  it("omits How I deliver while its flag is off and shows it when on", () => {
    expect(base.html).not.toContain('id="how-i-deliver"');
    const on = build(
      "deliver-on",
      committed.replace(/how_i_deliver: false/, "how_i_deliver: true"),
    );
    expect(on.html).toContain('id="how-i-deliver"');
  });

  it("removes the hero when its flag is off", () => {
    expect(base.html).toContain('id="hero"');
    const off = build("hero-off", committed.replace(/hero: true/, "hero: false"));
    expect(off.run.status).toBe(0);
    expect(off.html).not.toContain('id="hero"');
    expect(off.html).not.toContain("<h1");
  });

  it("removes the footer when its flag is off", () => {
    expect(base.html).toContain("<footer");
    const off = build("footer-off", committed.replace(/footer: true/, "footer: false"));
    expect(off.html).not.toContain("<footer");
  });

  it("takes the footer link labels from the content file", () => {
    const relabelled = build(
      "footer-labels",
      committed.replace(/^( {4}- label:) GitHub$/m, "$1 Code on GitHub"),
    );
    expect(relabelled.run.status).toBe(0);
    expect(relabelled.html).toMatch(/<footer[\s\S]*>Code on GitHub<\/a>/);
    expect(base.html).not.toContain("Code on GitHub");
  });

  it("updates every link to a contact fact from its one entry in the content file", () => {
    const moved = build(
      "contact-moved",
      committed.replace(/^( {2}email:).*$/m, "$1 someone@example.org"),
    );
    expect(moved.run.status).toBe(0);
    expect(moved.html.match(/href="mailto:someone@example\.org"/g)).toHaveLength(2);
    expect(moved.html).not.toMatch(/href="mailto:(?!someone@example\.org)/);
  });

  it("points each link at the contact fact it names, not at another fact", () => {
    const moved = build(
      "links-moved",
      committed
        .replace(/^( {2}linkedin:).*$/m, "$1 https://linkedin.example.org/in/someone")
        .replace(/^( {2}github:).*$/m, "$1 https://github.example.org/someone"),
    );
    expect(moved.run.status).toBe(0);
    const footer = /<footer[\s\S]*<\/footer>/.exec(moved.html)?.[0] ?? "";
    expect(footer).toMatch(/href="https:\/\/linkedin\.example\.org\/in\/someone"[^>]*>\s*LinkedIn/);
    expect(footer).toMatch(/href="https:\/\/github\.example\.org\/someone"[^>]*>\s*GitHub/);
    expect(moved.html).not.toContain("linkedin.com/in/jakubigla");
    expect(moved.html).not.toContain("github.com/jacops");
  });

  it("offers the CV PDF as a download link from the page footer", () => {
    expect(base.html).toMatch(/<footer[\s\S]*href="\/cv\.pdf"[^>]*>\s*CV \(PDF\)/);
    const relabelled = build(
      "cv-label",
      committed.replace(/^( {4}- label:) CV \(PDF\)$/m, "$1 Download my CV"),
    );
    expect(relabelled.html).toMatch(/href="\/cv\.pdf"[^>]*>\s*Download my CV/);
  });

  it("renders each proof item as text from the content file, 4 to 6 of them", () => {
    const strip = /<section[^>]*id="proof"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";
    const items = strip.match(/<li[\s>]/g) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(items.length).toBeLessThanOrEqual(6);
    expect(strip).toMatch(
      // The breakout item opens with its empty decorative panels before the value.
      /<li[^>]*>\s*(<span[^>]*><\/span>\s*)*<[^>]+>\s*20 years\s*<\/[^>]+>\s*<[^>]+>\s*in technology\s*</,
    );
  });

  it("changes the proof strip from the content file alone", () => {
    const changed = build(
      "proof-changed",
      committed.replace(/^( {4}- value:) 20 years$/m, "$1 21 years"),
    );
    expect(changed.run.status).toBe(0);
    expect(changed.html).toContain("21 years");
    expect(base.html).not.toContain("21 years");
  });

  it("moves the breakout figure by editing the content file alone", () => {
    const moved = build(
      "proof-breakout-moved",
      committed
        .replace(/^ {6}# The one figure drawn as a bar.*\n {6}breakout: true\n/m, "")
        .replace(/^( {4}- value: 6-7 years\n {6}label: .*\n)/m, "$1      breakout: true\n"),
    );
    expect(moved.run.status).toBe(0);
    expect(moved.html).toMatch(
      /<li[^>]*class="[^"]*\bbreakout\b[^"]*"[^>]*>\s*(<span[^>]*><\/span>\s*)*<strong[^>]*>\s*6-7 years/,
    );
    expect(moved.html).not.toMatch(
      /<li[^>]*class="[^"]*\bbreakout\b[^"]*"[^>]*>\s*(<span[^>]*><\/span>\s*)*<strong[^>]*>\s*20 years/,
    );
    expect(moved.html.match(/class="[^"]*\bbreakout\b/g)).toHaveLength(1);
  });

  it("omits the proof strip and the timeline while their flags are off", () => {
    const off = build(
      "proof-timeline-off",
      committed
        .replace(/proof_strip: true/, "proof_strip: false")
        .replace(/timeline: true/, "timeline: false"),
    );
    expect(off.run.status).toBe(0);
    expect(off.html).not.toContain('id="proof"');
    expect(off.html).not.toContain('id="timeline"');
  });

  it("lists every career entry newest first with employer and years", () => {
    const section = /<section[^>]*id="timeline"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";
    const employers = ["Xebia", "GetInData", "Zuhlke", "Valtech London", "Own software company"];
    const at = employers.map((name) => section.indexOf(name));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(section).toContain("2025-now");
    expect(section).toContain("2021-2025");
  });

  it("renders a role's description under its entry when the content file gives one", () => {
    const withDescription = build(
      "timeline-description",
      committed.replace(
        /^( {4}- employer: Xebia\n {6}start: \d+)$/m,
        "$1\n      description: A fixture line about the role.",
      ),
    );
    expect(withDescription.run.status).toBe(0);
    const section =
      /<section[^>]*id="timeline"[\s\S]*?<\/section>/.exec(withDescription.html)?.[0] ?? "";
    const entry = /<article[\s\S]*?Xebia[\s\S]*?<\/article>/.exec(section)?.[0] ?? "";
    expect(entry).toMatch(/class="description[^"]*"[^>]*>\s*A fixture line about the role\.\s*</);
  });

  it("puts a node dot on the centre line for each role", () => {
    const section = /<section[^>]*id="timeline"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";
    expect(section.match(/<li[\s>]/g)).toHaveLength(5);
    expect(section.match(/class="[^"]*\bnode\b/g)).toHaveLength(5);
  });

  it("states in the footer how the site was built and links to the public repository", () => {
    const footer = /<footer[\s\S]*<\/footer>/.exec(base.html)?.[0] ?? "";
    expect(footer).toContain("How this site was built");
    expect(footer).toMatch(/built by AI agents under my own delivery framework/);
    expect(footer).toMatch(
      /<a href="https:\/\/github\.com\/jakubigla\/personal-site"[^>]*>[^<]*<\/a>/,
    );
  });

  it("keeps the spaces between the built note's title, text and link", () => {
    const footer = /<footer[\s\S]*<\/footer>/.exec(base.html)?.[0] ?? "";
    const text = footer.replace(/<[^>]+>/g, "");
    expect(text).toContain("How this site was built. This site was built");
    expect(text).toContain("delivery framework. See the code on GitHub");
  });

  it("takes the tax number's label, the proof strip's name and the current role's word from the content file", () => {
    const changed = build(
      "labels",
      committed
        .replace(/^( {2}nip_label:).*$/m, "$1 Tax ID")
        .replace(/^( {2}label:) At a glance$/m, "$1 In short")
        .replace(/^( {2}current_label:).*$/m, "$1 present"),
    );
    expect(changed.run.status).toBe(0);
    expect(changed.html).toMatch(new RegExp(`Jakub Igla JacOps[^<]*Tax ID[^<]*${nip}`));
    expect(changed.html).toMatch(
      /<section[^>]*id="proof"[^>]*aria-label="In short"|<section[^>]*aria-label="In short"[^>]*id="proof"/,
    );
    expect(changed.html).toContain("2025-present");
    expect(changed.html).not.toContain("NIP");
  });

  it("does not name the delivery framework in the built note", () => {
    expect(base.html.toLowerCase()).not.toContain("xpm");
  });

  it("takes the repository link of the built note from the content file", () => {
    const moved = build(
      "repo-moved",
      committed.replace(/^( {2}repo:).*$/m, "$1 https://github.com/someone/else"),
    );
    expect(moved.run.status).toBe(0);
    expect(moved.html).toContain('href="https://github.com/someone/else"');
    expect(moved.html).not.toContain("jakubigla/personal-site");
  });

  it("reads the legal entity and the privacy note from the content file", () => {
    expect(base.html).toMatch(/<footer[\s\S]*Jakub Igla JacOps/);
    expect(base.html).toMatch(/<footer[\s\S]*no cookies and does no tracking/);
    const changed = build(
      "footer-text",
      committed
        .replace(/^( {2}entity:).*$/m, "$1 Some Other Entity")
        .replace(/^( {2}privacy_note:).*$/m, "$1 A different privacy note."),
    );
    expect(changed.run.status).toBe(0);
    expect(changed.html).toContain("Some Other Entity");
    expect(changed.html).toContain("A different privacy note.");
    expect(changed.html).not.toContain("Jakub Igla JacOps");
  });

  it("shows the tax number next to the legal entity, read from the content file", () => {
    expect(base.html).toMatch(new RegExp(`Jakub Igla JacOps[^<]*NIP[^<]*${nip}`));
    // An all-zero number satisfies the checksum, so it stands in for "a different valid number".
    const changed = build("nip", committed.replace(/^( {2}nip:).*$/m, '$1 "0000000000"'));
    expect(changed.run.status).toBe(0);
    expect(changed.html).toMatch(/Jakub Igla JacOps[^<]*NIP[^<]*0000000000/);
    expect(changed.html).not.toContain(nip);
  });

  it("fails the build when the tax number is missing, malformed or fails its checksum", () => {
    const missing = build("nip-missing", committed.replace(/^ {2}nip:.*\n/m, ""));
    expect(missing.run.status).not.toBe(0);
    expect(missing.output).toMatch(/footer\.nip/);
    const malformed = build("nip-bad", committed.replace(/^( {2}nip:).*$/m, '$1 "12345"'));
    expect(malformed.run.status).not.toBe(0);
    const typo = `${nip.slice(0, 9)}${(Number(nip[9]) + 1) % 10}`;
    const wrongSum = build("nip-typo", committed.replace(/^( {2}nip:).*$/m, `$1 "${typo}"`));
    expect(wrongSum.run.status).not.toBe(0);
    expect(wrongSum.output).toMatch(/checksum/);
  });

  it("is readable without JavaScript: the text is in the HTML and no inline script ships", () => {
    expect(base.html).toContain("<h1");
    expect(base.html).not.toMatch(inlineScript);
    expect(base.html).toMatch(/<script[^>]* src="\/_astro\//);
  });

  it("loads the Act 1 gate from the head as a same-origin file before the page paints", () => {
    const head = /<head>[\s\S]*?<\/head>/i.exec(base.html)?.[0] ?? "";
    const gate = /<script[^>]* src="(\/_astro\/gate[^"]*\.js)"[^>]*>/i.exec(head);
    expect(gate).not.toBeNull();
    // A plain classic script blocks the parser, so Act 1 is decided before first paint.
    expect(gate?.[0]).not.toMatch(/\b(async|defer)\b|type=/i);
    const file = readFileSync(join(base.outDir, (gate as RegExpExecArray)[1]));
    expect(file.length).toBeLessThan(1024);
  });

  it("keeps page JavaScript inside its size budget", () => {
    expect(budgetViolations(scriptWeight(base.outDir, base.html))).toEqual([]);
  });

  it("fails the build readably on an invalid content file", () => {
    const bad = build("bad", committed.replace(/^ {2}role:.*$/m, ""));
    expect(bad.run.status).not.toBe(0);
    expect(bad.output).toMatch(/hero\.role/);
  });

  it("renders markup in content as escaped text, never as markup or script", () => {
    const hostile = build(
      "hostile",
      committed.replace(
        /^( {2}role:).*$/m,
        `$1 "<script>alert(1)</script><img src=x onerror=alert(2)><b>bold</b>"`,
      ),
    );
    expect(hostile.run.status).toBe(0);
    expect(hostile.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(hostile.html).not.toMatch(inlineScript);
    expect(hostile.html).not.toContain("<img src=x");
    expect(hostile.html).not.toContain("<b>bold");
  });

  it("shows champion status as text and ships no badge image when none is configured", () => {
    expect(base.html).toMatch(CHAMPION_TEXT("Databricks Partner Champion"));
    expect(base.html).not.toMatch(/<img/i);
    expect(base.html).not.toContain("credentials.databricks.com");
  });

  it("renders a configured badge linked to its verification page", () => {
    addStandIns();
    const on = build(
      "badge",
      committed.replace(
        /^champion:\n/m,
        "champion:\n  badge:\n    file: /test-badge.png\n    verify_url: https://credentials.databricks.com/abc\n    alt: Databricks Champion credential\n    width: 64\n    height: 64\n",
      ),
    );
    expect(on.run.status).toBe(0);
    expect(on.html).toMatch(
      /<a[^>]*href="https:\/\/credentials\.databricks\.com\/abc"[^>]*>\s*<img[^>]*src="\/test-badge\.png"[^>]*alt="Databricks Champion credential"/,
    );
    expect(on.html).toMatch(CHAMPION_TEXT("Databricks Partner Champion"));
  });

  it("takes the champion status text from the one champion.status string", () => {
    const changed = build(
      "champion-text",
      committed.replace(/^( {2}status:).*$/m, "$1 Distinct Champion Status"),
    );
    expect(changed.run.status).toBe(0);
    expect(changed.html).toMatch(CHAMPION_TEXT("Distinct Champion Status"));
    expect(changed.html).not.toContain("Databricks Partner Champion");
  });

  it("fails the build when the configured badge file is missing", () => {
    const missing = build(
      "badge-missing",
      committed.replace(
        /^champion:\n/m,
        "champion:\n  badge:\n    file: /no-such-badge.png\n    verify_url: https://credentials.databricks.com/abc\n    alt: Databricks Champion credential\n    width: 64\n    height: 64\n",
      ),
    );
    expect(missing.run.status).not.toBe(0);
    expect(missing.output).toMatch(/champion\.badge\.file/);
  });

  const withCkaBadge = (file: string) =>
    committed.replace(
      /^( {6}- name: CKA)$/m,
      `$1\n        badge: { file: ${file}, verify_url: "https://www.credly.com/abc", alt: "CKA, issued by CNCF", width: 120, height: 100 }`,
    );
  const certificationItems = (html: string) =>
    (/<ul class="certifications"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "").match(
      /<li[\s\S]*?<\/li>/g,
    ) ?? [];

  it("shows a certification's badge beside its name, linked to the issuer, and no other image", () => {
    addStandIns();
    const shown = build("cert-badge", withCkaBadge("/test-badge.png"));
    expect(shown.run.status).toBe(0);
    const items = certificationItems(shown.html);
    const cka = items[2] ?? "";
    // The name is text outside the one link, and the link holds only the image.
    expect(cka).toMatch(
      /<li[^>]*>\s*<span[^>]*>CKA<\/span>\s*<a[^>]*href="https:\/\/www\.credly\.com\/abc"[^>]*>\s*<img[^>]*>\s*<\/a>\s*<\/li>/,
    );
    const image = /<img[^>]*>/.exec(cka)?.[0] ?? "";
    expect(image).toContain('src="/test-badge.png"');
    expect(image).toContain('alt="CKA, issued by CNCF"');
    expect(image).toContain('width="120"');
    expect(image).toContain('height="100"');
    // Text-only entries get no image, link or placeholder element, and nothing remote is embedded.
    for (const item of items.filter((_, i) => i !== 2)) expect(item).not.toMatch(/<(a|img|span)\b/);
    expect(shown.html.match(/<img/gi)).toHaveLength(1);
    expect(shown.html).not.toMatch(/<script[^>]* src="(https?:)?\/\//i);
    expect(shown.html).not.toMatch(/<iframe/i);
  });

  it("fails the build when a certification badge file is missing", () => {
    const missing = build("cert-badge-missing", withCkaBadge("/no-such-badge.png"));
    expect(missing.run.status).not.toBe(0);
    expect(missing.output).toMatch(/credentials\.certifications\.items\.2\.badge\.file/);
  });

  it("drops a removed certification from the page", () => {
    const removed = build("cert-removed", committed.replace(/^ {6}- name: CKA\n/m, ""));
    expect(removed.run.status).toBe(0);
    expect(certificationItems(removed.html)).toHaveLength(7);
    expect(removed.html).not.toMatch(/>\s*CKA\s*</);
  });

  it("fails the build on a passed expiry date, naming the entry", () => {
    const lapsed = build(
      "cert-lapsed",
      committed.replace(/^( {6}- name: CKA)$/m, "$1\n        expiry: 2020-01-31"),
    );
    expect(lapsed.run.status).not.toBe(0);
    expect(lapsed.output).toMatch(
      /credentials\.certifications\.items\.2\.expiry: CKA expired on 2020-01-31/,
    );
  });

  it("shows an initials placeholder, not an image, until a portrait path is set", () => {
    expect(base.html).not.toMatch(/<img/i);
    expect(base.html).toMatch(
      /<svg[^>]*role="img"[^>]*aria-label="Initials of Jakub Igla"[\s\S]*>JI</,
    );
  });

  it("swaps the placeholder for the image when the portrait path is set", () => {
    addStandIns();
    const set = build(
      "portrait",
      committed.replace(/^portrait: \{\}$/m, "portrait:\n  path: /test-portrait.jpg"),
    );
    expect(set.run.status).toBe(0);
    expect(set.html).toMatch(
      /<img[^>]*src="\/test-portrait\.jpg"[^>]*alt="Portrait of Jakub Igla"/,
    );
    expect(set.html).not.toMatch(/role="img"/);
  });

  it("links email, LinkedIn and GitHub as plain links with no form, scheduler or backend call", () => {
    // The contact section is the footer; the hero buttons hold the same hrefs, so look only here.
    const footer = /<footer[^>]*id="contact"[\s\S]*<\/footer>/.exec(base.html)?.[0] ?? "";
    expect(footer).toContain('href="mailto:jakub.igla@gmail.com"');
    expect(footer).toContain('href="https://www.linkedin.com/in/jakubigla"');
    expect(footer).toContain('href="https://github.com/jacops"');
    expect(base.html).not.toMatch(
      /<form|<input|<textarea|calendly|cal\.com|fetch\(|XMLHttpRequest/i,
    );
  });

  it("orders the main sections as the content file says", () => {
    const on = committed.replace(/how_i_deliver: false/, "how_i_deliver: true");
    const swapped = build(
      "order",
      on.replace(
        /^section_order:.*$/m,
        "section_order: [how_i_deliver, hero, proof_strip, selected_work, how_i_can_help, timeline, credentials, motion_demo]",
      ),
    );
    expect(swapped.run.status).toBe(0);
    expect(swapped.html.indexOf('id="how-i-deliver"')).toBeLessThan(
      swapped.html.indexOf('id="hero"'),
    );
  });

  it("leaves no empty gap where a switched-off section would be", () => {
    expect(base.html).not.toMatch(/<main>\s*<\/main>/);
    expect(base.html).not.toContain("how-i-deliver");
  });
});
