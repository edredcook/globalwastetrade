import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_reliability as r  # noqa: E402

A, B, C, D = 1, 2, 3, 4


def route(ex, rc, x, m, est=0):
    return [[0, ex, rc, x, 0, 0], [1, ex, rc, m, 0, est]]


class Reliability(unittest.TestCase):
    def test_routes_need_both_reports_and_skip_cleaning_rebuilds(self):
        rows = route(A, B, 100, 60) + [[0, A, C, 50, 0, 0]] + route(B, C, 10, 10, est=2)
        self.assertEqual(set(r.pairs(rows)), {(A, B)})

    def test_country_that_disagrees_with_everyone_scores_worst(self):
        # D's reports are off by a factor of 3 on every route; A, B and C agree with each other.
        rows = []
        for ex, rc in [(A, B), (B, C), (C, A), (B, A), (C, B), (A, C)]:
            rows += route(ex, rc, 100, 105)
        for o in (A, B, C):
            rows += route(D, o, 300, 100) + route(o, D, 100, 300)
        s, n = r.fit(r.observations({"x": {2020: rows}}, [2020]))
        self.assertGreater(s[D], 3 * max(s[A], s[B], s[C]))

    def test_weight_leans_on_the_country_that_agrees_more(self):
        scores = {A: 0.1, B: 0.9}
        w = r.weight_on_exporter(scores, 0.5, A, B)
        self.assertAlmostEqual(w, 0.9)
        self.assertAlmostEqual(r.weight_on_exporter(scores, 0.5, B, A), 0.1)
        # Unknown countries take the typical score: equal weight, so the mean.
        self.assertAlmostEqual(r.weight_on_exporter(scores, 0.5, C, D), 0.5)

    def test_few_routes_pull_towards_typical_and_floor_applies(self):
        s = {A: 0.0, B: 2.0, C: 0.5}
        n = {A: 1000, B: 0, C: 1000}
        out, med = r.finish(s, n)
        self.assertAlmostEqual(out[B], med)          # no routes: the typical score
        self.assertGreaterEqual(out[A], r.FLOOR * med)  # never zero

    def test_disagreement_is_capped(self):
        rows = route(A, B, 1e6, 1)
        o = r.observations({"x": {2020: rows}}, [2020])
        w, wy, k = o[(A, B)]
        self.assertTrue(math.isclose(wy / w, 1.0))   # one route: equals its stream's typical value


class WasteOnly(unittest.TestCase):
    def test_packaging_goods_do_not_count_towards_scores_or_the_high_case(self):
        import build_high_case as h
        self.assertTrue(list(r.SITE_DATA.glob("packaging_*.json")))
        self.assertNotIn("packaging", r.group_files())
        self.assertNotIn("packaging", h.groups())
        self.assertIn("plastic", r.group_files())


if __name__ == "__main__":
    unittest.main()
