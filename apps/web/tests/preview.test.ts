import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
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

// The first pixel of a PNG as [r, g, b]. Every PNG filter reduces to the raw byte at x = 0 of the
// first row (nothing sits left of it or above it), so no full decoder is needed.
function firstPixel(file: string) {
  const bytes = readFileSync(file);
  const channels = bytes[25] === 6 ? 4 : 3; // colour type 6 is RGBA, 2 is RGB; both 8-bit
  const idat: Buffer[] = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString("latin1", at + 4, at + 8) === "IDAT") {
      idat.push(bytes.subarray(at + 8, at + 8 + length));
    }
    at += 12 + length;
  }
  const row = inflateSync(Buffer.concat(idat));
  return { channels, rgb: [row[1], row[2], row[3]] };
}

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

  it("ships a Person JSON-LD block with name, job title, description and LinkedIn and GitHub links", () => {
    const block = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(base.html);
    expect(block).not.toBeNull();
    const person = JSON.parse((block as RegExpExecArray)[1] as string);
    expect(person["@context"]).toBe("https://schema.org");
    expect(person["@type"]).toBe("Person");
    expect(person.name).toBe(content.hero.name);
    expect(person.jobTitle).toBe(content.hero.role);
    expect(person.description).toBe(content.hero.value_statement);
    expect(person.sameAs).toEqual([content.contact.linkedin, content.contact.github]);
  });

  it("leaves no preview-image source page in the output", () => {
    expect(existsSync(join(base.outDir, "og"))).toBe(false);
  });

  it("draws the card in the dark theme whatever the build machine's system setting is", () => {
    const { rgb } = firstPixel(join(base.outDir, "og.png"));
    expect(rgb).toEqual([17, 16, 20]); // --bg of the dark theme, #111014
  });

  it("renders the image from the content file, with no hand-made image committed", () => {
    expect(existsSync(join(root, "public/og.png"))).toBe(false);
    const before = readFileSync(join(base.outDir, "og.png"));
    const reroled = build(
      "reroled",
      committed.replace(/^( {2}role:).*$/m, '$1 "A different headline entirely"'),
    );
    expect(reroled.run.status).toBe(0);
    expect(metaTags(reroled.html)["og:title"]).toContain("A different headline entirely");
    expect(readFileSync(join(reroled.outDir, "og.png")).equals(before)).toBe(false);
    // The name alone: a name hard-coded in the card would leave this image unchanged.
    const renamed = build("renamed", committed.replace(/^( {2}name:).*$/m, "$1 Another Name"));
    expect(renamed.run.status).toBe(0);
    expect(metaTags(renamed.html)["og:title"]).toContain("Another Name");
    expect(readFileSync(join(renamed.outDir, "og.png")).equals(before)).toBe(false);
  });
});
