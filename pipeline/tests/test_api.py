"""The public data API (pipeline/build_api.py) and llms.txt."""
import csv
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import build_api  # noqa: E402
import sitefiles  # noqa: E402

META = ROOT / "site" / "api" / "v1"
LLMS = ROOT / "site" / "llms.txt"


def rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def num(s):
    return float(s) if s != "" else None


class ApiBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        build_api.main(out=cls.tmp, groups=["plastic", "metals"], years=[2023])
        cls.routes = rows(cls.tmp / "routes" / "plastic" / "2023.csv")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)
        build_api.OUT = META

    def test_columns(self):
        self.assertEqual(list(self.routes[0]), build_api.ROUTE_COLS)
        self.assertEqual(list(rows(self.tmp / "country-totals" / "plastic.csv")[0]), build_api.CT_COLS)
        self.assertEqual(list(rows(self.tmp / "totals.csv")[0]), build_api.TOTAL_COLS)

    def test_resolved_lies_between_the_two_reports(self):
        for r in self.routes:
            x, m, res = num(r["exporter_report_t"]), num(r["importer_report_t"]), num(r["resolved_t"])
            if x and m:
                self.assertLessEqual(min(x, m) - 0.01, res)
                self.assertLessEqual(res, max(x, m) + 0.01)
                if min(x, m) >= 1:
                    self.assertLess(res, x + m - 0.5, "resolved must never add the two reports")
            elif x is not None or m is not None:
                self.assertAlmostEqual(res, max(v for v in (x, m) if v is not None), places=2)

    def test_route_reports_match_the_site_data(self):
        data = sitefiles.read(ROOT / "site" / "data" / "plastic_2023.json")
        for v, col in ((0, "exporter_report_t"), (1, "importer_report_t")):
            site = sum(r[3] for r in data["routes"] if r[0] == v)
            api = sum(num(r[col]) or 0 for r in self.routes if r["stream"] == "scrap")
            self.assertAlmostEqual(site, api, delta=1)

    def test_every_stream_is_listed(self):
        listed = {r["stream"] for r in rows(META / "streams.csv")}
        for g in ["plastic", "metals"]:
            data = sitefiles.read(ROOT / "site" / "data" / ("plastic_2023.json" if g == "plastic" else g + "_2023.json"))
            self.assertLessEqual(set(build_api.own_streams(g, data)), listed)

    def test_hong_kong_with_china_in_country_totals(self):
        ct = rows(self.tmp / "country-totals" / "plastic.csv")
        self.assertNotIn("HKG", {r["iso3"] for r in ct})
        self.assertIn("HKG", {r["exporter_iso3"] for r in self.routes} | {r["importer_iso3"] for r in self.routes})

    def test_imputed_kept_apart(self):
        imp = rows(self.tmp / "imputed" / "plastic" / "2023.csv")
        self.assertTrue(imp)
        self.assertLessEqual({r["filled_view"] for r in imp}, {"exporter_report", "importer_report"})

    def test_compact_files_for_the_connector(self):
        ix = json.loads((self.tmp / "compact" / "index.json").read_text(encoding="utf-8"))
        self.assertEqual(ix["countries"]["IND"][2][ix["years"].index(2023)], "M")   # India, lower-middle income
        self.assertEqual(ix["countries"]["USA"][2][ix["years"].index(2023)], "H")
        r = json.loads((self.tmp / "compact" / "routes" / "plastic" / "2023.json").read_text(encoding="utf-8"))
        site = sum(num(x["resolved_t"]) for x in self.routes)
        self.assertAlmostEqual(sum(row[3] for row in r["rows"]), site, delta=len(r["rows"]) * 0.05 + 1)

    def test_dictionary_labels(self):
        d = rows(self.tmp / "dictionary.csv")
        self.assertEqual(list(d[0]), ["column", "label", "files", "meaning", "unit"])
        for r in d:
            self.assertTrue(r["label"])
            self.assertEqual(len(re.split(r" / |, ", r["column"])), len(r["label"].split(" / ")), r["column"])
        lab = {r["column"]: r["label"] for r in d}
        self.assertEqual(lab["resolved_t"], "Resolved (tonnes)")
        self.assertEqual(lab["share_pct"], "Share (%)")

    def test_index_lists_files(self):
        idx = json.loads((self.tmp / "index.json").read_text(encoding="utf-8"))
        self.assertIn("routes/plastic/2023.csv", idx["sizes"])
        self.assertEqual(idx["licence"].split(",")[0], "CC BY 4.0")


class ApiMeta(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_streams_and_shares_match_the_site(self):
        st, sh = build_api.meta_rows()
        msg = "site/controls.js changed: run python pipeline/build_api.py --meta"
        self.assertEqual([list(r.values()) for r in rows(META / "streams.csv")], [[str(c) for c in r] for r in st], msg)
        self.assertEqual([list(r.values()) for r in rows(META / "shares.csv")], [[str(c) for c in r] for r in sh], msg)

    def test_every_share_names_a_source_or_assumption(self):
        for r in rows(META / "shares.csv"):
            self.assertRegex(r["source"], r"^(Source|Assumption)")


class LlmsTxt(unittest.TestCase):
    def setUp(self):
        self.text = LLMS.read_text(encoding="utf-8")

    def test_names_every_group_and_file(self):
        for g in build_api.GROUPS:
            self.assertIn(g, self.text)
        for f in ["index.json", "dictionary.csv", "totals.csv", "country-totals/", "routes/", "imputed/",
                  "streams.csv", "shares.csv", "countries.csv"]:
            self.assertIn("/api/v1/" + f, self.text)

    def test_house_style(self):
        for word in ["figure", "documented", "lower income", '"']:
            self.assertNotIn(word, self.text.lower() if word != '"' else self.text)
        self.assertIn("CC BY 4.0", self.text)
        self.assertIn("Cook, E. (2026)", self.text)


if __name__ == "__main__":
    unittest.main()
