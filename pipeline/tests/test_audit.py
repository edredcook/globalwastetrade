"""Faults found in the audit of 25 December 2026: reports with a value but no weight, who reported a resolved quantity,
links that lost unticked streams, India's tyre suppliers and the percentages in shares.csv."""
import csv
import json
import pathlib
import re
import shutil
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
sys.path.insert(0, str(ROOT / "pipeline"))
import build_site_data as bsd  # noqa: E402

HTML = (SITE / "explorer.html").read_text(encoding="utf-8")


def pair(js, resolve="rel"):
    """Run the Explorer's own route resolving (pairOne to pairUp) in node."""
    src = HTML[HTML.index("function pairOne("):HTML.index("function pairUp(")]
    pre = ("const S={resolve:'%s'},relW=()=>.5,pcR=f=>Math.round(f*100)+'%%',"
           "d3={sum:(a,f)=>a.reduce((s,x)=>s+(+f(x)||0),0),max:(a,f)=>Math.max(...a.map(f))};") % resolve
    out = subprocess.run(["node", "-e", pre + src + "process.stdout.write(JSON.stringify(" + js + "))"],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


@unittest.skipUnless(shutil.which("node"), "needs Node")
class ResolveInExplorer(unittest.TestCase):
    X, I = "{ex:'1',rc:'2',t:%s,usd:%s,est:0}", "{ex:'1',rc:'2',t:%s,usd:%s,est:0}"

    def test_a_missing_weight_is_not_zero_tonnes(self):
        for how in ("rel", "mean", "imp", "exp", "max", "high"):
            o = pair("pairOne(%s,%s)" % (self.X % (100, 50), self.I % (0, 80)), how)
            self.assertEqual((o["t"], o["usd"]), (100, 80), how)
            self.assertEqual(o["basis"], "both reported, weight from the exporter only")

    def test_two_weights_are_still_averaged(self):
        o = pair("pairOne(%s,%s)" % (self.X % (100, 50), self.I % (50, 80)))
        self.assertEqual((o["t"], o["usd"], o["basis"]), (75, 65, "both reported"))

    def test_china_and_hong_kong_reported_by_different_sides(self):
        x = "{t:10,usd:1,pa:[{ex:'784',rc:'156',t:10,usd:1,est:0}]}"
        i = "{t:4,usd:1,pa:[{ex:'784',rc:'344',t:4,usd:1,est:0}]}"
        o = pair("pairParts(%s,%s)" % (x, i))
        self.assertEqual(o["basis"], "mainland China: exporter only; Hong Kong: importer only")
        self.assertEqual((o["t"], o["by"]), (14, [0, 10, 4]))

    def test_tonnes_by_reporter_add_up_to_the_route(self):
        r = pair("(()=>{const r={};byAdd(r,{t:10,basis:'both reported'},5);byAdd(r,{t:4,by:[0,1,3]},4);return [r.by,byTxt(r)]})()")
        self.assertEqual(r[0], [5, 1, 3])
        self.assertEqual(r[1], "both reported 56%, exporter only 11%, importer only 33%")


class Explorer(unittest.TestCase):
    def test_full_links_carry_the_ticks(self):
        view = HTML[HTML.index("function viewURL("):][:1000]
        self.assertIn('if(xs||full||XSQ!=null)p.set("xs",xs||"none")', view)   # an address that opened with xs keeps it
        self.assertRegex((SITE / "index.html").read_text(encoding="utf-8"), r"EX=/\^\([^)]*\|xs\)=/")

    def test_links_keep_the_charts_own_choices(self):
        # The bar's Reporter type and Measure reset the chart's own when a link opens, so a chart that differs is written
        view = HTML[HTML.index("function viewURL("):][:1000]
        self.assertIn('own=k=>k==="bv"&&V.bv!==V.v||k==="bm"&&V.bm!==V.m', view)
        self.assertIn("if(V[k]!==VDEF[k]||own(k))p.set(k,V[k])", view)

    def test_get_the_data_keeps_value_without_weight(self):
        self.assertIn("if(t>0||u>0)put(r,item(k,false)", HTML[HTML.index("function dlSet("):][:1800])

    def test_country_lists_stay_out_of_the_tab_order(self):
        for i in ("fndo", "grpo"):
            self.assertIn('role="option" tabindex="-1" id="%s${j}"' % i, HTML)
        self.assertIn('role="img" aria-labelledby="maptitle"', HTML)


class Files(unittest.TestCase):
    def test_tyre_suppliers_are_indias_and_add_up(self):
        js = (SITE / "stories.js").read_text(encoding="utf-8")
        box = js[js.index('"ty-box":()=>'):][:500]
        self.assertIn('filter(r=>r[1]==="699")', box)
        self.assertIn("restOf(R,D.tyresIndia[S.pv].india[i])", box)

    def test_shares_are_the_percentages_counted(self):
        with open(SITE / "api" / "v1" / "shares.csv", encoding="utf-8") as f:
            s = {(r["group"], r["stream"]): r for r in csv.DictReader(f) if r["stream"] != "scrap"}
        self.assertEqual(float(s["plastic", "clothing"]["share_pct"]), 64.435)
        self.assertEqual(float(s["plastic", "rags"]["share_pct"]), 63.7)
        self.assertIn("4.96% plastic footwear", s["plastic", "clothing"]["source"])

    def test_stories_count_the_same_plastic_as_the_explorer(self):
        import build_stories as bs
        with open(ROOT / "site" / "api" / "v1" / "shares.csv", encoding="utf-8") as f:
            pct = {r["stream"]: float(r["share_pct"]) for r in csv.DictReader(f) if r["group"] == "plastic" and r["stream"] != "scrap"}
        for k, f in bs.F.items():
            if k in pct:
                self.assertAlmostEqual(f * 100, pct[k], places=3, msg=k)

    def test_part_filed_by_value_where_no_weight_was_filed(self):
        row = {"reporterCode": 1, "flowCode": "M", "partnerCode": 2, "partner2Code": 0, "customsCode": "C00", "motCode": "0",
               "mosCode": "0", "netWgt": 0, "isNetWgtEstimated": False, "primaryValue": 400, "qty": None, "qtyUnitAbbr": "kg",
               "period": "2026", "cmdCode": "890800"}
        self.assertEqual(bsd.reported_fractions([row], {"1M": 4.0}, {"vship": ["890800"]}), {"vship": {"1M": 0.25}})

    def test_partner_weight_is_placed_by_the_partners_price(self):
        # Canada to or from France, HS 7112.99, 2024: one side's 2 kg at US$8 was given the other's 696 t
        sel = {(251, "X", 124): {"t": 695.795, "usd": 3559635, "est": 0},
               (124, "M", 251): {"t": 695.795, "usd": 8, "est": 2, "cleaned": "weight from partner's report"},
               (124, "M", 276): {"t": 10, "usd": 5e6, "est": 0}}
        win = bsd.code_window("711299@1-15")[1]
        keep = {k for k in sel if bsd.in_window(bsd.window_record(sel, k), win)}
        self.assertEqual(keep, {(251, "X", 124), (124, "M", 251)})

    def test_rest_of_the_year_counts_as_imputed(self):
        js = (SITE / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn("o.imp=o.scaled+o.partner+o.line+o.trend", js)


class Totals(unittest.TestCase):
    def test_the_paper_total_is_not_scored_beside_its_grades(self):
        import build_reliability as rel
        streams = rel.stream_rows(rel.group_files())
        self.assertNotIn("paper", streams)
        self.assertTrue({"pkraft", "pbleach", "pmech", "pmixed"} <= set(streams))

    def test_home_totals_leave_out_trade_within_china(self):
        sys.path.insert(0, str(ROOT / "pipeline"))
        import build_stories as st
        self.assertTrue(st.within_china("344", "156") and st.within_china("156", "344"))
        self.assertFalse(st.within_china("344", "702"))
        L = json.loads((SITE / "data" / "stories_landing.json").read_text(encoding="utf-8"))["landing"]
        self.assertEqual(L["resolved_by"]["rel"] // 100, L["total"]["2"][0] // 100)
        self.assertAlmostEqual(sum(L["plastic_by"].values()), L["plastic"]["2"][1], delta=3)


if __name__ == "__main__":
    unittest.main()
