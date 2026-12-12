"""Comtrade calls: both flows in one monthly call, split only when that hits the record cap or times out."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fetch_comtrade as fc  # noqa: E402


class BothFlows(unittest.TestCase):
    def test_one_call_for_both_flows(self):
        calls = []

        def fake(key, period, cmd, flow, reporters=None, api=fc.API, tries=5):
            calls.append(flow)
            return [{"flowCode": "X", "netWgt": 1}, {"flowCode": "M", "netWgt": 2}]
        with mock.patch.object(fc, "call", fake):
            rows = fc.fetch("k", "202601", "3915", fc.API_M, both=True)
        self.assertEqual(calls, ["X,M"])
        self.assertEqual(sorted(r["flowCode"] for r in rows), ["M", "X"])

    def test_split_when_cap_hit(self):
        calls = []

        def fake(key, period, cmd, flow, reporters=None, api=fc.API, tries=5):
            calls.append(flow)
            return [{"flowCode": "X"}] * (fc.MAX_RECORDS if flow == "X,M" else 3)
        with mock.patch.object(fc, "call", fake):
            rows = fc.fetch("k", "202601", "3915", fc.API_M, both=True)
        self.assertEqual(calls, ["X,M", "X", "M"])
        self.assertEqual(len(rows), 6)

    def test_split_when_both_time_out(self):
        calls = []

        def fake(key, period, cmd, flow, reporters=None, api=fc.API, tries=5):
            calls.append(flow)
            if flow == "X,M":
                raise TimeoutError("The read operation timed out")
            return [{"flowCode": flow}] * 2
        with mock.patch.object(fc, "call", fake):
            rows = fc.fetch("k", "202501", "4707", fc.API_M, both=True)
        self.assertEqual(calls, ["X,M", "X", "M"])
        self.assertEqual(len(rows), 4)


if __name__ == "__main__":
    unittest.main()
