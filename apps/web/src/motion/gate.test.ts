import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const source = readFileSync(new URL("./gate.js", import.meta.url), "utf8");

// Runs the head script against a stand-in browser and returns the data-act1 it set, if any.
function run({ reduced = false, seen = false, storageThrows = false, hash = "" } = {}) {
  const dataset: Record<string, string> = {};
  const globals = {
    sessionStorage: {
      getItem: () => {
        if (storageThrows) throw new Error("blocked");
        return seen ? "1" : null;
      },
    },
    matchMedia: () => ({ matches: reduced }),
    location: { hash },
  };
  new Function("document", ...Object.keys(globals), source)(
    { documentElement: { dataset } },
    ...Object.values(globals),
  );
  return dataset.act1;
}

describe("Act 1 gate script", () => {
  it("turns Act 1 on for a first visit with motion allowed", () => {
    expect(run()).toBe("on");
  });

  it("leaves Act 1 off with prefers-reduced-motion", () => {
    expect(run({ reduced: true })).toBeUndefined();
  });

  it("leaves Act 1 off once it has been seen this session", () => {
    expect(run({ seen: true })).toBeUndefined();
  });

  it("leaves Act 1 off for a link to a section, which goes straight there", () => {
    expect(run({ hash: "#contact" })).toBeUndefined();
  });

  it("leaves Act 1 off when storage is blocked rather than replaying it on every load", () => {
    expect(run({ storageThrows: true })).toBeUndefined();
  });

  it("stays under 1 KB", () => {
    expect(gzipSync(source).length).toBeLessThan(1024);
    expect(Buffer.byteLength(source)).toBeLessThan(1024);
  });
});
