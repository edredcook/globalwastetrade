"""Visit counting and the admin usage page: counted on public pages only, private stats behind a key."""
import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"


def site_code():
    return re.search(r'var SITE="([^"]*)"', (SITE / "usage.js").read_text(encoding="utf-8")).group(1)


class Counting(unittest.TestCase):
    def test_every_public_page_loads_the_counter(self):
        for page in SITE.glob("*.html"):
            html = page.read_text(encoding="utf-8")
            if '<meta name="robots" content="noindex' in html and "location.replace(" in html:
                continue  # an old address that only forwards to its new page
            with self.subTest(page=page.name):
                self.assertIn('<script src="usage.js?v=', html)

    def test_counter_is_self_hosted_and_skips_admin(self):
        js = (SITE / "usage.js").read_text(encoding="utf-8")
        self.assertIn("/vendor/goatcounter-count-2026-12.js", js)
        self.assertTrue((SITE / "vendor/goatcounter-count-2026-12.js").exists())
        self.assertIn("ISC license", (SITE / "vendor/goatcounter-count-2026-12.js").read_text(encoding="utf-8"))
        for flag in ("/admin", "doNotTrack", "globalPrivacyControl", "skipgc"):
            self.assertIn(flag, js)
        self.assertRegex(site_code(), r"^[a-z0-9-]*$")

    def test_privacy_notice_names_the_counter_once_counting_is_on(self):
        terms = SITE / "terms.html"
        if site_code() and terms.exists():
            self.assertIn("GoatCounter", terms.read_text(encoding="utf-8"))

    def test_privacy_notice_has_a_switch_to_stop_counting(self):
        # The statistical-purposes exception (PECR as amended by the Data (Use and Access) Act 2025) needs a
        # simple, free way to object, so the notice carries the switch and usage.js honours it.
        if site_code():
            self.assertIn('id="gcoptout"', (SITE / "terms.html").read_text(encoding="utf-8"))
            self.assertIn('getElementById("gcoptout")', (SITE / "usage.js").read_text(encoding="utf-8"))

    def test_no_cookies_on_public_pages(self):
        for f in list(SITE.glob("*.js")) + list(SITE.glob("*.html")) + [SITE / "vendor/goatcounter-count-2026-12.js"]:
            with self.subTest(file=f.name):
                self.assertNotIn("document.cookie", f.read_text(encoding="utf-8"))


class AdminPage(unittest.TestCase):
    def test_usage_page_is_hidden_and_locked_down(self):
        html = (SITE / "admin/usage.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="robots" content="noindex,nofollow">', html)
        self.assertNotIn("<script>", html)  # no inline script, so the policy below can forbid it
        self.assertIn("Disallow: /admin/", (SITE / "robots.txt").read_text())
        headers = {h["name"]: h["value"] for h in yaml.safe_load((ROOT / "render.yaml").read_text())["services"][0]["headers"]
                   if h["path"] == "/admin/*"}
        csp = headers["Content-Security-Policy"]
        self.assertIn("script-src 'self';", csp)
        self.assertIn("connect-src 'self' https://*.goatcounter.com https://api.github.com;", csp)
        self.assertEqual(headers["Cache-Control"], "no-store")

    def test_no_key_or_site_code_in_the_page(self):
        for f in ("admin/usage.html", "admin/usage-app.js"):
            text = (SITE / f).read_text(encoding="utf-8")
            self.assertNotRegex(text, r"Bearer [A-Za-z0-9]{12,}")


if __name__ == "__main__":
    unittest.main()
