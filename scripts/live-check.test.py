#!/usr/bin/env python3
"""Behaviour tests for live-check.py against a fake site: the checks pass on a conforming answer
and each way the live site can drift from it fails the run."""
import importlib.util
import pathlib
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

spec = importlib.util.spec_from_file_location("live_check", pathlib.Path(__file__).with_name("live-check.py"))
live = importlib.util.module_from_spec(spec)
spec.loader.exec_module(live)

IMMUTABLE = "public, max-age=31536000, immutable"
CV = "https://jacops.pl/cv.pdf"
HOME = b'<html><head><link rel="stylesheet" href="/_astro/app.AAA111.css"><script type="module" src="/_astro/app.BBB222.js"></script></head><body><img src="/_astro/pic.CCC333.webp"><a href="/about">x</a></body></html>'


def redirect(location):
    return live.Response(301, {"location": location}, b"")


def conforming():
    """What the live site answers when everything holds."""
    site = {}
    for host in ("jacops.pl", "www.jacops.pl"):
        for path in ("/files/jakub_igla_cv.pdf", "/files/jakubigla_cv.pdf", "/files/Old-CV.PDF"):
            site[f"https://{host}{path}"] = redirect(CV)
    site[CV] = live.Response(200, {"content-type": "application/pdf"}, b"")
    site["https://www.jacops.pl/cv.pdf"] = redirect(CV)
    site["http://www.jacops.pl/cv.pdf"] = redirect("https://www.jacops.pl/cv.pdf")
    site["http://www.jacops.pl/about?ref=live"] = redirect("https://www.jacops.pl/about?ref=live")
    site["https://www.jacops.pl/about?ref=live"] = redirect("https://jacops.pl/about?ref=live")
    site["https://jacops.pl/"] = live.Response(200, {"cache-control": "public, max-age=300"}, HOME)
    for name in ("app.AAA111.css", "app.BBB222.js", "pic.CCC333.webp"):
        site[f"https://jacops.pl/_astro/{name}"] = live.Response(200, {"cache-control": IMMUTABLE}, b"")
    return site


def run(site, **kwargs):
    def fetch(url, method="GET"):
        if url not in site:
            return live.Response(404, {}, b"")
        return site[url]

    return live.run_checks(fetch, **kwargs)


