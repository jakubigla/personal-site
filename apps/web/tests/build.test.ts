import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { budgetViolations, scriptWeight } from "./script-weight";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");
// The CSP is script-src 'self', so only a script loaded from a file may ship.
const inlineScript = /<script(?![^>]* src=)/i;
const work = mkdtempSync(join(tmpdir(), "site-build-"));

function build(name: string, contentText: string) {
  const contentFile = join(work, `${name}.yaml`);
  const outDir = join(work, `${name}-dist`);
  writeFileSync(contentFile, contentText);
  const run = spawnSync("npx", ["astro", "build", "--outDir", outDir], {
    cwd: root,
    // The PDF has its own test file; these builds only read the page, so they skip the browser.
    env: { ...process.env, CONTENT_FILE: contentFile, SKIP_CV_PDF: "1" },
    encoding: "utf8",
  });
  const html = existsSync(join(outDir, "index.html"))
    ? readFileSync(join(outDir, "index.html"), "utf8")
    : "";
  return { run, outDir, html, output: `${run.stdout}\n${run.stderr}` };
}

afterAll(() => rmSync(work, { recursive: true, force: true }));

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
      committed.replace(/^( {2}headline:).*$/m, '$1 "A brand new headline"'),
    );
    expect(changed.run.status).toBe(0);
    expect(changed.html).toContain("A brand new headline");
    expect(base.html).not.toContain("A brand new headline");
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
    const bad = build("bad", committed.replace(/^ {2}headline:.*$/m, ""));
    expect(bad.run.status).not.toBe(0);
    expect(bad.output).toMatch(/hero\.headline/);
  });

  it("renders markup in content as escaped text, never as markup or script", () => {
    const hostile = build(
      "hostile",
      committed.replace(
        /^( {2}headline:).*$/m,
        `$1 "<script>alert(1)</script><img src=x onerror=alert(2)><b>bold</b>"`,
      ),
    );
    expect(hostile.run.status).toBe(0);
    expect(hostile.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(hostile.html).not.toMatch(inlineScript);
    expect(hostile.html).not.toContain("<img src=x");
    expect(hostile.html).not.toContain("<b>bold");
  });
});
