"""pipeline/prerender.js writes the text edited at /admin into the pages on deploy (render.yaml)."""
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
PAGES = {"overview.html": "home", "plastics.html": "plastics", "tyres.html": "tyres", "methods.html": "methods", "about.html": "about", "ai.html": "ai"}


def words(s):
    s = re.sub(r"<(style|script)\b.*?</\1>", " ", s, flags=re.S)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", s))


class Prerender(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which("node"):
            raise unittest.SkipTest("node not installed")
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name)
        r = subprocess.run(["node", str(ROOT / "pipeline" / "prerender.js"), str(cls.out)], capture_output=True, text=True, encoding="utf-8")
        cls.log, cls.code = r.stdout + r.stderr, r.returncode

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def html(self, page):
        return (self.out / page).read_text(encoding="utf-8")

    def test_every_page_is_written(self):
        self.assertEqual(self.code, 0, self.log)

    def test_text_slots_are_filled(self):
        for page in PAGES:
            h = self.html(page)
            with self.subTest(page=page):
                self.assertEqual(re.findall(r'data-(?:text|md)="[^"]+"></', h), [])
                self.assertNotIn("Missing source", h)
                self.assertGreater(len(words(h)), 2 * len(words((SITE / page).read_text(encoding="utf-8"))))
                self.assertNotIn("[[", re.sub(r"<script.*?</script>", "", h, flags=re.S))

    def test_an_edited_paragraph_reaches_the_page(self):
        first = json.loads((SITE / "content" / "about.json").read_text(encoding="utf-8"))["lead"].split("\n")[0]
        plain = re.split(r"[\[*(<&]", first)[0].strip()
        self.assertGreater(len(plain), 20)
        self.assertIn(plain, words(self.html("about.html")))

    def test_home_and_validation(self):
        h = self.html("index.html")
        n = len(json.loads((SITE / "content" / "landing.json").read_text(encoding="utf-8"))["tiles"])
        self.assertEqual(len(re.findall(r"<li>", h.split("<noscript>")[1].split("</noscript>")[0])), n)
        self.assertNotRegex(h.split("<noscript>")[1].split("</noscript>")[0], r"\{\w+\}")
        self.assertNotIn("<tbody></tbody>", self.html("validation.html"))
        # the addresses for AI tools can be read without scripts, from Home and from the page itself
        for page in ("index.html", "ai.html"):
            for a in ("https://globalwastetrade.org/llms.txt", "https://globalwastetrade.org/api/v1/index.json", "workers.dev/mcp"):
                self.assertIn(a, self.html(page).split("<main")[1])
        self.assertIn("would count the trade twice", self.html("ai.html"))

    def test_dates(self):
        up = json.loads((SITE / "data" / "manifest.json").read_text(encoding="utf-8"))["updated"]
        dates = re.findall(r"<lastmod>([^<]+)</lastmod>", self.html("sitemap.xml"))
        self.assertGreaterEqual(len(dates), 7)
        for d in dates:
            self.assertRegex(d, r"^\d{4}-\d\d-\d\d$")
            self.assertGreaterEqual(d, up)
        ds = json.loads(re.search(r'<script type="application/ld\+json">(.+?)</script>', self.html("explorer.html"), re.S).group(1))
        self.assertEqual(ds["dateModified"], up)

    def test_runs_on_deploy(self):
        self.assertIn("node pipeline/prerender.js --in-place", (ROOT / "render.yaml").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
