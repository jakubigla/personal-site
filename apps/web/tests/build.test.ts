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
import { budgetViolations, scriptWeight } from "./script-weight";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");
// The CSP is script-src 'self', so only a script loaded from a file may ship.
// A JSON-LD block is data the browser never runs, so the CSP does not govern it.
const inlineScript = /<script(?![^>]* src=)(?![^>]* type="application\/ld\+json")/i;
const work = mkdtempSync(join(tmpdir(), "site-build-"));

function build(name: string, contentText: string) {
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
    expect(hero).toMatch(
      /<a class="button primary" href="mailto:jakub\.igla@gmail\.com"[^>]*>\s*jakub\.igla@gmail\.com\s*<\/a>/,
    );
    expect(hero).toContain("I design data platforms on Databricks");
  });

  describe("selected work", () => {
    const work = () => /<section[^>]*id="work"[\s\S]*?<\/section>/.exec(base.html)?.[0] ?? "";

    it("shows one article per card from the content file, each with every field", () => {
      const cards = work().match(/<article[\s\S]*?<\/article>/g) ?? [];
      expect(cards).toHaveLength(6);
      for (const card of cards) {
        expect(card).toMatch(/class="tile"[^>]*aria-hidden="true"[^>]*><svg/);
        expect(card).toMatch(/Problem\.<\/strong> \S/);
        expect(card).toMatch(/Built\.<\/strong> \S/);
        expect(card).toMatch(/Outcome\.<\/strong> \S/);
        expect(card).toMatch(/\b20\d\d(-20\d\d)?\b/);
        expect(card.match(/<li[^>]*>/g)?.length).toBeGreaterThan(0);
      }
      expect(cards[0]).toContain("Large European retailer");
      expect(cards[0]).toContain("Unity Catalog");
    });

    it("reads a card's text from the content file", () => {
      const changed = build(
        "card-text",
        committed.replace("A streaming paved road.", "A distinct streaming road."),
      );
      expect(changed.html).toContain("A distinct streaming road.");
      expect(base.html).not.toContain("A distinct streaming road.");
    });

    it("fails the build on a card label that is not a default anonymized label", () => {
      const bad = build(
        "card-label",
        committed.replace("label: Logistics company", "label: Some Named Client"),
      );
      expect(bad.run.status).not.toBe(0);
      expect(bad.output).toMatch(/selected_work\.cards\.4\.label/);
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
      const items = help().match(/<article[\s\S]*?<\/article>/g) ?? [];
      expect(items).toHaveLength(4);
      for (const item of items) {
        expect(item).toContain("For.");
        expect(item).toContain("You get.");
      }
    });

    it("shows the result line from the content file and no rates, banner or date", () => {
      expect(help()).toContain("RFP response that won a multi-million contract");
      expect(help()).not.toMatch(/for hire|available|rate|\$|€|£|per day|per hour/i);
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
        "section_order: [how_i_deliver, hero, selected_work, how_i_can_help, credentials, motion_demo]",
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
