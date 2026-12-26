"""The country pages (pipeline/build_country_pages.py) match the data and the site's rules."""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_country_pages as b

SITE = ROOT / "site"


class CountryPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.made = b.pages()

    def test_up_to_date(self):
        self.assertEqual({p.name for p in b.OUT.glob("*.html")}, set(self.made))
        for f, h in self.made.items():
            self.assertTrue((b.OUT / f).read_text(encoding="utf-8") == h, f"{f}: run python pipeline/build_country_pages.py")

    def test_heads(self):
        seen = set()
        for f, h in self.made.items():
            with self.subTest(page=f):
                title = re.search(r"<title>(.*?)</title>", h).group(1)
                desc = re.search(r'<meta name="description" content="([^"]*)"', h).group(1)
                self.assertLessEqual(len(title), 70)
                self.assertTrue(50 <= len(desc) <= 230, len(desc))
                self.assertFalse({title, desc} & seen)
                seen |= {title, desc}
                self.assertIn(f'<link rel="canonical" href="{b.URL}country/{"" if f == "index.html" else f}">', h)
                self.assertEqual(len(re.findall(r"<h1[ >]", h)), 1)
                img = re.search(r'<meta property="og:image" content="([^"]+)"', h).group(1)
                self.assertTrue((SITE / img[len(b.URL):]).exists(), img)
                self.assertEqual(h.count('<footer class="gf"'), 1)

    def test_links_reach_pages(self):
        for f, h in self.made.items():
            for link in set(re.findall(r'href="((?!https?:|mailto:|#)[^"#?]+)', h)):
                p = SITE / link.lstrip("/")
                self.assertTrue((p / "index.html" if link.endswith("/") else p).exists(), f"{f}: {link}")

    def test_reports_stay_apart(self):
        """Resolved totals are the API's, and lie apart from both reporter types, never their sum."""
        for i, E in b.ALL.items():
            for d in "xm":
                for y, (x, m, r) in E["years"][d].items():
                    self.assertLess(r, x + m if x and m else max(x, m) + 1, (i, d, y))
                    self.assertGreaterEqual(r + 1, min(x, m), (i, d, y))
                for k in range(3):
                    self.assertAlmostEqual(sum(v[k] for v in E["groups"][d].values()), sum(v[k] for v in E["partners"][d].values()), delta=1)

    def test_explorer_links_ignore_the_readers_saved_ticks(self):
        # without xs= the Data Explorer opens with whatever polymers the reader last unticked
        for p in b.OUT.glob("*.html"):
            for q in re.findall(r'href="explorer\.html\?([^"#]*)', p.read_text(encoding="utf-8")):
                self.assertIn("&amp;xs=none", q, p.name)


if __name__ == "__main__":
    unittest.main()
