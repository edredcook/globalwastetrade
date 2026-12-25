"""Every public page carries what search engines and link previews need."""
import json
import re
import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"
BASE = "https://globalwastetrade.org/"
PAGES = {"index.html": "", "overview.html": "overview.html", "plastics.html": "plastics.html", "tyres.html": "tyres.html", "ewaste.html": "ewaste.html", "textiles.html": "textiles.html", "slag.html": "slag.html", "packaging.html": "packaging.html", "explorer.html": "explorer.html",
         "validation.html": "validation.html", "methods.html": "methods.html", "about.html": "about.html", "ai.html": "ai.html",
         "terms.html": "terms.html"}
# Old pages that only forward readers to where their content now lives, and are kept out of search engines.
FORWARDS = {"trends.html": "explorer.html"}
# Pages being drafted: built and complete, but out of the menu, the sitemap and search engines until Ed puts them live.
DRAFTS = {"textiles.html", "slag.html", "ewaste.html", "packaging.html"}

# The country pages (pipeline/build_country_pages.py, tested in test_country_pages.py) and their list.
COUNTRY = {BASE + "country/" + ("" if p.name == "index.html" else p.name) for p in (SITE / "country").glob("*.html")}


def head(page):
    html = (SITE / page).read_text(encoding="utf-8")
    return html[: html.index("</head>")] if "</head>" in html else html[: html.index("<body")]


class Heads(unittest.TestCase):
    def test_each_page_has_title_description_canonical_and_card(self):
        for page, path in PAGES.items():
            h = head(page)
            with self.subTest(page=page):
                title = re.search(r"<title>(.+?)</title>", h).group(1)
                self.assertLessEqual(len(title), 70)
                desc = re.search(r'<meta name="description" content="([^"]+)"', h).group(1)
                self.assertTrue(50 <= len(desc) <= 230, len(desc))
                self.assertIn(f'<link rel="canonical" href="{BASE}{path}">', h)
                self.assertIn(f'<meta property="og:url" content="{BASE}{path}">', h)
                self.assertIn('name="twitter:card"', h)
                # the preview picture is on the site, with a versioned name (networks keep pictures for weeks)
                img = re.search(r'<meta property="og:image" content="([^"]+)"', h).group(1)
                self.assertRegex(img, r"^https://globalwastetrade\.org/img/preview/[a-z]+-[0-9a-f]{10}\.jpg$")
                self.assertTrue((SITE / img[len(BASE):]).exists(), img)
                self.assertIn(f'<meta name="twitter:image" content="{img}">', h)
                self.assertEqual(h.count("<title>"), 1)

    def test_each_page_has_its_own_title_description_and_one_heading(self):
        seen = {}
        for page in PAGES:
            h, html = head(page), (SITE / page).read_text(encoding="utf-8")
            title = re.search(r"<title>(.+?)</title>", h).group(1)
            desc = re.search(r'<meta name="description" content="([^"]+)"', h).group(1)
            with self.subTest(page=page):
                self.assertNotIn(title, seen)
                self.assertNotIn(desc, seen)
                self.assertEqual(len(re.findall(r"<h1[ >]", html)), 1)
            seen[title] = seen[desc] = page

    def test_structured_data_parses(self):
        found = {}
        for page in PAGES:
            for block in re.findall(r'<script type="application/ld\+json">(.+?)</script>', head(page), re.S):
                d = json.loads(block)
                found[d["@type"]] = d
        ds = found["Dataset"]
        self.assertEqual(ds["license"], "https://creativecommons.org/licenses/by/4.0/")
        self.assertEqual(ds["creator"]["name"], "Ed Cook")
        # the API files are written on deploy (pipeline/build_api.py), so check them against what it writes
        sys.path.insert(0, str(SITE.parent / "pipeline"))
        import build_api
        made = {f"api/v1/{f}" for f in ("index.json", "totals.csv", "countries.csv", "dictionary.csv", "streams.csv", "shares.csv")}
        groups = {f"api/v1/country-totals/{g}.csv" for g in build_api.GROUPS}
        files = {dl["contentUrl"][len(BASE):] for dl in ds["distribution"]}
        self.assertEqual(files - made - groups, set())
        self.assertEqual(groups - files, set(), "every material group has its CSV")
        self.assertEqual(ds["creator"]["sameAs"], "https://orcid.org/0000-0003-3902-7705")
        self.assertIn("WebSite", found)

    def test_linked_files_exist(self):
        for f in ["robots.txt", "sitemap.xml", "favicon.svg", "favicon-48.png", "apple-touch-icon.png"]:
            self.assertTrue((SITE / f).exists(), f)


class Footer(unittest.TestCase):
    def test_every_page_has_the_one_footer(self):
        for page in PAGES:
            html = (SITE / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertEqual(html.count('<footer class="gf"'), 1)
                self.assertIn('<script src="footer.js', html)
                self.assertIn('<script src="share.js', html)
                self.assertNotIn('self-funded', html.split('<footer class="gf"')[1].split('</footer>')[0])
                self.assertIn('href="terms.html"', html)
                self.assertIn('href="terms.html#privacy"', html)
                self.assertIn('share.css', html)

    def test_citations_download_in_reference_manager_formats(self):
        js = (SITE / "footer.js").read_text(encoding="utf-8")
        for bit in ['"TY  - ELEC"', '"ER  - "', "@misc{", '"%0 Web Page"', '"webpage"', 'ext:"ris"', 'ext:"bib"', 'ext:"enw"']:
            self.assertIn(bit, js)
        self.assertIn("GWTCite.mount(", (SITE / "about.html").read_text(encoding="utf-8"))

    def test_no_page_loads_anything_from_another_site(self):
        for page in PAGES:
            html = (SITE / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertIsNone(re.search(r'<(?:script|link|img|iframe)[^>]+(?:src|href)="(?:https?:)?//(?!globalwastetrade\\.org)', html.replace('rel="canonical" href=', 'rel="canonical" x=')))
                self.assertIn('vendor/fonts/fonts.css', html)


class Sitemap(unittest.TestCase):
    def test_sitemap_lists_every_page(self):
        ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
        locs = {e.text for e in ET.parse(SITE / "sitemap.xml").findall(".//s:loc", ns)}
        self.assertEqual(locs, {BASE + p for k, p in PAGES.items() if k not in DRAFTS} | COUNTRY)
        self.assertEqual(set(PAGES) | set(FORWARDS), {p.name for p in SITE.glob("*.html")})

    def test_old_pages_forward_and_stay_out_of_search(self):
        for page, target in FORWARDS.items():
            html = (SITE / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertIn('<meta name="robots" content="noindex', html)
                self.assertIn(f'location.replace("{target}', html)
                self.assertNotIn(page, (SITE / "sitemap.xml").read_text(encoding="utf-8"))
                for other in PAGES:
                    self.assertNotIn(f'href="{page}"', (SITE / other).read_text(encoding="utf-8"), other)

    def test_drafts_are_hidden(self):
        for page in DRAFTS:
            self.assertIn('<meta name="robots" content="noindex">', head(page))
            for other in SITE.glob("*.html"):
                if other.name != page:
                    self.assertNotIn(f'href="{page}"', other.read_text(encoding="utf-8"), other.name)

    def test_robots_points_to_sitemap(self):
        self.assertIn(f"Sitemap: {BASE}sitemap.xml", (SITE / "robots.txt").read_text())


if __name__ == "__main__":
    unittest.main()
