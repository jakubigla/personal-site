import type { Browser } from "@playwright/test";

const isLocalScheme = (url: string) => /^(data|blob|about):/.test(url);

// Everything that would make the page depend on, or tell, a third party: a request to another
// origin, an element that names one (a preconnect makes no request but still reaches out), and any
// cookie, whether set by a header or by script. JavaScript stays on so a script that phones home
// is given the chance to; the site ships none, so nothing is lost by that.
export async function thirdPartyViolations(browser: Browser, pageUrl: string): Promise<string[]> {
  const origin = new URL(pageUrl).origin;
  const context = await browser.newContext({ javaScriptEnabled: true });
  const found: string[] = [];
  const pending: Promise<void>[] = [];
  try {
    const page = await context.newPage();
    page.on("request", (request) => {
      const url = request.url();
      if (!isLocalScheme(url) && new URL(url).origin !== origin) found.push(`request to ${url}`);
    });
    page.on("response", (response) => {
      pending.push(
        response.allHeaders().then((headers) => {
          if (headers["set-cookie"]) found.push(`Set-Cookie header from ${response.url()}`);
        }),
      );
    });
    await page.goto(pageUrl, { waitUntil: "networkidle" });
    await Promise.all(pending);

    const referenced = await page.evaluate(() =>
      [...document.querySelectorAll("[src], link[href]")].map(
        (el) => el.getAttribute("src") ?? el.getAttribute("href") ?? "",
      ),
    );
    for (const ref of referenced) {
      if (!isLocalScheme(ref) && new URL(ref, pageUrl).origin !== origin) {
        found.push(`reference to ${ref}`);
      }
    }
    for (const cookie of await context.cookies()) found.push(`cookie ${cookie.name}`);
  } finally {
    await context.close();
  }
  return found;
}
