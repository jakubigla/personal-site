import { describe, expect, it } from "vitest";
import { countText, hasNumber } from "./count";

describe("countText", () => {
  it("starts every number at zero and keeps the words", () => {
    expect(countText("20 years", 0)).toBe("0 years");
    expect(countText("6-7 years", 0)).toBe("0-0 years");
    expect(countText("About 15", 0)).toBe("About 0");
  });

  it("ends on the final text exactly", () => {
    for (const text of ["20 years", "6-7 years", "About 15", "1,200 streams", "3.5x"]) {
      expect(countText(text, 1)).toBe(text);
    }
  });

  it("rises between the ends and never passes the final value", () => {
    const seen = [0, 0.25, 0.5, 0.75, 1].map((p) => Number(countText("About 15", p).slice(6)));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen)).toBe(15);
    expect(seen[2]).toBeGreaterThan(0);
  });

  it("rounds down: the final value never shows before the count arrives", () => {
    for (const progress of [0.9, 0.95, 0.99, 0.999]) {
      expect(countText("20 years", progress)).not.toBe("20 years");
      expect(Number.parseInt(countText("20 years", progress), 10)).toBeLessThan(20);
      expect(Number.parseInt(countText("About 15", progress).slice(6), 10)).toBeLessThan(15);
    }
  });

  it("keeps thousands separators and decimals as written", () => {
    expect(countText("1,200 streams", 0.5)).toMatch(/^\d{1,3}(,\d{3})* streams$/);
    expect(countText("3.5x", 0)).toBe("0.0x");
    // Ungrouped numbers stay ungrouped, even at four digits.
    expect(countText("Since 2006", 0.5)).toMatch(/^Since \d{1,4}$/);
    expect(countText("Since 2006", 0.99)).toBe("Since 1985");
  });

  it("leaves text with no number alone", () => {
    expect(countText("Large teams", 0.3)).toBe("Large teams");
    expect(hasNumber("Large teams")).toBe(false);
    expect(hasNumber("About 15")).toBe(true);
  });
});
