import type { Browser } from "@playwright/test";

const isLocalScheme = (url: string) => /^(data|blob|about):/.test(url);

const SETTLE_MS = 2_000;

// Runs in the page. Every URL the page names for a runtime resource, made absolute against the
// document or the stylesheet it sits in. A resource the page names but this load never fetched
// still counts: a font for a glyph this page lacks, a srcset candidate for another screen, a video
// poster, or an @import, all reach another origin on some visitor's load.
function collectReferences(): string[] {
  const refs: string[] = [];
  const add = (value: string | null, base: string) => {
    if (!value) return;
    try {
      refs.push(new URL(value.trim(), base).href);
    } catch {
      refs.push(value.trim());
    }
  };
  const cssUrls = (text: string, base: string) => {
    for (const match of text.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)) add(match[2], base);
  };
  const doc = document.baseURI;

  for (const el of document.querySelectorAll("[src]")) add(el.getAttribute("src"), doc);
  // Only a link relation that makes the browser fetch or contact something is a runtime resource.
  // canonical, alternate, author, me and the like are metadata: no request, so no reference.
  const fetching = new Set([
    "stylesheet",
    "preload",
    "modulepreload",
    "icon",
    "apple-touch-icon",
    "manifest",
    "prefetch",
    "preconnect",
    "dns-prefetch",
  ]);
  for (const el of document.querySelectorAll("link[href]")) {
    const rels = (el.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
    if (rels.some((rel) => fetching.has(rel))) add(el.getAttribute("href"), doc);
  }
  // A ping attribute makes the browser post a beacon to that URL when the link is followed.
  for (const el of document.querySelectorAll("a[ping], area[ping]")) {
    for (const url of (el.getAttribute("ping") ?? "").split(/\s+/)) add(url, doc);
  }
  for (const el of document.querySelectorAll("[poster]")) add(el.getAttribute("poster"), doc);
  for (const el of document.querySelectorAll("object[data]")) add(el.getAttribute("data"), doc);
  for (const el of document.querySelectorAll("[srcset]")) {
    // Candidates are "url descriptor" pairs split by commas; a comma inside a data: URL only
    // yields fragments that resolve to this origin, so splitting on every comma is safe.
    for (const candidate of (el.getAttribute("srcset") ?? "").split(",")) {
      add(candidate.trim().split(/\s+/)[0] ?? "", doc);
    }
  }
  for (const el of document.querySelectorAll("[style]"))
    cssUrls(el.getAttribute("style") ?? "", doc);

  const walk = (rules: CSSRuleList, base: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSImportRule) {
        add(rule.href, base);
        if (rule.styleSheet) readSheet(rule.styleSheet);
      } else {
        cssUrls(rule.cssText, base);
        if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules, base);
      }
    }
  };
  const readSheet = (sheet: CSSStyleSheet) => {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      // A sheet from another origin cannot be read, but its <link> is already reported.
      return;
    }
    walk(rules, sheet.href ?? doc);
  };
  for (const sheet of document.styleSheets) readSheet(sheet);
  // A grouping rule's text repeats its children's, so one URL can be read twice.
  return [...new Set(refs)];
}

// Runs in the page. Scrolls to the bottom in viewport steps, pausing so lazy content and scroll
// handlers get to run, then returns to the top. NFR-016 is about loading and scrolling the page.
async function scrollThrough(): Promise<void> {
  const pause = () => new Promise((resolve) => setTimeout(resolve, 150));
  let y = 0;
  for (let i = 0; i < 200; i++) {
    const height = document.documentElement.scrollHeight;
    if (y >= height - window.innerHeight) break;
    y = Math.min(y + window.innerHeight, height);
    window.scrollTo(0, y);
    await pause();
  }
  window.scrollTo(0, document.documentElement.scrollHeight);
  await pause();
  window.scrollTo(0, 0);
}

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
    await page.evaluate(scrollThrough);
    // networkidle only means half a second of quiet: a script that waits longer before it calls
    // out would slip past, so the request listener stays on for a further settle period.
    await page.waitForTimeout(SETTLE_MS);
    await Promise.all(pending);

    for (const ref of await page.evaluate(collectReferences)) {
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
