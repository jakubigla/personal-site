import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCurve } from "../graph/ease";
import { readTimings, stateAt, totalMs, type Timings } from "./timeline";
import { cssToken } from "../design/css-token";

// The real token file: the sequence's lengths are served from it, so the test reads what ships.
const tokenCss = readFileSync(new URL("../design/tokens.css", import.meta.url), "utf8");
const token = (name: string) => cssToken(tokenCss, name);
const timings = readTimings(token);

const OLD = "JacOps - Cloud Native and Cyber Security";
const NEW = "Principal Data Platform Architect. Databricks Partner Champion.";
const at = (t: number, t0: Timings = timings) =>
  stateAt(t, t0, OLD, NEW, parseCurve(token("--ease-stage")));

describe("the sequence's length", () => {
  it("is about 4 s, read from the tokens", () => {
    expect(totalMs(timings)).toBeGreaterThanOrEqual(3800);
    expect(totalMs(timings)).toBeLessThanOrEqual(4200);
  });

  it("is zero when the tokens are missing, so a broken token file skips it rather than stalls", () => {
    expect(totalMs(readTimings(() => ""))).toBe(0);
    expect(
      at(
        0,
        readTimings(() => ""),
      ).done,
    ).toBe(true);
  });

  it("is over once its length has passed, and not before", () => {
    expect(at(totalMs(timings) - 1).done).toBe(false);
    expect(at(totalMs(timings)).done).toBe(true);
  });
});

describe("the starting page", () => {
  it("shows the old title whole, with no cursor and nothing tilted", () => {
    const s = at(0);
    expect(s.before + s.selected + s.after).toBe(OLD);
    expect(s.after).toBe(OLD);
    expect(s.caret).toBe(false);
    expect([s.tilt, s.shrink, s.assemble]).toEqual([0, 0, 0]);
  });
});

describe("the edit", () => {
  const { hold, select } = timings;

  it("selects the old title from its start while a cursor shows", () => {
    const half = at(hold + select / 2);
    expect(half.caret).toBe(true);
    expect(half.selected.length).toBeGreaterThan(0);
    expect(half.selected.length).toBeLessThan(OLD.length);
    expect(half.selected + half.after).toBe(OLD);
    // Just before the deletion the whole title is selected.
    expect(at(hold + select - 0.01).selected).toBe(OLD);
  });

  it("deletes the selection at once and leaves the cursor in an empty line", () => {
    const s = at(hold + select + 1);
    expect([s.before, s.selected, s.after]).toEqual(["", "", ""]);
    expect(s.caret).toBe(true);
  });

  it("types the new headline from its first character to its last", () => {
    const start = hold + select + timings.delete;
    const typing = at(start + timings.type / 2);
    expect(NEW.startsWith(typing.before)).toBe(true);
    expect(typing.before.length).toBeGreaterThan(0);
    expect(typing.before.length).toBeLessThan(NEW.length);
    expect(typing.caret).toBe(true);
    expect(at(start + timings.type).before).toBe(NEW);
  });

  it("never types backwards", () => {
    let length = 0;
    for (let t = 0; t <= totalMs(timings); t += 16) {
      const s = at(t);
      if (s.before.length > 0) {
        expect(s.before.length).toBeGreaterThanOrEqual(length);
        length = s.before.length;
      }
    }
  });
});

describe("the old title", () => {
  it("is shown for no more than about a second, and never again", () => {
    let last = 0;
    for (let t = 0; t <= totalMs(timings); t++) {
      const s = at(t);
      if ((s.selected + s.after).includes("JacOps")) last = t;
      if (t > last + 1) expect(s.before + s.selected + s.after).not.toContain("JacOps");
    }
    expect(last).toBeLessThanOrEqual(1100);
    expect(last).toBeGreaterThanOrEqual(900);
  });
});

describe("after the headline is typed", () => {
  const typed = timings.hold + timings.select + timings.delete + timings.type;

  it("tilts the page back, then shrinks it to a sheet, then assembles the hero, in that order", () => {
    expect(at(typed - 1).tilt).toBe(0);
    const tilting = at(typed + timings.tilt / 2);
    expect(tilting.tilt).toBeGreaterThan(0);
    expect(tilting.tilt).toBeLessThan(1);
    expect(tilting.shrink).toBe(0);

    const shrinkStart = typed + timings.tilt;
    expect(at(shrinkStart).tilt).toBe(1);
    const shrinking = at(shrinkStart + timings.shrink / 2);
    expect(shrinking.shrink).toBeGreaterThan(0);
    expect(shrinking.shrink).toBeLessThan(1);
    expect(shrinking.assemble).toBe(0);

    const assembleStart = shrinkStart + timings.shrink;
    expect(at(assembleStart).shrink).toBe(1);
    const assembling = at(assembleStart + timings.assemble / 2);
    expect(assembling.assemble).toBeGreaterThan(0);
    expect(assembling.assemble).toBeLessThan(1);
    expect(at(assembleStart + timings.assemble).assemble).toBe(1);
  });

  it("keeps the typed headline on the sheet throughout", () => {
    for (const t of [typed, typed + timings.tilt, typed + timings.tilt + timings.shrink]) {
      expect(at(t).before).toBe(NEW);
    }
  });

  it("takes the shape of each move from the stage easing: it starts and ends on its marks", () => {
    expect(at(typed).tilt).toBe(0);
    expect(at(typed + timings.tilt).tilt).toBe(1);
  });
});
