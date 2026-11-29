import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { identity, parseCurve, parseDuration } from "./ease";

const tokens = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const token = (name: string) => tokens.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim() ?? "";

describe("the graph's motion tokens", () => {
  it("takes its follow time from a duration token inside the 150-900 ms band", () => {
    const ms = parseDuration(token("--duration-follow"));
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(900);
  });

  it("reads seconds and milliseconds, and treats anything else as no follow time", () => {
    expect(parseDuration("220ms")).toBe(220);
    expect(parseDuration("0.5s")).toBe(500);
    expect(parseDuration("")).toBe(0);
    expect(parseDuration("#888888")).toBe(0);
  });

  it("builds the standard easing curve from its token: 0 to 0, 1 to 1, rising in between", () => {
    const ease = parseCurve(token("--ease-standard"));
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeGreaterThan(0.5);
    expect(ease(0.25)).toBeLessThan(ease(0.75));
  });

  it("falls back to no easing for a value that is not a curve", () => {
    expect(parseCurve("")).toBe(identity);
    expect(parseCurve("cubic-bezier(a, b, c, d)")).toBe(identity);
  });
});