class LiveCheck(unittest.TestCase):
    failing = staticmethod(run)

    def test_conforming_site_passes(self):
        self.assertEqual(run(conforming()), [])

    def test_legacy_cv_must_be_a_301_to_the_current_pdf(self):
        for answer in (live.Response(403, {}, b""), live.Response(404, {}, b""), live.Response(302, {"location": CV}, b""), redirect("https://jacops.pl/")):
            site = conforming()
            site["https://jacops.pl/files/jakub_igla_cv.pdf"] = answer
            self.assertTrue(self.failing(site), answer)

    def test_a_301_without_a_location_or_landing_on_www_fails(self):
        site = conforming()
        site["https://jacops.pl/files/jakubigla_cv.pdf"] = live.Response(301, {}, b"")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["https://www.jacops.pl/files/jakub_igla_cv.pdf"] = redirect("/cv.pdf")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["https://www.jacops.pl/cv.pdf"] = live.Response(301, {}, b"")
        self.assertTrue(self.failing(site))
        site["https://www.jacops.pl/cv.pdf"] = redirect("/cv.pdf")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["https://jacops.pl/files/Old-CV.PDF"] = redirect("/cv.pdf")
        self.assertEqual(run(site), [])

    def test_current_pdf_must_be_served_as_a_pdf(self):
        site = conforming()
        site[CV] = live.Response(200, {"content-type": "text/html"}, b"")
        self.assertTrue(self.failing(site))

    def test_every_pdf_path_on_both_hosts_is_checked(self):
        for url in ("https://jacops.pl/files/jakubigla_cv.pdf", "https://www.jacops.pl/files/jakub_igla_cv.pdf", "https://jacops.pl/files/Old-CV.PDF"):
            site = conforming()
            site[url] = live.Response(403, {}, b"")
            self.assertTrue(self.failing(site), url)

    def test_current_pdf_is_served_without_redirect(self):
        site = conforming()
        site[CV] = redirect(CV)
        self.assertTrue(self.failing(site))
        site[CV] = live.Response(404, {}, b"")
        self.assertTrue(self.failing(site))

    def test_www_is_one_hop_and_http_at_most_two(self):
        site = conforming()
        site["https://www.jacops.pl/cv.pdf"] = redirect("https://www.jacops.pl/cv.pdf?x")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["http://www.jacops.pl/cv.pdf"] = redirect("http://jacops.pl/cv.pdf")
        site["http://jacops.pl/cv.pdf"] = redirect("https://jacops.pl/cv.pdf")
        self.assertEqual(run(site), [])
        site["http://jacops.pl/cv.pdf"] = redirect("https://www.jacops.pl/cv.pdf")
        self.assertTrue(self.failing(site))

    def test_plain_http_www_link_keeps_its_path_and_query_to_the_apex(self):
        site = conforming()
        site["https://www.jacops.pl/about?ref=live"] = redirect("https://jacops.pl/about")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["https://www.jacops.pl/about?ref=live"] = redirect("https://jacops.pl/")
        self.assertTrue(self.failing(site))
        site = conforming()
        site["http://www.jacops.pl/about?ref=live"] = redirect("https://jacops.pl/about?ref=live")
        self.assertEqual(run(site), [])
        site["http://www.jacops.pl/about?ref=live"] = redirect("https://www.jacops.pl/about?ref=live")
        site["https://www.jacops.pl/about?ref=live"] = redirect("https://www.jacops.pl/about?ref=live")
        self.assertTrue(self.failing(site))

    def test_home_page_is_cached_for_at_most_five_minutes(self):
        site = conforming()
        site["https://jacops.pl/"] = live.Response(200, {"cache-control": "public, max-age=301"}, HOME)
        self.assertTrue(self.failing(site))
        site["https://jacops.pl/"] = live.Response(200, {}, HOME)
        self.assertTrue(self.failing(site))

    def test_every_hashed_asset_the_page_references_is_immutable(self):
        for name in ("app.AAA111.css", "app.BBB222.js", "pic.CCC333.webp"):
            site = conforming()
            site[f"https://jacops.pl/_astro/{name}"] = live.Response(200, {"cache-control": "public, max-age=300"}, b"")
            self.assertTrue(self.failing(site), name)
        site = conforming()
        site["https://jacops.pl/_astro/pic.CCC333.webp"] = live.Response(404, {}, b"")
        self.assertTrue(self.failing(site))

    def test_a_page_with_no_hashed_assets_fails_rather_than_passing_empty(self):
        site = conforming()
        site["https://jacops.pl/"] = live.Response(200, {"cache-control": "public, max-age=300"}, b"<html></html>")
        self.assertTrue(self.failing(site))

    def test_live_html_must_be_the_html_the_run_uploaded(self):
        self.assertEqual(run(conforming(), expected_html=HOME), [])
        self.assertTrue(run(conforming(), expected_html=b"<html>previous release</html>"))

    def test_asset_parser_reads_hashed_assets_only(self):
        found = live.hashed_assets("https://jacops.pl/", HOME.decode())
        self.assertEqual(sorted(found), ["https://jacops.pl/_astro/app.AAA111.css", "https://jacops.pl/_astro/app.BBB222.js", "https://jacops.pl/_astro/pic.CCC333.webp"])

    def test_a_network_error_is_a_failure_not_a_crash(self):
        def fetch(url, method="GET"):
            raise OSError("unreachable")

        self.assertTrue(live.run_checks(fetch))


class _Handler(BaseHTTPRequestHandler):
    # The redirect target answers 200, so a fetch that followed the redirect would see 200, not 301.
    def do_HEAD(self):
        if self.path == "/cv.pdf":
            self.send_response(200)
        else:
            self.send_response(301)
            self.send_header("Location", "/cv.pdf")
        self.end_headers()

    def log_message(self, *args):
        pass


class RealFetch(unittest.TestCase):
    def test_a_redirect_is_returned_not_followed(self):
        server = HTTPServer(("127.0.0.1", 0), _Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        answer = live.fetch(f"http://127.0.0.1:{server.server_port}/old.pdf", "HEAD")
        self.assertEqual((answer.status, answer.headers["location"]), (301, "/cv.pdf"))


if __name__ == "__main__":
    sys.exit(0 if unittest.main(exit=False).result.wasSuccessful() else 1)
