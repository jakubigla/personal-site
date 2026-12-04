import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { parseContent } from "../src/content/load";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");
// Read from the committed content, never typed here.
const resultLine = parseContent(committed).how_i_can_help.result_line;
const work = mkdtempSync(join(tmpdir(), "cv-pdf-"));
const localList = join(root, "../../.denylist.local");
const denied = (
  process.env.DENYLIST ?? (existsSync(localList) ? readFileSync(localList, "utf8") : "")
)
  .split("\n")
  .map((t) => t.trim().toLowerCase())
  .filter(Boolean);

function build(name: string, contentText: string) {
  const contentFile = join(work, `${name}.yaml`);
  const outDir = join(work, `${name}-dist`);
  writeFileSync(contentFile, contentText);
  const run = spawnSync("npx", ["astro", "build", "--outDir", outDir], {
    cwd: root,
    env: { ...process.env, CONTENT_FILE: contentFile },
    encoding: "utf8",
  });
  return { run, outDir, pdf: join(outDir, "cv.pdf") };
}

// The text a reader can select, not pixels: an image-only PDF would give an empty string here.
async function pdfText(path: string): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(readFileSync(path)));
  const { text } = await extractText(doc, { mergePages: true });
  return text.replace(/\s+/g, " ");
}

afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("CV PDF", () => {
  let base: ReturnType<typeof build>;
  let baseText = "";
  beforeAll(async () => {
    base = build("base", committed);
    if (existsSync(base.pdf)) baseText = await pdfText(base.pdf);
  });

  it("is written into the static output by the build, with no manual step", () => {
    expect(base.run.status).toBe(0);
    expect(readFileSync(base.pdf).subarray(0, 5).toString()).toBe("%PDF-");
  });

  // The deploy writes into a fresh bucket, so a 2020 file can only reach visitors by being in this output.
  it("publishes exactly one PDF, the current CV", () => {
    const pdfs = readdirSync(base.outDir, { recursive: true })
      .map(String)
      .filter((f) => f.toLowerCase().endsWith(".pdf"));
    expect(pdfs).toEqual(["cv.pdf"]);
  });

  it("keeps the print page out of the published files", () => {
    expect(existsSync(join(base.outDir, "cv"))).toBe(false);
  });

  it("holds selectable text taken from the content file", () => {
    expect(baseText).toContain("Jakub Igla");
    expect(baseText).toContain("Principal Data Platform Architect. Databricks Partner Champion.");
    expect(baseText).toContain("Databricks Partner Champion");
    expect(baseText).toContain("jakub.igla@gmail.com");
  });

  it("carries the hero value statement from the content file, as the page does", async () => {
    const { value_statement } = parseContent(committed).hero;
    expect(baseText).toContain(value_statement);
    const changed = build(
      "value-statement",
      committed.replace(/^( {2}value_statement:).*$/m, "$1 A distinct value statement."),
    );
    expect(changed.run.status).toBe(0);
    const text = await pdfText(changed.pdf);
    expect(text).toContain("A distinct value statement.");
    expect(text).not.toContain(value_statement);
  });

  it("lists the career entries and the proof facts from the content file", async () => {
    expect(baseText).toContain("Experience");
    expect(baseText).toContain("Xebia");
    expect(baseText).toContain("2021-2025");
    expect(baseText).toContain("20 years");
    const changed = build(
      "timeline-changed",
      committed.replace(/^( {4}- employer:) Xebia$/m, "$1 Some Other Employer"),
    );
    expect(changed.run.status).toBe(0);
    const text = await pdfText(changed.pdf);
    expect(text).toContain("Some Other Employer");
    expect(text).not.toContain("Xebia");
  });

  it("lists the selected work, certifications and speaking from the content file", async () => {
    expect(baseText).toContain("Selected work");
    expect(baseText).toContain("Large European retailer");
    expect(baseText).toContain("A streaming paved road.");
    expect(baseText).toContain("Certifications");
    expect(baseText).toContain("Terraform Associate");
    expect(baseText).toContain("Speaking");
    expect(baseText).toContain("SQLDay Lite 2026");
    const changed = build(
      "credentials-changed",
      committed
        .replace(/^( {6}- name:) CKA$/m, "$1 A Distinct Certification")
        .replace("A streaming paved road.", "A distinct streaming road."),
    );
    expect(changed.run.status).toBe(0);
    const text = await pdfText(changed.pdf);
    expect(text).toContain("A Distinct Certification");
    expect(text).toContain("A distinct streaming road.");
    expect(text).not.toContain("A streaming paved road.");
  });

  it("carries the pre-sales result line the page shows, and changes it with the page", async () => {
    expect(baseText).toContain(resultLine);
    const changed = build(
      "result-line",
      committed.replace(`result_line: ${resultLine}`, "result_line: A distinct result line"),
    );
    expect(changed.run.status).toBe(0);
    const page = readFileSync(join(changed.outDir, "index.html"), "utf8");
    const text = await pdfText(changed.pdf);
    // One build, one fact: the page and the PDF must both carry the new line and drop the old.
    for (const output of [page, text]) {
      expect(output).toContain("A distinct result line");
      expect(output).not.toContain(resultLine);
    }
    const off = build(
      "help-off",
      committed.replace(/how_i_can_help: true/, "how_i_can_help: false"),
    );
    expect(off.run.status).toBe(0);
    expect(await pdfText(off.pdf)).not.toContain(resultLine);
  });

  it("lists a role's description in the PDF when the content file gives one", async () => {
    const withDescription = build(
      "timeline-description",
      committed.replace(
        /^( {4}- employer: Xebia\n {6}start: \d+)$/m,
        "$1\n      description: A fixture line about the role.",
      ),
    );
    expect(withDescription.run.status).toBe(0);
    expect(await pdfText(withDescription.pdf)).toContain("A fixture line about the role.");
  });

  it("prints the champion status as text from the content file", async () => {
    const changed = build(
      "champion",
      committed.replace(/^( {2}status:).*$/m, "$1 Distinct Champion Status"),
    );
    expect(changed.run.status).toBe(0);
    expect(await pdfText(changed.pdf)).toContain("Distinct Champion Status");
  });

  it("changes a fact in the PDF when the same fact changes in the content file", async () => {
    const changed = build(
      "changed",
      committed
        .replace(/^( {2}role:).*$/m, '$1 "A brand new headline"')
        .replace(/^( {2}email:).*$/m, "$1 someone@example.org"),
    );
    expect(changed.run.status).toBe(0);
    const text = await pdfText(changed.pdf);
    expect(text).toContain("A brand new headline");
    expect(text).toContain("someone@example.org");
    expect(text).not.toContain("jakub.igla@gmail.com");
    expect(baseText).not.toContain("A brand new headline");
  });

  it("leaves out a section whose flag is off and shows it when on", async () => {
    expect(baseText).not.toContain("How I deliver");
    const on = build(
      "deliver-on",
      committed.replace(/how_i_deliver: false/, "how_i_deliver: true"),
    );
    expect(await pdfText(on.pdf)).toContain("How I deliver");

    const off = build(
      "hero-footer-off",
      committed.replace(/hero: true/, "hero: false").replace(/footer: true/, "footer: false"),
    );
    expect(off.run.status).toBe(0);
    const text = await pdfText(off.pdf);
    expect(text).not.toContain("Principal Data Platform Architect");
    expect(text).not.toContain("jakub.igla@gmail.com");
  });

  // Reported as skipped, never as passed, when no list is on this machine. CI does not rely on
  // this case, and its web job never holds the secret: the web job extracts the PDF's text, and
  // the separate denylist-pdf job, which installs nothing, scans it and fails closed.
  it.skipIf(denied.length === 0)("holds no client name from the local denylist", () => {
    for (const term of denied) expect(baseText.toLowerCase().includes(term)).toBe(false);
  });

  it("is never a committed file: no PDF is tracked in the repository", () => {
    const tracked = spawnSync("git", ["ls-files", "--", "*.pdf"], { cwd: root, encoding: "utf8" });
    expect(tracked.status).toBe(0);
    expect(tracked.stdout.trim()).toBe("");
  });
});
