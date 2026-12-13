"""Packaging count (Ed chose option A, 12 Dec 2026): paper packaging is every HS 4707.10 route;
plastic packaging is HS 3915 times the exporter's packaging percentage by destination group."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import build_packaging as bp  # noqa: E402

SITE = pathlib.Path(__file__).resolve().parents[2] / "site"
DEU, FRA, CHN, GBR = 276, 250, 156, 826


class SplitTest(unittest.TestCase):
    def test_separate_percentages(self):
        s = bp.split(50, 10, 100, 100)
        self.assertEqual((s["eu"], s["other"], s["pooled"]), (0.5, 0.1, False))

    def test_over_100_falls_back_to_pooled(self):
        # France 2023: 77% to the EU, 119% outside: both routes get the pooled percentage
        s = bp.split(77, 119, 100, 100)
        self.assertTrue(s["pooled"])
        self.assertAlmostEqual(s["eu"], 0.98)
        self.assertEqual(s["eu"], s["other"])

    def test_pooled_capped_at_100(self):
        s = bp.split(300, 200, 100, 100)
        self.assertEqual((s["eu"], s["other"]), (1.0, 1.0))

    def test_no_exports(self):
        self.assertIsNone(bp.split(10, 10, 0, 0))

    def test_packaging_with_no_exports_to_group(self):
        # packaging sent outside the EU but no HS 3915 exports there: pooled
        self.assertTrue(bp.split(10, 5, 100, 0)["pooled"])
        # nothing either way: zero, not pooled
        s = bp.split(10, 0, 100, 0)
        self.assertEqual((s["other"], s["pooled"]), (0.0, False))


class PercentagesTest(unittest.TestCase):
    iso_of = {DEU: "DEU", FRA: "FRA", CHN: "CHN", GBR: "GBR"}
    routes = {
        2022: [[0, DEU, FRA, 100, 1000, 0], [0, DEU, CHN, 100, 1000, 0], [0, GBR, CHN, 200, 2000, 0]],
        2023: [[0, DEU, FRA, 200, 2000, 0], [0, DEU, CHN, 100, 1000, 0], [1, FRA, DEU, 50, 500, 0],
               [0, GBR, CHN, 100, 1000, 0], [0, CHN, DEU, 100, 1000, 0]],
    }
    held = {"DEU": {2020: (90, 90, "eurostat"), 2022: (50, 20, "eurostat")},
            "FRA": {2023: (25, 0, "eurostat")},
            "GBR": {2022: (None, 300, "npwd")}}

    def test_latest_report_carried_forward(self):
        p = bp.percentages(2023, self.routes, self.iso_of, self.held)
        self.assertEqual(p[DEU]["year"], 2022)
        # 2022 percentages are worked out on 2022 exports
        self.assertAlmostEqual(p[DEU]["eu"], 0.5)
        self.assertAlmostEqual(p[DEU]["other"], 0.2)

    def test_nothing_before_an_exporters_first_report(self):
        self.assertEqual(bp.percentages(2019, self.routes, self.iso_of, self.held), {})

    def test_overshoot_kept(self):
        p = bp.percentages(2022, self.routes, self.iso_of, self.held)
        self.assertAlmostEqual(p[GBR]["raw_eu"], 1.5)
        self.assertEqual(p[GBR]["eu"], 1.0)

    def test_importer_reports_only_when_exporter_reported_nothing(self):
        p = bp.percentages(2023, self.routes, self.iso_of, self.held)
        self.assertEqual(p[FRA]["view"], 1)
        self.assertAlmostEqual(p[FRA]["eu"], 0.5)

    def test_uk_one_capped_percentage(self):
        p = bp.percentages(2022, self.routes, self.iso_of, self.held)
        self.assertEqual((p[GBR]["eu"], p[GBR]["other"], p[GBR]["pooled"]), (1.0, 1.0, True))

    def test_exporters_without_statistics_excluded(self):
        p = bp.percentages(2023, self.routes, self.iso_of, self.held)
        self.assertNotIn(CHN, p)
        out = bp.scale(self.routes[2023], p)
        self.assertFalse([r for r in out if r[1] == CHN])

    def test_scale_by_destination_group(self):
        p = {DEU: {"eu": 0.5, "other": 0.2}}
        out = bp.scale([[0, DEU, FRA, 100, 1000, 0], [1, DEU, CHN, 100, 1000, 1]], p)
        self.assertEqual(out, [[0, DEU, FRA, 50.0, 500, 0], [1, DEU, CHN, 20.0, 200, 1]])


class ReferenceTest(unittest.TestCase):
    def test_uk_by_material(self):
        eu = {"data": {}}
        uk = {"exported_t": {"glass": {"2023": 300}, "plastic": {"2023": 600}}}
        self.assertEqual(bp.reported_years(eu, uk, "glass"), {"GBR": {2023: (None, 300, "npwd")}})
        self.assertEqual(bp.reported_years(eu, uk, "aluminium"), {})

    def test_uk_is_an_eu_partner_to_2020(self):
        self.assertIn(826, bp.eu_members(2020))
        self.assertNotIn(826, bp.eu_members(2021))

    def test_check_rows_keep_views_apart(self):
        routes = {2023: [[0, DEU, FRA, 100, 0, 0], [1, DEU, FRA, 80, 0, 0], [0, DEU, CHN, 10, 0, 0]]}
        rows = bp.check_rows("plastic", routes, {2023: {DEU: "DEU"}}, {"DEU": {2023: (150, 5, "eurostat")}})
        self.assertEqual(rows, [{"iso": "DEU", "year": 2023, "source": "eurostat", "pk_eu": 150, "pk_other": 5,
                                 "pk": 155, "x_eu": 100, "x_other": 10, "m_eu": 80, "m_other": 0}])


class PageTest(unittest.TestCase):
    def test_packaging_page_is_a_hidden_draft_with_its_tabs(self):
        html = (SITE / "packaging.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="robots" content="noindex">', html)
        for tab in ("reported", "customs", "data"):
            self.assertIn(f'data-tab="{tab}"', html)
            self.assertIn(f'data-panel="{tab}"', html)
        js = (SITE / "packaging.js").read_text(encoding="utf-8")
        self.assertIn('packaging_reported.json', js)
        self.assertIn('packaging_check.json', js)
        for page in SITE.glob("*.html"):
            if page.name != "packaging.html":
                self.assertNotIn('href="packaging.html"', page.read_text(encoding="utf-8"), page.name)

    def test_reported_doc_keeps_published_values(self):
        eu = {"source": "E", "data": {"DEU": {"plastic": {"2022": {"generated": 10.4, "other_eu": 2.0}}, "W150199": {}}}}
        uk = {"source": "U", "exported_t": {"plastic": {"2022": 5}}, "gross_exported_t": {"glass_all": {"2022": 9}, "plastic": {"2022": 6}}}
        d = bp.reported_doc(eu, uk, {"DEU": "Germany"})
        self.assertEqual(d["eurostat"], {"DEU": {"plastic": {"2022": {"generated": 10, "other_eu": 2}}}})
        # gross shown for paper and plastic only (steel's gross is all steel scrap)
        self.assertEqual(d["uk"]["gross_exported_t"], {"plastic": {"2022": 6}})
        self.assertEqual(d["names"]["DEU"], "Germany")


class ExplorerTest(unittest.TestCase):
    def test_main_explorer_has_no_packaging_count(self):
        html = (SITE / "explorer.html").read_text(encoding="utf-8")
        controls = (SITE / "controls.js").read_text(encoding="utf-8")
        self.assertNotIn('data-count="packaging"', html)
        for k in ("pkpap", "pkpla", "pkgla", "pkalu"):
            self.assertNotIn(f"{k}:{{n:", controls)


if __name__ == "__main__":
    unittest.main()
