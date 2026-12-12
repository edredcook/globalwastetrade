"""Single year > Ranking can rank materials for one country (Ed, 12 Dec 2026)."""
import pathlib
import unittest

PAGE = pathlib.Path(__file__).resolve().parents[2] / "site" / "explorer.html"


class RankMaterialsTest(unittest.TestCase):
    def setUp(self):
        self.html = PAGE.read_text(encoding="utf-8")

    def test_materials_is_a_ranking_choice(self):
        self.assertIn('<button data-v="mt" aria-pressed="false" data-only="bars">Materials</button>', self.html)
        self.assertIn('id="bmsplit"', self.html)
        self.assertIn('id="bmdir"', self.html)

    def test_choices_live_in_the_address(self):
        vq = self.html[self.html.index("const VQ="):][:900]
        self.assertIn('["bms","#bmsplit","v"]', vq)
        self.assertIn('["bmd","#bmdir","v"]', vq)
        self.assertIn('o.bf=B.focus', self.html)
        self.assertIn('q.get("bf")==="1"', self.html)

    def test_exports_and_imports_kept_apart(self):
        agg = self.html[self.html.index("function matAgg"):][:400]
        self.assertIn('dir==="ex"&&r.ex!==S.sel||dir==="im"&&r.rc!==S.sel', agg)

    def test_price_minimum_is_the_shared_constant(self):
        bars = self.html[self.html.index("function multiBars"):self.html.index("function barCompare")]
        self.assertIn("PMIN", bars)
        self.assertNotIn(">=50", bars)


if __name__ == "__main__":
    unittest.main()
