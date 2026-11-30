import { describe, expect, it } from "vitest";
import { cssToken } from "./css-token";

describe("cssToken", () => {
  const css = ":root { --bg: #111014; --ease-stage: cubic-bezier(0.65, 0, 0.35, 1); }";

  it("returns a property's value, trimmed", () => {
    expect(cssToken(css, "--bg")).toBe("#111014");
    expect(cssToken(css, "--ease-stage")).toBe("cubic-bezier(0.65, 0, 0.35, 1)");
  });

  it("returns an empty string for a property the stylesheet does not set", () => {
    expect(cssToken(css, "--missing")).toBe("");
    expect(cssToken("--open: 1px", "--open")).toBe("");
  });

  it("treats the name as text, not a pattern", () => {
    expect(cssToken(css, "--b.")).toBe("");
  });
});
