"""Readers can lower the US$ per tonne price minimum (Ed, 12 Dec 2026): 500 t by default, 50 t, 10 t or none.
Prices from under 500 t are small trades, faded and labelled."""
import pathlib
import re
import unittest

SITE = pathlib.Path(__file__).resolve().parents[2] / "site"


class PriceMinimumTest(unittest.TestCase):
    def setUp(self):
        self.html = (SITE / "explorer.html").read_text(encoding="utf-8")
        self.ts = (SITE / "timeseries.js").read_text(encoding="utf-8")
        self.controls = (SITE / "controls.js").read_text(encoding="utf-8")

    def test_default_stays_500(self):
        self.assertIn("const PMIN=500,PMINS=[500,50,10,0];", self.controls)
        self.assertIn('<button data-p="500" aria-pressed="true">500 t</button>', self.html)
        self.assertIn('<button data-p="0" aria-pressed="false">None</button>', self.html)

    def test_setting_in_more_settings_and_address(self):
        more = self.html[self.html.index('id="moreset"'):self.html.index('id="grpcard"')]
        self.assertIn('id="pmin"', more)
        self.assertIn('["pm","#pmin","p"]', self.html[self.html.index("const VQ="):][:400])
        self.assertIn("(PMIN!==PFULL)", self.html[self.html.index("function moreN"):][:300])
        self.assertIn("pmin:PMIN", self.html[self.html.index("function tsState"):][:200])
        self.assertIn("MINT=x.pmin??MFULL", self.ts)

    def test_no_fixed_threshold_left(self):
        # every price goes through pOK (explorer) or pr (time series), so the reader's minimum applies everywhere
        self.assertNotRegex(self.html, r"\.t>=PMIN")
        self.assertIn("const pr=(u,t)=>t>0&&t>=MINT&&u>0?u/t:NaN;", self.ts)
        self.assertIsNone(re.search(r"t\[i\]>0\?u\[i\]/t\[i\]", self.html))

    def test_small_trades_labelled(self):
        self.assertIn("small trade, under ${PFULL} t", self.html)
        self.assertIn("small trade, under ${MFULL} t", self.ts)
        self.assertIn('["Price minimum",GWTC.pminNote(PMIN)]', self.html)


if __name__ == "__main__":
    unittest.main()
