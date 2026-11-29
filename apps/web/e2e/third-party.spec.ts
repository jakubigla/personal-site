import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { thirdPartyViolations } from "./third-party";

const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );

test("the built page loads nothing from another origin and sets no cookie", async ({
  browser,
  baseURL,
}) => {
  expect(await thirdPartyViolations(browser, `${baseURL}/`)).toEqual([]);
});

test("the 404 page loads nothing from another origin and sets no cookie", async ({
  browser,
  baseURL,
}) => {
  expect(await thirdPartyViolations(browser, `${baseURL}/no-such-page-here`)).toEqual([]);
});

// The check must fail a build that breaks the rule: these pages stand in for one.
test.describe("a page that breaks the rule fails the check", () => {
  let other: Server;
  let site: Server;
  let siteUrl: string;
  let otherUrl: string;

  test.beforeAll(async () => {
    other = createServer((_req, res) => {
      res.setHeader("content-type", "text/javascript");
      res.end("");
    });
    otherUrl = await listen(other);
    site = createServer((req, res) => {
      res.setHeader("content-type", "text/html");
      if (req.url === "/script") res.end(`<script src="${otherUrl}/x.js"></script>`);
      else if (req.url === "/preconnect") res.end(`<link rel="preconnect" href="${otherUrl}">`);
      else if (req.url === "/header-cookie") {
        res.setHeader("set-cookie", "visitor=1; Path=/");
        res.end("<p>hi</p>");
      } else if (req.url === "/script-cookie") {
        res.end("<script>document.cookie = 'visitor=1; path=/'</script>");
      } else if (req.url === "/unused-font") {
        // No text on the page uses the family, so the font is named but never fetched.
        res.end(
          `<style>@font-face { font-family: Unused; src: url("${otherUrl}/f.woff2"); }</style><p>hi</p>`,
        );
      } else if (req.url === "/srcset") {
        res.end(`<img alt="" src="/a.png" srcset="/a.png 1x, ${otherUrl}/b.png 9x">`);
      } else if (req.url === "/poster") {
        res.end(`<video poster="${otherUrl}/p.png" preload="none"></video>`);
      } else if (req.url === "/late-request") {
        res.end(`<script>setTimeout(() => fetch("${otherUrl}/late"), 1200)</script>`);
      } else if (req.url === "/scroll-cookie") {
        // Tall page; the script acts only once the visitor has scrolled down.
        res.end(
          `<div style="height:6000px">tall</div><script>
            addEventListener("scroll", () => {
              if (scrollY > 500) {
                document.cookie = "visitor=1; path=/";
                fetch("${otherUrl}/scrolled");
              }
            }, { once: true });
          </script>`,
        );
      } else if (req.url === "/canonical") {
        res.end(`<link rel="canonical" href="https://jacops.pl/"><p>hi</p>`);
      } else if (req.url === "/foreign-stylesheet") {
        res.end(`<link rel="stylesheet" href="${otherUrl}/s.css">`);
      } else if (req.url === "/ping") {
        res.end(`<a href="/" ping="${otherUrl}/beacon">go</a>`);
      } else res.end("<p>clean</p>");
    });
    siteUrl = await listen(site);
  });
  test.afterAll(() => {
    other.close();
    site.close();
  });

  test("a clean page passes", async ({ browser }) => {
    expect(await thirdPartyViolations(browser, `${siteUrl}/`)).toEqual([]);
  });

  test("a script from another origin fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/script`);
    expect(found.join("\n")).toContain(`request to ${otherUrl}/x.js`);
  });

  test("a reference to another origin fails even before it makes a request", async ({
    browser,
  }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/preconnect`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}`);
  });

  test("a cookie set by a header fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/header-cookie`);
    expect(found.join("\n")).toContain("Set-Cookie header");
  });

  test("a cookie set by script fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/script-cookie`);
    expect(found).toContain("cookie visitor");
  });

  test("a font from another origin fails even when this page never loads it", async ({
    browser,
  }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/unused-font`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}/f.woff2`);
  });

  test("an image candidate from another origin fails even when another one is picked", async ({
    browser,
  }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/srcset`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}/b.png`);
  });

  test("a video poster from another origin fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/poster`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}/p.png`);
  });

  test("a request a script makes after the network goes quiet fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/late-request`);
    expect(found.join("\n")).toContain(`request to ${otherUrl}/late`);
  });

  test("a script that acts only on scroll fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/scroll-cookie`);
    expect(found).toContain("cookie visitor");
    expect(found.join("\n")).toContain(`request to ${otherUrl}/scrolled`);
  });

  test("a canonical link to another origin is metadata, not a resource", async ({ browser }) => {
    expect(await thirdPartyViolations(browser, `${siteUrl}/canonical`)).toEqual([]);
  });

  test("a stylesheet link to another origin still fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/foreign-stylesheet`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}/s.css`);
  });

  test("a ping beacon to another origin fails", async ({ browser }) => {
    const found = await thirdPartyViolations(browser, `${siteUrl}/ping`);
    expect(found.join("\n")).toContain(`reference to ${otherUrl}/beacon`);
  });
});
