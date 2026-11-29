// Runs the CloudFront Function written in the site-hosting module against sample requests. The
// code is read out of the Terraform source and its interpolations filled in, so what runs here is
// what the apply publishes. Exit 1 when any case fails.
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../modules/site-hosting/main.tf", import.meta.url), "utf8");
const heredoc = /aws_cloudfront_function" "router" \{[\s\S]*?code\s*=\s*<<-JS\n([\s\S]*?)\n\s*JS\n/.exec(source);
if (!heredoc) {
  console.error("FAIL the router function's code was not found in main.tf");
  process.exit(1);
}
// The default list is read from the variable so the test runs the paths the apply publishes.
const legacyBlock = /variable "legacy_cv_paths" \{[\s\S]*?default\s*=\s*(\[[\s\S]*?\])\n/.exec(source);
if (!legacyBlock) {
  console.error("FAIL the legacy_cv_paths default was not found in main.tf");
  process.exit(1);
}
const legacyPaths = JSON.parse(legacyBlock[1].replace(/,\s*\]$/, "]"));
const values = {
  "local.www": "www.jacops.pl",
  "var.domain": "jacops.pl",
  "jsonencode(var.legacy_cv_paths)": JSON.stringify(legacyPaths),
};
const code = heredoc[1].replace(/\$\{([^}]+)\}/g, (_, expr) => {
  if (!(expr in values)) throw new Error(`router code uses an interpolation the test cannot fill: ${expr}`);
  return values[expr];
});
const handler = new Function(`${code}\nreturn handler;`)();

// CloudFront always sends a querystring object, empty when the request has no query.
const request = (host, uri, querystring = {}) => handler({ request: { uri, querystring, headers: { host: { value: host } } } });
let failed = 0;
const check = (name, ok) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed += 1;
};

const root = request("www.jacops.pl", "/");
check("https://www.jacops.pl/ answers 301 to https://jacops.pl/", root.statusCode === 301 && root.headers.location.value === "https://jacops.pl/");
const deep = request("www.jacops.pl", "/cv.pdf");
check("the redirect keeps the request path", deep.statusCode === 301 && deep.headers.location.value === "https://jacops.pl/cv.pdf");
const apex = request("jacops.pl", "/");
check("the apex is served, not redirected", apex.statusCode === undefined && apex.uri === "/index.html");

const target = "https://jacops.pl/cv.pdf";
const moved = (r) => r.statusCode === 301 && r.headers.location.value === target;
check("the default list names paths", legacyPaths.length > 0);
for (const path of legacyPaths) check(`${path} answers 301 to /cv.pdf`, moved(request("jacops.pl", path)));
check("an unlisted /x/old-cv.PDF answers 301 to /cv.pdf", moved(request("jacops.pl", "/x/old-cv.PDF")));
check("/cv.pdf is served with no redirect", request("jacops.pl", "/cv.pdf").statusCode === undefined);
check("a non-PDF path passes through untouched", request("jacops.pl", "/about.html").uri === "/about.html");
check("the two known 2020 paths are listed", ["/files/jakub_igla_cv.pdf", "/files/jakubigla_cv.pdf"].every((p) => legacyPaths.includes(p)));
for (const path of legacyPaths) check(`www plus ${path} is one 301 straight to /cv.pdf`, moved(request("www.jacops.pl", path)));
check("www plus an unlisted PDF is one 301 straight to /cv.pdf", moved(request("www.jacops.pl", "/old/cv.pdf")));
check("www keeps a non-PDF path", request("www.jacops.pl", "/about").headers.location.value === "https://jacops.pl/about");
const location = (r) => r.statusCode === 301 && r.headers.location.value;
check(
  "www keeps the query string",
  location(request("www.jacops.pl", "/about", { utm_source: { value: "x" } })) === "https://jacops.pl/about?utm_source=x",
);
check(
  "www keeps every parameter: a repeated key once per value, an empty value as a bare key, each value as given",
  location(
    request("www.jacops.pl", "/", {
      q: { value: "a%20b" },
      tag: { value: "one", multiValue: [{ value: "one" }, { value: "two" }] },
      flag: { value: "" },
    }),
  ) === "https://jacops.pl/?q=a%20b&tag=one&tag=two&flag",
);
check("www with no query adds no ?", location(request("www.jacops.pl", "/about", {})) === "https://jacops.pl/about");

process.exit(failed ? 1 : 0);
