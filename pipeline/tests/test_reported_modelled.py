"""Reported and modelled parts of a year still in progress (Ed, 12 Dec 2026): how much of each
modelled route came from the months filed, kept through the build to the Explorer and the time series."""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_site_data as bsd  # noqa: E402
import build_trends as bt  # noqa: E402
import model_part_year as mp  # noqa: E402


def mrow(rep, flow, par, kg, usd, period, cmd="3915"):
    return {"reporterCode": rep, "flowCode": flow, "partnerCode": par, "partner2Code": 0, "customsCode": "C00",
            "motCode": "0", "mosCode": "0", "netWgt": kg, "isNetWgtEstimated": False, "primaryValue": usd,
            "qty": None, "qtyUnitAbbr": "kg", "period": period, "cmdCode": cmd}


class ReportedPart(unittest.TestCase):
    def test_part_filed_is_one_over_the_scale(self):
        # Three months filed and no year before: scaled by 4, so a quarter of the tonnes were filed.
        cur = [mrow(1, "X", 2, 1000, 5, "2026%02d" % m) for m in (1, 2, 3)]
        rows, filed, scale = mp.model(cur, [], None)
        self.assertEqual(scale, {"1X": 4.0})
        self.assertEqual(bsd.reported_fractions(rows, scale, {"scrap": ["3915"]}), {"scrap": {"1X": 0.25}})

    def test_annual_returns_have_no_part(self):
        annual = [mrow(3, "M", 2, 5000, 9, "2026")]
        cur = [mrow(1, "X", 2, 1000, 5, "202601")]
        rows, _, scale = mp.model(cur, [], None, annual)
        self.assertEqual(set(bsd.reported_fractions(rows, scale, {"scrap": ["3915"]})["scrap"]), {"1X"})
        self.assertEqual(bsd.reported_fractions(rows, {}, {"scrap": ["3915"]}), {})

    def test_stream_of_several_codes_weights_each_codes_scale(self):
        # 4707 scaled by 12 (last year's pattern), 4004 by 6 (two months filed): 12 t and 24 t, of which 1 t and 4 t filed.
        cur = [mrow(1, "X", 2, 1000, 5, "202601", "4707"),
               mrow(1, "X", 2, 2000, 5, "202601", "4004"), mrow(1, "X", 2, 2000, 5, "202602", "4004")]
        prev = [mrow(1, "X", 2, 1000, 5, "2025%02d" % m, "4707") for m in (1, 2)]
        rows, _, scale = mp.model_codes(cur, prev, [mrow(1, "X", 2, 24000, 120, "2025", "4707")])
        self.assertEqual(scale, {"4707:1X": 12.0, "4004:1X": 6.0})
        got = bsd.reported_fractions(rows, scale, {"both": ["4707", "4004"]})
        self.assertAlmostEqual(got["both"]["1X"], 5 / 36, places=4)

    def test_built_splits_months_filed_from_the_rest(self):
        d = {"meta": {"modelled": True, "modelled_flows": ["1X", "3M"], "reported_part": {"1X": 0.75}},
             "routes": [[0, 1, 2, 100, 0, 0], [0, 4, 2, 50, 0, 0], [1, 1, 3, 40, 0, 0]]}
        out, _, _ = bt.built([2026], [d], [[]])
        self.assertEqual((out["0"]["annual"][0], out["0"]["monthly"][0], out["0"]["scaled"][0]), (50, 75, 25))
        # 3M filed all twelve months: modelled flow, nothing scaled
        self.assertEqual((out["1"]["annual"][0], out["1"]["monthly"][0], out["1"]["scaled"][0]), (0, 40, 0))

    def test_months_that_needed_no_scaling_are_not_annual_returns(self):
        # ChatGPT's audit of 25 Dec 2026 (G2): ships 2026 showed 60,345 t as annual returns, all from monthly ones.
        cur = [mrow(1, "X", 2, 1000, 5, "2026%02d" % m, "8908") for m in range(1, 13)]
        cur += [mrow(4, "X", 2, 1000, 5, "202601", "8908")]
        annual = [mrow(3, "X", 2, 5000, 9, "2026", "8908")]
        rows, filed, scale = mp.model(cur, [], None, annual)
        streams = {"vship": ["8908"]}
        parts = bsd.reported_fractions(rows, scale, streams)
        self.assertEqual(set(parts["vship"]), {"4X"})
        self.assertEqual(bsd.unscaled_flows(filed, streams, parts), {"vship": ["1X"]})
        # several codes in the file: only the stream's own count
        self.assertEqual(bsd.unscaled_flows({"8908:1X": [], "4707:9X": []}, streams, {}), {"vship": ["1X"]})
        routes = [[0, 1, 2, 12, 0, 0], [0, 3, 2, 5, 0, 0], [0, 4, 2, 12, 0, 0]]
        meta = {"modelled": True, "modelled_share": .667, "modelled_flows": ["1X", "4X"], "reported_part": parts["vship"]}
        b = bt.built([2026], [{"meta": meta, "routes": routes}], [[]])[0]["0"]
        self.assertEqual((b["annual"][0], b["monthly"][0], b["scaled"][0]), (5, 13, 11))
        # files from before the flows were kept, in a year with monthly returns only
        meta = {"modelled": True, "modelled_share": 1.0, "reported_part": {"4X": .0833}}
        b = bt.built([2026], [{"meta": meta, "routes": routes}], [[]])[0]["0"]
        self.assertEqual(b["annual"][0], 0)

    def test_code_split_by_price_weighs_in_its_own_stream(self):
        # ChatGPT's audit of 25 Dec 2026 (G51): 80 t of HS 7112.91 filed of 100 t, and 50 t of HS 7112.99 filed of
        # 100 t, all circuit boards at US$5 per kg. Precious metals took a part of 0.65 from the boards' code.
        rows = [mrow(1, "X", 2, 100_000, 20_000_000, "2026", "711291"), mrow(1, "X", 2, 100_000, 500_000, "2026", "711299")]
        rows += [mrow(9, "X", p, 100_000, 500_000, "2026", "711299") for p in (4, 5, 6)]
        scale = {"711291:1X": 1.25, "711299:1X": 2.0}
        streams = {"pm": bsd.MATERIALS["metals"]["streams"]["pm"], "epcb": bsd.MATERIALS["ewaste"]["streams"]["epcb"]}
        used = {}
        routes, _ = bsd.mixed_streams(rows, streams=streams, used=used)
        parts = bsd.reported_fractions(rows, scale, streams, used)
        self.assertEqual(parts, {"pm": {"1X": 0.8}, "epcb": {"1X": 0.5}})
        # Shown together in Reporting coverage: 130 t filed of 200 t.
        meta = lambda k: {"modelled": True, "modelled_share": 1.0, "hidden_reported_part": {k: parts[k]},
                          "hidden_monthly_flows": {k: ["9X"]}}
        d = bt.joined("prec", {k: {"meta": meta(k), "countries": {}} for k in parts}, routes)
        self.assertEqual(d["meta"]["hidden_monthly_flows"], {"prec": ["9X"]})
        self.assertAlmostEqual(d["meta"]["hidden_reported_part"]["prec"]["1X"], 0.65)
        self.assertIsNone(bt.joined("prec", {"pm": None, "epcb": None}, {"pm": [], "epcb": []}))

    def test_annual_and_monthly_codes_in_one_stream(self):
        # ChatGPT's audit of 25 Dec 2026 (G2): 100 t filed for the year under one code, and 50 t filed of
        # 100 t under another, all counted as monthly returns.
        streams = {"fe": ["720410", "720449"]}
        rows = [mrow(1, "X", 2, 100_000, 5, "2026", "720410"), mrow(1, "X", 2, 100_000, 5, "2026", "720449"),
                mrow(3, "X", 2, 70_000, 5, "2026", "720449")]
        filed, scale = {"720449:1X": ["01"], "720449:3X": ["01"]}, {"720449:1X": 2.0, "720449:3X": 1.0}
        ann, parts = bsd.annual_parts(rows, filed, streams), bsd.reported_fractions(rows, scale, streams)
        self.assertEqual((ann, parts), ({"fe": {"1X": 0.5}}, {"fe": {"1X": 0.75}}))
        self.assertEqual(bsd.annual_parts(rows, {"3X": ["01"]}, streams), {})   # one code in the file
        meta = {"modelled": True, "modelled_share": .5, "modelled_flows": ["1X", "3X"], "reported_part": parts["fe"],
                "annual_part": ann["fe"]}
        routes = [[0, 1, 2, 200, 0, 0], [0, 3, 2, 70, 0, 0], [0, 4, 2, 30, 0, 0]]
        b = bt.built([2026], [{"meta": meta, "routes": routes}], [[]])[0]["0"]
        self.assertEqual((b["annual"][0], b["monthly"][0], b["scaled"][0]), (130, 120, 50))

    def test_streams_shown_together_keep_their_annual_part(self):
        # Precious metals filed for the year, circuit boards by month: only the boards are monthly returns.
        meta = {"modelled": True, "modelled_share": .5}
        files = {"pm": {"meta": {**meta, "hidden_reported_part": {}, "hidden_monthly_flows": {"pm": []}}, "countries": {}},
                 "epcb": {"meta": {**meta, "hidden_reported_part": {}, "hidden_monthly_flows": {"epcb": ["1X"]}}, "countries": {}}}
        d = bt.joined("prec", files, {"pm": [[0, 1, 2, 60, 0, 0]], "epcb": [[0, 1, 2, 40, 0, 0]]})
        self.assertEqual(d["meta"]["hidden_annual_part"], {"prec": {"1X": 0.6}})
        # Site files leave the reported part out in a year with nothing scaled (ships and RDF, 2025).
        for k, m in (("pm", {}), ("epcb", {"epcb": ["1X"]})):
            files[k]["meta"] = {**meta, "hidden_monthly_flows": m, "hidden_annual_part": {}}
        d = bt.joined("prec", files, {"pm": [[0, 1, 2, 60, 0, 0]], "epcb": [[0, 1, 2, 40, 0, 0]]})
        self.assertEqual(d["meta"]["hidden_annual_part"], {"prec": {"1X": 0.6}})

    def test_flows_carry_each_reporters_part(self):
        per = [([[0, 1, 2, 100, 1000, 0], [1, 1, 2, 90, 900, 0]], {"1": ["A", "A", "HIC"], "2": ["B", "B", "LIC"]})]
        f = bt.flows([2026], per, {}, None, [2026], [{"1X": 0.8, "2M": 0.5}])
        idx = {c: i for i, c in enumerate(f["codes"])}
        self.assertEqual(f["reported_part"], {"0": [[idx["1"], 0.8]], "1": [[idx["2"], 0.5]]})


