import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_high_case as h  # noqa: E402

JPN, MYS, DEU, NLD, USA, HKG, GBR = 392, 458, 276, 528, 842, 344, 826


def year(*routes):
    return h.pairs([list(r) for r in routes])


class HighCase(unittest.TestCase):
    def setUp(self):
        # Japan -> Malaysia: the exporter always reports more (persistent).
        # Germany -> Netherlands: inside the EU. United States -> Hong Kong: re-export hub.
        self.P = {
            2018: year((0, JPN, MYS, 100, 0, 0), (1, JPN, MYS, 60, 0, 0),
                       (0, DEU, NLD, 50, 0, 0), (1, DEU, NLD, 90, 0, 0),
                       (0, USA, HKG, 40, 0, 0), (1, USA, HKG, 80, 0, 0)),
            2019: year((0, JPN, MYS, 120, 0, 0), (1, JPN, MYS, 80, 0, 0)),
        }
        self.pers = h.persistence(self.P)

    def test_persistence_is_one_when_the_same_side_always_reports_more(self):
        self.assertAlmostEqual(self.pers[(JPN, MYS)], 1.0)

    def test_gaps_that_swing_both_ways_cancel(self):
        P = {2018: year((0, JPN, MYS, 100, 0, 0), (1, JPN, MYS, 60, 0, 0)),
             2019: year((0, JPN, MYS, 60, 0, 0), (1, JPN, MYS, 100, 0, 0))}
        self.assertAlmostEqual(h.persistence(P)[(JPN, MYS)], 0.0)

    def test_hubs_eu_and_estimated_weights_keep_the_mean(self):
        p = self.P[2018]
        self.assertEqual(h.factor((DEU, NLD), p[(DEU, NLD)], 2018, self.pers), 0.0)
        self.assertEqual(h.factor((USA, HKG), p[(USA, HKG)], 2018, self.pers), 0.0)
        est = year((0, JPN, MYS, 100, 0, 1), (1, JPN, MYS, 60, 0, 0))
        self.assertEqual(h.factor((JPN, MYS), est[(JPN, MYS)], 2018, self.pers), 0.0)

    def test_uk_counts_as_eu_to_2020_only(self):
        self.assertTrue(h.in_eu(GBR, 2020))
        self.assertFalse(h.in_eu(GBR, 2021))

    def test_high_case_sits_between_mean_and_larger_report(self):
        x, m, mean, larger, high = h.totals(self.P[2018], 2018, self.pers)
        self.assertEqual((x, m), (190, 230))
        self.assertEqual(mean, 80 + 70 + 60)
        self.assertEqual(larger, 100 + 90 + 80)
        self.assertEqual(high, 100 + 70 + 60)  # only Japan -> Malaysia moves up


if __name__ == "__main__":
    unittest.main()
