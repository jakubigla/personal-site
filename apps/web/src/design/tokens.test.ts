import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

type Tokens = Record<string, string>;

function declarations(block: string): Tokens {
  const out: Tokens = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

// The light theme lives in one prefers-color-scheme block; everything before it is the dark base.
const lightStart = css.indexOf("@media (prefers-color-scheme: light)");
const lightBlock = lightStart === -1 ? "" : css.slice(lightStart, css.indexOf("\n}\n", lightStart));
const baseBlock = lightStart === -1 ? css : css.slice(0, lightStart);
const dark = declarations(baseBlock.slice(baseBlock.indexOf(":root")));
const light = { ...dark, ...declarations(lightBlock) };

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Every text-on-background pair the page uses.
const pairs: [string, string, number][] = [
  ["--text", "--bg", 4.5],
  ["--text", "--surface", 4.5],
  ["--muted", "--bg", 4.5],
  ["--muted", "--surface", 4.5],
  ["--accent", "--bg", 4.5],
  ["--accent", "--surface", 4.5],
  ["--on-accent", "--accent", 4.5],
];

describe.each([
  ["dark", dark],
  ["light", light],
])("%s theme", (name, theme) => {
  it.each(pairs)("%s on %s meets WCAG 2.2 AA (%s:1)", (fg, bg, min) => {
    expect(theme[fg], `${name} ${fg}`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme[bg], `${name} ${bg}`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(theme[fg], theme[bg])).toBeGreaterThanOrEqual(min);
  });

  it("defines type, spacing, radius and shadow tokens", () => {
    for (const key of ["--text-base", "--text-hero", "--space-4", "--radius-md", "--shadow-md"]) {
      expect(theme[key], key).toBeTruthy();
    }
  });
});

describe("light theme", () => {
  it("differs from dark in its colours", () => {
    expect(light["--bg"]).not.toBe(dark["--bg"]);
    expect(light["--text"]).not.toBe(dark["--text"]);
  });

  it("gives shadows their own values", () => {
    expect(light["--shadow-md"]).not.toBe(dark["--shadow-md"]);
  });
});

describe("motion tokens", () => {
  const durations = Object.entries(dark).filter(([k]) => k.startsWith("--duration-"));

  it("names at least a fast, base, slow and stage duration", () => {
    const names = durations.map(([k]) => k);
    expect(names).toEqual(
      expect.arrayContaining([
        "--duration-fast",
        "--duration-base",
        "--duration-slow",
        "--duration-stage",
      ]),
    );
  });

  it.each(durations)("%s (%s) is within 150-900 ms", (_name, value) => {
    const ms = Number(value.replace("ms", ""));
    expect(value).toMatch(/^\d+ms$/);
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(900);
  });

  it("defines the standard and stage easing curves", () => {
    expect(dark["--ease-standard"]).toMatch(/^cubic-bezier\(/);
    expect(dark["--ease-stage"]).toMatch(/^cubic-bezier\(/);
  });
});