class Pages(unittest.TestCase):
    def test_explorer_has_the_setting_in_the_address(self):
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('<select id="basis"', html)
        for v in ("all", "split", "rep", "mod", "imp"):
            self.assertIn(f'<option value="{v}"', html[html.index('<select id="basis"'):][:600])
        self.assertIn('["bas","#basis"]', html)
        self.assertIn('["b","Reported and imputed"]', html)   # Sankey level
        self.assertIn('data-v="bs"', html)                     # Totals: Split by

    def test_one_imputed_part_and_two_switches(self):
        # Ed 14 Dec 2026: the rest of a year in progress and filled gaps are one part, Imputed, shown by a switch;
        # Count is a switch too. The old buttons and the address settings stay underneath.
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('id="bassw"', html)
        self.assertIn('>Show imputed data<', html)
        self.assertIn('id="cntsw"', html)
        self.assertIn('>Allocate embedded material<', html)
        self.assertIn('id="mcount"', html)
        self.assertIn('pcR(mt/t)} imputed)', html)
        self.assertNotIn('KI.stripe("Modelled")', html)
        js = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn('[["rep",val*(1-mfr)],["imp",val*mfr]]', js)

    def test_nothing_scaled_is_not_all_imputed(self):
        # ChatGPT's audit of 27 Dec 2026 (G59): ships and RDF 2025, all filed, were labelled 'all of the data shown'
        # imputed, because a file with nothing scaled has no reported part. Its annual part says that the split is known.
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn("data.meta.hidden_annual_part!==undefined||Object.keys(HPART)", html)
        self.assertIn("MOD=!!data.meta.modelled&&(SCALED||!HASPART)", html)
        data = ROOT / "site" / "data"
        for y in json.loads((data / "manifest.json").read_text(encoding="utf-8"))["part_modelled"]:
            for f in data.glob(f"*_{y}.json"):
                meta = json.loads(f.read_text(encoding="utf-8"))
                meta = meta.get("meta", {}) if isinstance(meta, dict) else {}
                if meta.get("modelled"):
                    self.assertTrue({"reported_part", "hidden_reported_part", "hidden_annual_part"} & set(meta), f.name)

    def test_filled_gaps_of_past_years_are_labelled(self):
        # ChatGPT's audit of 29 Dec 2026 (G63): in years of annual returns, which carry no reported part, the filled
        # gaps had no Imputed note, and the three-way bars showed Japan's 2023 ship exports as if Japan had filed them.
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn("const HASPART=!data.meta.modelled||data.meta.reported_part!==undefined||", html)
        bars = html[html.index("function multiBars"):html.index("function barCompare")]
        self.assertIn("${pcR(mt/a.t)} imputed", bars)
        man = json.loads((ROOT / "site" / "data" / "manifest.json").read_text(encoding="utf-8"))
        part = set(man["modelled"]) | set(man["part_modelled"])
        for f in (ROOT / "site" / "data").glob("ships_*.json"):
            if int(f.stem[-4:]) not in part:
                self.assertFalse(json.loads(f.read_text(encoding="utf-8"))["meta"].get("modelled"), f.name)

    def test_weight_and_value_has_the_imputed_note(self):
        # G65: this chart writes its own key, which left the Imputed column out
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('if(B.type==="value"&&CIMP)$("#cleg").insertAdjacentHTML("beforeend",keyHTML([impKey(CIMP)]));', html)

    def test_explorer_defaults(self):
        # Ed 14 Dec 2026: Show imputed data on, the latest fully filed year, relief at 30% with lakes and rivers,
        # a map that fills its frame and the key in a bar under the map, above the sources.
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('const S={basis:"split",', html)
        self.assertIn('id="bassw" checked', html)
        self.assertIn('<option value="split" selected>', html)
        self.assertIn('look:"relief",relief:.3,water:true,', html)
        self.assertIn('dy=MYEARS.filter(y=>!(MAN.modelled||[]).includes(y))', html)
        self.assertNotIn('MAN.default', html)
        self.assertEqual(html.count('fitExtent([[0,0],[960,500]]'), 2)
        self.assertIn('</div>\n      <div class="legend mkey" id="legend"></div>\n      <div class="bar">', html)
        js = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn('basis:"split"', js)

    def test_time_series_reads_the_parts(self):
        js = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn("d.reported_part", js)
        self.assertTrue(re.search(r'BK=\["annual","monthly","scaled"', js))

    def test_split_survives_a_part_with_no_tonnes(self):
        # Resolved reports have no imputed part: Totals split by Reported, modelled, imputed must not read a missing
        # series (it stopped the chart on Loading, Ed 14 Dec 2026).
        js = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")
        self.assertIn("const wt=k=>wsp.has(k)?", js)

    def test_download_preview_waits_for_its_tab(self):
        # Every redraw rebuilt the every-route download preview, which made Split and year changes slow on an iPad.
        html = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        self.assertIn('if(TAB==="data")buildDL();', html)
        self.assertIn('if(t==="data")buildDL();', html)

    def test_records_names_both_parts(self):
        rec = json.loads((ROOT / "site" / "content" / "records.json").read_text(encoding="utf-8"))
        self.assertEqual([m["key"] for m in rec["methods"]][:3], ["annual", "monthly", "scaled"])


if __name__ == "__main__":
    unittest.main()
