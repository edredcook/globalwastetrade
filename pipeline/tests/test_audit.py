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
        view = HTML[HTML.index("function viewURL("):][:700]
        self.assertIn('if(xs||full)p.set("xs",xs||"none")', view)
        self.assertRegex((SITE / "index.html").read_text(encoding="utf-8"), r"EX=/\^\([^)]*\|xs\)=/")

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

    def test_part_filed_by_value_where_no_weight_was_filed(self):
        row = {"reporterCode": 1, "flowCode": "M", "partnerCode": 2, "partner2Code": 0, "customsCode": "C00", "motCode": "0",
               "mosCode": "0", "netWgt": 0, "isNetWgtEstimated": False, "primaryValue": 400, "qty": None, "qtyUnitAbbr": "kg",
               "period": "2026", "cmdCode": "890800"}
        self.assertEqual(bsd.reported_fractions([row], {"1M": 4.0}, {"vship": ["890800"]}), {"vship": {"1M": 0.25}})

    def test_rest_of_the_year_counts_as_imputed(self):
        js = (SITE / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn("o.imp=o.scaled+o.partner+o.line+o.trend", js)


if __name__ == "__main__":
    unittest.main()
