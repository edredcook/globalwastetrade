"""Reporting coverage measured four ways: economies, quantity traded, value and population
(build_trends.completeness "size", fetch_population.py, site/timeseries.js), for the streams ticked in the
Explorer's bar (covJoin in site/timeseries.js adds the streams' files up)."""
import csv
import json
import shutil
import subprocess
import sys
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_trends  # noqa: E402

DATA = ROOT / "site" / "data"
JS = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")


def join(base, *files):
    """covJoin's result for some streams' files."""
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node not installed")
    fn = JS[JS.index("function covJoin("):JS.index("// end covJoin")]
    src = f'{fn}\nconst [b,f]=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(JSON.stringify(covJoin(b,f)))'
    return json.loads(subprocess.run([node, "-e", src], input=json.dumps([base, files]), capture_output=True,
                                     text=True, encoding="utf-8", check=True).stdout)


def site(name):
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


class Sizes(unittest.TestCase):
    def test_own_reports_first_imputed_only_where_none(self):
        """A reported both, B its imports only, C neither, D neither with nothing to impute."""
        U = {"1": ["AAA", "A", "1"], "2": ["BBB", "B", "2"], "3": ["CCC", "C", "3"], "4": ["DDD", "D", "4"]}
        d = {"reporting": {"universe": U, "X": ["1"], "M": ["1", "2"]}, "countries": {}, "meta": {},
             "routes": [[0, 1, 2, 100, 10, 0], [1, 1, 2, 90, 9, 0], [1, 3, 1, 40, 4, 0], [1, 1, 1, 999, 999, 0]]}
        imp = [[0, 3, 1, 50, 5, 1], [0, 2, 1, 20, 2, 3]]
        people = {k: {2020: n} for k, n in (("AAA", 10), ("BBB", 20), ("CCC", 30), ("DDD", 40))}
        econ = {}
        c, rows = build_trends.completeness([2020], [d], [imp], people, econ)
        self.assertEqual(c["size"]["t"], {"both": [140], "one": [110], "none": [50]})
        self.assertEqual(c["size"]["usd"], {"both": [14], "one": [11], "none": [5]})
        self.assertEqual(c["size"]["pop"], {"both": [10], "one": [20], "none": [70]})
        self.assertEqual(c["size_imputed"], {"t": [70], "usd": [7]})
        self.assertEqual(c["unsized"], [1])
        # code, status, t, usd, partners' records of its exports and of its imports; D has no row
        self.assertEqual(c["rows"], [[1, 3, 140, 14, 0, 0, 2, 2, 110, 11, 0, 0, 3, 0, 50, 5, 40, 0]])
        self.assertEqual(econ["4"], {"n": ["DDD", "D", ""], "g": ["N"], "p": [40]})
        self.assertEqual(len(rows[0]), len(build_trends.CSV_HEAD))

    def test_site_files_add_up(self):
        keys = json.loads((DATA / "completeness_hs.json").read_text(encoding="utf-8"))["keys"]
        for name in ["completeness"] + [f"completeness_hs_{k}" for k in keys]:
            c = json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))
            for i, y in enumerate(c["years"]):
                if c["universe"][i] is None:
                    self.assertIsNone(c["size"]["t"]["both"][i])
                    continue
                r = c["rows"][i]
                self.assertEqual(len(r) % 6, 0)
                for st, k in enumerate(("none", "x_only", "m_only", "both")):
                    n = r[1::6].count(st)
                    self.assertTrue(n <= c[k][i] if st == 0 else n == c[k][i], (name, y, k))
                for j, m in ((2, "t"), (3, "usd")):
                    for k, codes in (("both", (3,)), ("one", (1, 2)), ("none", (0,))):
                        self.assertAlmostEqual(sum(a for a, st in zip(r[j::6], r[1::6]) if st in codes), c["size"][m][k][i],
                                               delta=len(r) / 12 + 1, msg=(name, y, m))

    def test_an_economy_counts_once_over_several_streams(self):
        """A reported exports of one stream and imports of the other: both. B reported imports of one: one direction,
        all its trade with it. C reported neither. D appears only where it reported."""
        base = {"years": [2020, 2021], "universe": [[1, 2, 3], [1, 2, 3]],
                "economies": {str(i): [n * 3, n, "", "HH", [p, p]] for i, (n, p) in enumerate((("A", 10), ("B", 20), ("C", 30), ("D", 40)), 1)}}
        one = lambda rows: {"rows": [rows, []], "universe": [3, None], "partner_only_t": {"0": [5, None], "1": [1, None]},
                            "total_t": {"0": [100, None], "1": [100, None]}, "built_t": {"0": {"annual": [100, 0]}, "1": {"annual": [90, 0]}},
                            "size_imputed": {"t": [7, None], "usd": [1, None]}, "source_names": {},
                            "sources": [{"modelled": False, "months": [], "modelled_share": 0, "flows_known": True, "national": {}}] * 2}
        c = join(base, one([1, 1, 100, 10, 0, 6, 2, 2, 50, 5, 8, 0, 3, 0, 4, 1, 4, 2]), one([1, 2, 30, 3, 9, 0, 2, 0, 20, 2, 20, 0, 4, 3, 1, 1, 0, 0]))
        self.assertEqual([c[k][0] for k in ("universe", "both", "x_only", "m_only", "none")], [4, 2, 0, 1, 1])
        self.assertEqual([c["size"]["t"][k][0] for k in ("both", "one", "none")], [131, 70, 4])
        self.assertEqual([c["size"]["pop"][k][0] for k in ("both", "one", "none")], [50, 20, 30])
        self.assertEqual(c["size_imputed"]["t"][0], 14)
        self.assertEqual(c["total_t"]["0"], [200, None])
        # partners' records with economies that filed no return, apart from those with a partner not named
        self.assertEqual(c["named_only_t"], {"0": [41, None], "1": [8, None]})
        self.assertEqual(c["nonrep"]["0"][0], [["2", 28, "H"], ["3", 4, "H"]])
        self.assertEqual([p[:2] for p in c["partial"][0]], [["2", 2], ["3", 0]])
        self.assertIsNone(c["both"][1])

    def test_partner_not_named_is_kept_apart(self):
        """RDF 2026: 17.2% of exporters' tonnes had no import report, but 15.3 points of it went to 'Areas, nes', which
        may or may not have filed (ChatGPT's audit, G67, 30 Dec 2026)."""
        c = join(site("completeness_hs"), site("completeness_hs_rdf"))
        i, share = c["years"].index(2025), lambda k: c[k]["1"][i] / c["total_t"]["0"][i]
        self.assertGreater(share("partner_only_t"), .1)
        self.assertLess(share("named_only_t"), .01)
        for v in ("0", "1"):
            for a, b in zip(c["named_only_t"][v], c["partner_only_t"][v]):
                self.assertLessEqual(a or 0, (b or 0) + 100)   # rounding of each economy

    def test_one_stream_and_all_of_them(self):
        base = site("completeness_hs")
        c = site("completeness")
        got = join(base, c)
        for k in ("universe", "both", "x_only", "m_only", "none", "unsized", "total_t", "partner_only_t", "built_t"):
            self.assertEqual(got[k], c[k], k)
        self.assertEqual(got["size"]["pop"], c["size"]["pop"])
        names = ["completeness"] + [f"completeness_hs_{k}" for k in base["keys"] if k not in ("pe", "ps", "pvc", "pother")]
        files = [site(n) for n in names]
        a = join(base, *files)
        for i in range(len(base["years"])):
            self.assertEqual(a["both"][i] + a["x_only"][i] + a["m_only"][i] + a["none"][i], a["universe"][i])
            for k in ("both", "none"):   # more streams never make an economy look less reported
                (self.assertGreaterEqual if k == "both" else self.assertLessEqual)(a[k][i], c[k][i] + (k == "none"))
            self.assertAlmostEqual(sum(a["size"]["t"][k][i] for k in ("both", "one", "none")),
                                   sum(f["size"]["t"][k][i] or 0 for f in files for k in ("both", "one", "none")), delta=5000)

    def test_polymers_follow_plastic_scrap(self):
        """A polymer is never reported by an economy that did not report HS 3915, and the four add up to it."""
        whole, parts = site("completeness"), [site(f"completeness_hs_{k}") for k in ("pe", "ps", "pvc", "pother")]
        st = lambda c, i: dict(zip(c["rows"][i][::6], c["rows"][i][1::6]))
        for i in range(len(whole["years"])):
            w = st(whole, i)
            for p in parts:
                self.assertFalse([c for c, s in st(p, i).items() if s & ~w.get(c, 0)])
            self.assertAlmostEqual(sum(p["total_t"]["0"][i] for p in parts), whole["total_t"]["0"][i], delta=5)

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
        got, got_all = {}, join(site("completeness_hs"), c)
        for y, g in zip(c["years"], gaps):
            for v in g.values():
                got.setdefault(v[0], []).append(y)
        self.assertEqual(got["VEN"], [2020, 2021, 2022, 2023, 2024])
        self.assertEqual(got["ETH"], [2024])
        self.assertFalse({"SMR", "SSD", "PRI", "AIA"} & set(got))   # in another country's returns, or not yet classified
        for i, y in enumerate(c["years"]):
            part = {p[0]: p for p in got_all["partial"][i]}
            rep = site(f"plastic_{y}")["reporting"]
            for code in gaps[i]:
                if code not in rep["X"] and code not in rep["M"]:
                    self.assertEqual(part[code][1], 0, (y, code))
                    self.assertGreater(part[code][4], 0)
            self.assertEqual(c["universe"][i], len(set(rep["universe"]) | set(gaps[i])))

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
        # the chart follows the streams ticked in the Explorer's bar: no menu of its own (Ed, 2026-12-30)
        self.assertNotIn("wgrp", html + JS)
        self.assertNotIn("wkey", JS)
        for t in rec["terms"]:
            self.assertNotIn("plastic scrap", t["what"])
        self.assertIn("wpp", [s["key"] for s in rec["sources"]])
        self.assertIn('set("cov",S.wby,"n")', (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
