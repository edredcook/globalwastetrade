import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_trends as t  # noqa: E402
import build_validation as v  # noqa: E402

CS = {"156": ["CHN", "China", "UMC"], "344": ["HKG", "Hong Kong", "HIC"], "842": ["USA", "United States", "HIC"]}
ROUTES = [[0, 842, 344, 100, 10, 0], [0, 344, 156, 90, 9, 0], [1, 344, 156, 40, 4, 0],
          [0, 156, 344, 5, 1, 0], [1, 842, 156, 70, 7, 0]]


class HongKongChina(unittest.TestCase):
    def test_trade_between_hong_kong_and_china_is_kept_per_view(self):
        out = t.summarise([2014], [(ROUTES, CS)])
        self.assertEqual(out["hkcn"]["0"]["t"], [95])   # exporters: 90 + 5
        self.assertEqual(out["hkcn"]["1"]["t"], [40])   # importers: 40
        self.assertEqual(out["world"]["0"]["t"], [195])  # world totals still include it


class MultiYearSum(unittest.TestCase):
    def test_sum_over_years(self):
        year = {"countries": CS, "schemes": {}, "routes": ROUTES, "hidden": {}}
        check = {"years": [2014, 2015], "agg": "sum", "measure": {"from": "*", "to": "*"}}
        x, m, lg = v.ours(check, {2014: year, 2015: year})
        self.assertEqual((x, m), (390, 220))


if __name__ == "__main__":
    unittest.main()
