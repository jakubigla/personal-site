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
const values = { "local.www": "www.jacops.pl", "var.domain": "jacops.pl" };
const code = heredoc[1].replace(/\$\{([^}]+)\}/g, (_, expr) => {
  if (!(expr in values)) throw new Error(`router code uses an interpolation the test cannot fill: ${expr}`);
  return values[expr];
});
const handler = new Function(`${code}\nreturn handler;`)();

const request = (host, uri) => handler({ request: { uri, headers: { host: { value: host } } } });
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

process.exit(failed ? 1 : 0);
