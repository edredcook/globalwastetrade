"""One country's trade, stream by stream (Ed, 12 Dec 2026: 'how much plastic scrap did the UK export?')."""
import json
import pathlib
import shutil
import subprocess
import unittest

PAGE = pathlib.Path(__file__).resolve().parents[2] / "site" / "explorer.html"


class CountryStreamsTest(unittest.TestCase):
    def setUp(self):
        self.html = PAGE.read_text(encoding="utf-8")

    def test_country_summary_lists_exports_and_imports_by_stream(self):
        side = self.html[self.html.index("function side()"):self.html.index("function panelSVG")]
        self.assertIn('hidBars(rs.filter(r=>r.ex===c),"Exports by stream","Exports by material",true)', side)
        self.assertIn('hidBars(rs.filter(r=>r.rc===c),"Imports by stream","Imports by material",true)', side)
        self.assertIn('id="siderank"', side)

    def test_polymers_can_count_as_one_stream(self):
        hb = self.html[self.html.index("function hidBars"):][:900]
        self.assertIn('one&&polyAll()?"scrap":k', hb)
        self.assertIn('<button data-v="sp" aria-pressed="false">Polymers as one stream</button>', self.html)
        agg = self.html[self.html.index("function matAgg"):][:300]
        self.assertIn('B.msplit==="sp"&&POLY[k]?"scrap":k', agg)

    def test_picking_a_country_limits_the_charts_without_a_box(self):
        # Ed 2026-12-18: the 'Only trade involving' box is gone; a country or group picked always limits Single year.
        self.assertNotIn('id="bfocus"', self.html)
        self.assertNotIn("B.focus", self.html)
        br = self.html[self.html.index("function bRoutes"):][:300]
        self.assertIn("passInc(r)&&passReg(r))", br)
        self.assertIn("if(S.sel)rs=rs.filter", br)
        self.assertIn("clr.hidden=!(S.sel||S.region)", self.html)

    def test_region_type_only_when_regions_are_used(self):
        ui = self.html[self.html.index("function schemeUI"):][:500]
        self.assertIn('lvGrp(l)==="r"', ui)
        self.assertNotIn("S.lo", self.html)
        self.assertIn('id="bschbox"', self.html)

    def test_old_leave_out_links_fall_back(self):
        # Ed 2026-12-20: 'Leave out trade' removed. Old lo= links open within-region exclusion as Trade: Between regions
        # and drop the income-group and OECD choices.
        fb = self.html[self.html.index('p.get("lo")') - 80:][:700]
        self.assertIn('p.set("wr","ex")', fb)
        self.assertIn('p.delete("lo")', fb)

    def test_no_region_to_region_map(self):
        # Ed 2026-12-20: the Map's Region to region view is removed; old mode=regions links open the country map.
        for gone in ('id="mapmode"', "drawRegionMap", "S.mapMode", 'id="rcolbox"'):
            self.assertNotIn(gone, self.html)

    def test_map_trade_ticks_and_within_regions_setting(self):
        # Ed 2026-12-20: Trade is two tick boxes (Exports, Imports); Trade within regions and Region type move to
        # More settings; the map's Region drop-down is gone (+ Group covers regions).
        self.assertIn('<div class="seg tick" id="rdir"', self.html)
        self.assertNotIn('data-d="between"', self.html)
        self.assertNotIn('id="region"', self.html)
        more = self.html[self.html.index('id="moreset"'):self.html.index('id="grpcard"')]
        self.assertIn('id="wr"', more)
        self.assertIn('id="scheme"', more)
        old = self.html[self.html.index("rd===\"between\"||rd===\"within\"){"):][:200]
        self.assertIn('p.set("wr",rd==="within"?"only":"ex")', old)

    def test_mirror_check_follows_the_country(self):
        sc = self.html[self.html.index("function scatter"):][:900]
        self.assertIn("sel?R.filter(r=>r[k]===sel&&pass(r))", sc)
        self.assertIn("regOf(code)!==S.region", sc)

    def test_agreement_compares_filed_reports_only(self):
        # A report filled in from partners' reports always agrees with them (Bangladesh, plastics, 2023)
        sc = self.html[self.html.index("function scatter"):][:1200]
        self.assertIn("a=filedS(", sc)
        self.assertIn("b=filedS(", sc)
        self.assertIn("ag=v=>(v===2?aggS:filedS)(", self.html)
        node = shutil.which("node")
        if not node:
            raise unittest.SkipTest("node not installed")
        fn = self.html[self.html.index("const filedS="):]
        js = "const S={basis:'split'},aggS=()=>'all';" + fn[:fn.index("\n")] + """
        const imp={t:100,usd:5e4,ic:100,icu:5e4},own={t:30,usd:900,est:1,ec:30,mc:6},mix={t:50,usd:700,ic:20,icu:200,emb:5,eu:100},noweight={t:0,usd:40};
        const o=[filedS([imp]),filedS([imp,own,mix]),filedS([noweight])];S.basis="imp";o.push(filedS([imp]));process.stdout.write(JSON.stringify(o))"""
        o = json.loads(subprocess.run([node, "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(o[0], {"t": 0, "usd": 0, "est": 0, "n": 0, "mt": 0})
        self.assertEqual(o[1], {"t": 55, "usd": 1300, "est": 30, "n": 2, "mt": 6})
        self.assertEqual(o[2], {"t": 0, "usd": 40, "est": 0, "n": 1, "mt": 0})
        self.assertEqual(o[3], "all")


if __name__ == "__main__":
    unittest.main()
