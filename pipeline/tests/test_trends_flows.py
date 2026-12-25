import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_trends as bt


class SmallReports(unittest.TestCase):
    """The flow files behind Time series keep a small report where the other side reports the route,
    so that Time series resolves the route as the map and the data API do."""
    C = {"784": ["ARE", "United Arab Emirates", "HIC"], "344": ["HKG", "Hong Kong", "HIC"]}

    def pack(self, routes):
        f = bt.flows([2023], [(routes, self.C)], {})
        return f["codes"], f["flows"]

    def test_small_report_kept_beside_a_large_one(self):
        codes, f = self.pack([[0, 784, 344, 0.2134, 90, 0], [1, 784, 344, 55494.4, 1e7, 0]])
        a, h = codes.index("784"), codes.index("344")
        self.assertEqual(f["0"][0], [a, h, 0.21, 0.09])
        self.assertEqual(f["1"][0], [a, h, 55494, 10000])

    def test_small_report_alone_is_dropped(self):
        self.assertEqual(self.pack([[0, 784, 344, 0.2, 90, 0]])[1], {"0": [[]], "1": [[]]})

    def test_packed(self):
        self.assertEqual([bt.packed(x) for x in (0, 0.0001, 0.0349, 2.96, 9.96, 10.4, 1234.6)],
                         [0, 0, 0.035, 3, 10, 10, 1235])


if __name__ == "__main__":
    unittest.main()
