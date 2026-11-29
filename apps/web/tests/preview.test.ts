import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");
const content = parse(committed);
const origin = "https://jacops.pl";
const work = mkdtempSync(join(tmpdir(), "site-preview-"));

// A full build, browser step included: the preview image is rendered by it.
function build(name: string, contentText: string) {
  const contentFile = join(work, `${name}.yaml`);
  const outDir = join(work, `${name}-dist`);
  writeFileSync(contentFile, contentText);
  const run = spawnSync("npx", ["astro", "build", "--outDir", outDir], {
    cwd: root,
    env: { ...process.env, CONTENT_FILE: contentFile },
    encoding: "utf8",
  });
  const html = existsSync(join(outDir, "index.html"))
    ? readFileSync(join(outDir, "index.html"), "utf8")
    : "";
  return { run, outDir, html };
}

// What a link-preview crawler reads: the meta tags of the head, by property or name.
function metaTags(html: string) {
  const tags: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/g)) {
    const key = /\b(?:property|name)="([^"]+)"/.exec(tag)?.[1];
    const value = /\bcontent="([^"]*)"/.exec(tag)?.[1];
    if (key && value !== undefined) tags[key] = value;
  }
  return tags;
}

const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  return {
    signature: bytes.subarray(0, 8).toString("hex"),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
};

afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("link preview", () => {
  let base: ReturnType<typeof build>;
  beforeAll(() => {
    base = build("base", committed);
  });

  it("builds", () => {
    expect(base.run.status, `${base.run.stdout}\n${base.run.stderr}`).toBe(0);
  });

  it("reads title and description from the content file into the title and meta description", () => {
    const tags = metaTags(base.html);
    expect(base.html).toContain(`<title>${content.hero.name} - ${content.hero.role}</title>`);
    expect(tags.description).toBe(content.hero.value_statement);
  });

  it("declares the canonical URL and the Open Graph title, description, url, type and image", () => {
    const tags = metaTags(base.html);
    expect(base.html).toContain(`<link rel="canonical" href="${origin}/"`);
    expect(tags["og:title"]).toBe(`${content.hero.name} - ${content.hero.role}`);
    expect(tags["og:description"]).toBe(content.hero.value_statement);
    expect(tags["og:url"]).toBe(`${origin}/`);
    expect(tags["og:type"]).toBe("website");
    expect(tags["og:image"]).toBe(`${origin}/og.png`);
  });

  it("declares the image size the card needs", () => {
    const tags = metaTags(base.html);
    expect(tags["og:image:width"]).toBe("1200");
    expect(tags["og:image:height"]).toBe("627");
    expect(tags["twitter:card"]).toBe("summary_large_image");
  });

  it("serves the image from its own origin as a 1200 x 627 PNG under 5 MB", () => {
    const file = join(base.outDir, new URL(metaTags(base.html)["og:image"]).pathname);
    expect(existsSync(file)).toBe(true);
    expect(pngSize(file)).toEqual({ signature: "89504e470d0a1a0a", width: 1200, height: 627 });
    expect(statSync(file).size).toBeLessThan(5 * 1024 * 1024);
  });

  it("ships a Person JSON-LD block with name, job title and LinkedIn and GitHub links", () => {
    const block = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(base.html);
    expect(block).not.toBeNull();
    const person = JSON.parse((block as RegExpExecArray)[1] as string);
    expect(person["@context"]).toBe("https://schema.org");
    expect(person["@type"]).toBe("Person");
    expect(person.name).toBe(content.hero.name);
    expect(person.jobTitle).toBe(content.hero.role);
    expect(person.sameAs).toEqual([content.contact.linkedin, content.contact.github]);
  });

  it("leaves no preview-image source page in the output", () => {
    expect(existsSync(join(base.outDir, "og"))).toBe(false);
  });

  it("renders the image from the content file, with no hand-made image committed", () => {
    expect(existsSync(join(root, "public/og.png"))).toBe(false);
    const changed = build(
      "changed",
      committed.replace(/^( {2}role:).*$/m, '$1 "A different headline entirely"'),
    );
    expect(changed.run.status).toBe(0);
    expect(metaTags(changed.html)["og:title"]).toContain("A different headline entirely");
    const before = readFileSync(join(base.outDir, "og.png"));
    const after = readFileSync(join(changed.outDir, "og.png"));
    expect(after.equals(before)).toBe(false);
  });
});
