import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseContent } from "../src/content/load";
import { unadmittedBadgeImages } from "./repo-assets";

const root = new URL("..", import.meta.url).pathname;
const committed = readFileSync(join(root, "content/en.yaml"), "utf8");

const badge = (file: string) =>
  `{ file: ${file}, verify_url: "https://credentials.databricks.com/abc", alt: Stand-in badge, width: 64, height: 64 }`;
const configured = parseContent(
  committed
    .replace(/^champion:\n/m, `champion:\n  badge: ${badge("/champion.png")}\n`)
    .replace(
      /^( {6}- name: Databricks Data Engineer Associate)$/m,
      `$1\n        badge: ${badge("/databricks-associate.png")}`,
    ),
);

describe("repository assets", () => {
  it("holds no Databricks logo or badge besides the configured credential badges", () => {
    const tracked = spawnSync("git", ["ls-files", "--full-name", "-z"], {
      cwd: root,
      encoding: "utf8",
    })
      .stdout.split("\0")
      .filter(Boolean);
    expect(tracked).toContain("apps/web/content/en.yaml");
    expect(unadmittedBadgeImages(tracked, parseContent(committed))).toEqual([]);
  });

  it("admits the configured Champion and certification badge files", () => {
    const tracked = ["apps/web/public/champion.png", "apps/web/public/databricks-associate.png"];
    expect(unadmittedBadgeImages(tracked, configured)).toEqual([]);
  });

  it("rejects a badge-like image the content file does not configure", () => {
    const unconfigured = [
      "apps/web/public/databricks-logo.svg",
      "apps/web/public/old/champion.png",
      "apps/web/src/assets/champion.png",
      "public/champion.png",
    ];
    expect(unadmittedBadgeImages(unconfigured, configured)).toEqual(unconfigured);
    expect(
      unadmittedBadgeImages(["apps/web/public/champion.png"], parseContent(committed)),
    ).toEqual(["apps/web/public/champion.png"]);
  });
});
