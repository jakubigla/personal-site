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
});
