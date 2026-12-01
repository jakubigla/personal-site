#!/usr/bin/env python3
"""Check the live site answers what the last deploy promised: the retired CV paths redirect to the
current PDF, www reaches the apex in one hop, the home page revalidates within five minutes and every
hashed asset it references is cached immutably.

Plain unauthenticated requests from the standard library only, so the deploy job runs it with its
AWS credentials cleared and installs nothing, and Jakub runs the same file by hand after an attended
apply (ADR-0018).

usage: live-check.py [--domain jacops.pl] [--expect-html site/index.html]
"""
import argparse
import sys
import urllib.error
import urllib.request
from html.parser import HTMLParser
from typing import NamedTuple
from urllib.parse import urljoin, urlsplit

IMMUTABLE = "public, max-age=31536000, immutable"
# The two known 2020 paths, and an unlisted one in capitals: any other path ending in .pdf redirects.
LEGACY_PATHS = ("/files/jakub_igla_cv.pdf", "/files/jakubigla_cv.pdf", "/files/Old-CV.PDF")
TIMEOUT_SECONDS = 20
# A non-PDF path with a query: the router must keep both when it sends www to the apex.
PROBE = "/about?ref=live"


class Response(NamedTuple):
    status: int
    headers: dict
    body: bytes


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    # A redirect is an answer to assert on, so it must come back as one, not be followed.
    def redirect_request(self, *args, **kwargs):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def fetch(url, method="GET"):
    request = urllib.request.Request(url, method=method, headers={"User-Agent": "site-live-check"})
    try:
        with _opener.open(request, timeout=TIMEOUT_SECONDS) as answer:
            return Response(answer.status, {k.lower(): v for k, v in answer.headers.items()}, answer.read())
    except urllib.error.HTTPError as error:
        return Response(error.code, {k.lower(): v for k, v in error.headers.items()}, error.read())


class _Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("src", "href", "srcset", "imagesrcset") and value:
                self.refs.extend(part.split()[0] for part in value.split(",") if part.strip())


def hashed_assets(page_url, html):
    """The absolute URLs of every content-hashed asset (under /_astro/) the page references."""
    parser = _Assets()
    parser.feed(html)
    urls = {urljoin(page_url, ref) for ref in parser.refs}
    return {u for u in urls if urlsplit(u).path.startswith("/_astro/")}


def _moves_to(response, url, target):
    """A 301 whose Location, resolved against the URL that was requested, is exactly the target."""
    location = response.headers.get("location")
    return response.status == 301 and bool(location) and urljoin(url, location) == target


def run_checks(fetch, domain="jacops.pl", expected_html=None):
    """Every mismatch between the live answers and what is expected, as sentences; empty when all hold."""
    apex, www, cv = f"https://{domain}", f"https://www.{domain}", f"https://{domain}/cv.pdf"
    failures = []

    def get(url, method="HEAD"):
        try:
            return fetch(url, method)
        except OSError as error:
            failures.append(f"{url}: no answer ({error})")
            return None

    for host in (apex, www):
        for path in LEGACY_PATHS:
            answer = get(host + path)
            if answer and not _moves_to(answer, host + path, cv):
                failures.append(f"{host + path} answered {answer.status} (location {answer.headers.get('location')!r}), want 301 to {cv}")

    answer = get(cv)
    if answer and (answer.status != 200 or not answer.headers.get("content-type", "").startswith("application/pdf")):
        failures.append(f"{cv} answered {answer.status} with Content-Type {answer.headers.get('content-type')!r}, want 200 application/pdf with no redirect")

    answer = get(f"{www}/cv.pdf")
    if answer and not _moves_to(answer, f"{www}/cv.pdf", cv):
        failures.append(f"{www}/cv.pdf answered {answer.status} (location {answer.headers.get('location')!r}), want one 301 to {cv}")

    # A plain-http www link goes HTTPS first, then the apex; the path and query survive both hops.
    for tail, target in (("/cv.pdf", cv), (PROBE, f"{apex}{PROBE}")):
        url = f"http://www.{domain}{tail}"
        for _ in range(2):
            answer = get(url)
            if answer is None:
                break
            if answer.status != 301:
                failures.append(f"{url} answered {answer.status}, want a 301 on the way to {target}")
                break
            url = urljoin(url, answer.headers.get("location", ""))
            if url == target:
                break
        else:
            failures.append(f"http://www.{domain}{tail} did not reach {target} in two 301 hops (stopped at {url})")

    home = get(f"{apex}/", "GET")
    if home:
        max_age = [p.strip()[8:] for p in home.headers.get("cache-control", "").split(",") if p.strip().startswith("max-age=")]
        if home.status != 200 or not max_age or not max_age[0].isdigit() or int(max_age[0]) > 300:
            failures.append(f"{apex}/ answered {home.status} with Cache-Control {home.headers.get('cache-control')!r}, want 200 and a max-age of 300 s or less")
        if expected_html is not None and home.body != expected_html:
            failures.append(f"{apex}/ is not the HTML this run uploaded; the previous release may still be served")
        assets = hashed_assets(f"{apex}/", home.body.decode("utf-8", "replace"))
        if not assets:
            failures.append(f"{apex}/ references no hashed assets under /_astro/; the parser or the build changed")
        for asset in sorted(assets):
            answer = get(asset)
            if answer and (answer.status != 200 or answer.headers.get("cache-control") != IMMUTABLE):
                failures.append(f"{asset} answered {answer.status} with Cache-Control {answer.headers.get('cache-control')!r}, want {IMMUTABLE!r}")
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--domain", default="jacops.pl")
    parser.add_argument("--expect-html", help="the home page this run uploaded; the live answer must match it byte for byte")
    args = parser.parse_args()
    expected = None
    if args.expect_html:
        with open(args.expect_html, "rb") as handle:
            expected = handle.read()
    failures = run_checks(fetch, args.domain, expected)
    for failure in failures:
        print(f"FAIL {failure}", file=sys.stderr)
    if failures:
        sys.exit(1)
    print(f"live check passed for {args.domain}")


if __name__ == "__main__":
    main()
