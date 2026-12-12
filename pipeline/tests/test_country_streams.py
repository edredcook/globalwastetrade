"""One country's trade, stream by stream (Ed, 12 Dec 2026: 'how much plastic scrap did the UK export?')."""
import pathlib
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

    def test_picking_a_country_ticks_only_trade_involving_it(self):
        sel = self.html[self.html.index("function select(c)"):][:200]
        self.assertIn("B.focus=!!(c||S.region)", sel)
        self.assertIn('if((S.region||S.sel)&&!B.focus)p.set("bf","0")', self.html)


if __name__ == "__main__":
    unittest.main()
