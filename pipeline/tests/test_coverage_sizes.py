"""Reporting coverage measured four ways: economies, quantity traded, value and population
(build_trends.completeness "size", fetch_population.py, site/timeseries.js)."""
import csv
import json
import sys
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_trends  # noqa: E402

DATA = ROOT / "site" / "data"


class Sizes(unittest.TestCase):
    def test_own_reports_first_imputed_only_where_none(self):
        """A reported both, B its imports only, C neither, D neither with nothing to impute."""
        U = {"1": ["AAA", "A", "1"], "2": ["BBB", "B", "2"], "3": ["CCC", "C", "3"], "4": ["DDD", "D", "4"]}
        d = {"reporting": {"universe": U, "X": ["1"], "M": ["1", "2"]}, "countries": {}, "meta": {},
             "routes": [[0, 1, 2, 100, 10, 0], [1, 1, 2, 90, 9, 0], [1, 3, 1, 40, 4, 0], [1, 1, 1, 999, 999, 0]]}
        imp = [[0, 3, 1, 50, 5, 1], [0, 2, 1, 20, 2, 3]]
        people = {k: {2020: n} for k, n in (("AAA", 10), ("BBB", 20), ("CCC", 30), ("DDD", 40))}
        c, rows = build_trends.completeness([2020], [d], [imp], people)
        self.assertEqual(c["size"]["t"], {"both": [140], "one": [110], "none": [50]})
        self.assertEqual(c["size"]["usd"], {"both": [14], "one": [11], "none": [5]})
        self.assertEqual(c["size"]["pop"], {"both": [10], "one": [20], "none": [70]})
        self.assertEqual(c["size_imputed"], {"t": [70], "usd": [7]})
        self.assertEqual(c["unsized"], [1])
        self.assertEqual(c["partial"], [[["2", 2, 110, 11, 20], ["3", 0, 50, 5, 30], ["4", 0, 0, 0, 40]]])
        self.assertEqual(len(rows[0]), len(build_trends.CSV_HEAD))

    def test_site_files_add_up(self):
        keys = json.loads((DATA / "completeness_hs.json").read_text(encoding="utf-8"))["keys"]
        for name in ["completeness"] + [f"completeness_hs_{k}" for k in keys]:
            c = json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))
            for i, y in enumerate(c["years"]):
                if c["universe"][i] is None:
                    self.assertIsNone(c["size"]["t"]["both"][i])
                    continue
                part = c["partial"][i]
                self.assertEqual(len(part), c["universe"][i] - c["both"][i], (name, y))
                self.assertEqual(sum(1 for p in part if p[1] == 0), c["none"][i], (name, y))
                for j, m in enumerate(("t", "usd", "pop"), 2):
                    for st, codes in (("none", (0,)), ("one", (1, 2))):
                        self.assertAlmostEqual(sum(p[j] for p in part if p[1] in codes), c["size"][m][st][i],
                                               delta=len(part) / 2 + 1, msg=(name, y, m))
                for p in part:
                    self.assertEqual(len(c["groups"][p[0]]), len(c["years"]))

    def test_download_matches_the_chart(self):
        c = json.loads((DATA / "completeness.json").read_text(encoding="utf-8"))
        tot = defaultdict(float)
        with open(DATA / "completeness.csv", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                tot[int(r["year"])] += sum(float(r[k]) for k in (
                    "own_reported_exports_t", "own_reported_imports_t", "imputed_exports_t", "imputed_imports_t"))
        for i, y in enumerate(c["years"]):
            self.assertAlmostEqual(tot[y], sum(c["size"]["t"][k][i] for k in ("both", "one", "none")), delta=500)

    def test_unclassified_economies_are_counted(self):
        """Economies the World Bank left unclassified for a few years count as 'Reported neither'."""
        c = json.loads((DATA / "completeness.json").read_text(encoding="utf-8"))
        gaps = build_trends.unclassified(c["years"])
        got = {}
        for y, g in zip(c["years"], gaps):
            for v in g.values():
                got.setdefault(v[0], []).append(y)
        self.assertEqual(got["VEN"], [2020, 2021, 2022, 2023, 2024])
        self.assertEqual(got["ETH"], [2024])
        self.assertFalse({"SMR", "SSD", "PRI", "AIA"} & set(got))   # in another country's returns, or not yet classified
        for i, y in enumerate(c["years"]):
            part = {p[0]: p for p in c["partial"][i]}
            site = json.loads((DATA / f"plastic_{y}.json").read_text(encoding="utf-8"))["reporting"]
            for code in gaps[i]:
                if code not in site["X"] and code not in site["M"]:
                    self.assertEqual(part[code][1], 0, (y, code))
                    self.assertGreater(part[code][4], 0)
            self.assertEqual(c["universe"][i], len(set(site["universe"]) | set(gaps[i])))

    def test_population_source(self):
        p = json.loads((ROOT / "pipeline" / "reference" / "population.json").read_text(encoding="utf-8"))
        self.assertIn("World Population Prospects", p["source"])
        self.assertEqual(p["licence"], "CC BY 3.0 IGO")
        at = lambda c, y: p["population"][c][p["years"].index(y)]
        self.assertTrue(1.40e9 < at("CHN", 2023) < 1.44e9 and 1.42e9 < at("IND", 2023) < 1.46e9)
        self.assertTrue(22e6 < at("TWN", 2023) < 24.5e6 and 95e3 < at("TON", 2023) < 115e3)
        self.assertTrue(7.8e9 < sum(a[p["years"].index(2023)] for a in p["population"].values()) < 8.3e9)
        self.assertLessEqual(json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))["latest"], p["years"][-1])


class Page(unittest.TestCase):
    def test_switch_and_words(self):
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        rec = json.loads((ROOT / "site" / "content" / "records.json").read_text(encoding="utf-8"))
        seg = html[html.index('data-k="wby"'):]
        seg = seg[:seg.index("</div>")]
        for o in rec["sizes"]:
            self.assertIn(f'data-v="{o["key"]}"', seg)
            self.assertTrue(o["what"])
        self.assertEqual([o["key"] for o in rec["sizes"]], ["n", "t", "usd", "pop"])
        self.assertIn("wpp", [s["key"] for s in rec["sources"]])
        self.assertIn('set("cov",S.wby,"n")', (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
