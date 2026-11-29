import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_site_data as b  # noqa: E402


def row(rep, flow, par, kg, usd, cif=None, fob=None, cmd="3915"):
    r = {"reporterCode": rep, "flowCode": flow, "partnerCode": par, "partner2Code": 0,
         "customsCode": "C00", "motCode": 0, "mosCode": "0", "netWgt": kg, "cmdCode": cmd,
         "isNetWgtEstimated": False, "primaryValue": usd, "qty": None, "qtyUnitAbbr": "kg"}
    if cif is not None or fob is not None:
        r.update(cifvalue=cif or 0, fobvalue=fob or 0)
    return r


def importers_with_both(ratios):
    # One importer per ratio, each reporting CIF and FOB on a route from 842.
    return [row(100 + i, "M", 842, 1000, 112 * 10, cif=112 * 10, fob=112 * 10 / q) for i, q in enumerate(ratios)]


class Fob(unittest.TestCase):
    def test_ratio_is_median_of_reporters_in_range(self):
        sel = b.select(importers_with_both([1.05, 1.10, 1.12, 1.20, 1.40, 7.6]))
        r, n = b.fob_ratio(sel)
        self.assertEqual(n, 5)               # 7.6 is out of range and not used
        self.assertAlmostEqual(r, 1.12, places=6)

    def test_too_few_reporters_gives_no_ratio(self):
        self.assertEqual(b.fob_ratio(b.select(importers_with_both([1.1, 1.2])))[0], None)

    def test_each_case(self):
        rows = importers_with_both([1.05, 1.10, 1.12, 1.20, 1.40]) + [
            row(124, "M", 842, 1000, 500, cif=0, fob=500),   # Canada: FOB only
            row(276, "M", 842, 1000, 1120),                   # CIF, no FOB given
            row(842, "X", 276, 1000, 1000, cif=0, fob=1000),  # exporters stay as reported
        ]
        sel = b.select(rows)
        ratio, _ = b.fob_ratio(sel)
        n = b.to_fob(sel, ratio)
        self.assertEqual(n, {"own": 5, "ratio": 1, "fob": 1, "cif": 0})
        self.assertAlmostEqual(sel[(276, "M", 842)]["usd"], 1000.0)
        self.assertEqual(sel[(124, "M", 842)]["usd"], 500)
        self.assertEqual(sel[(842, "X", 276)]["usd"], 1000)
        self.assertAlmostEqual(sel[(100, "M", 842)]["usd"], 1120 / 1.05)
        self.assertEqual(sel[(276, "M", 842)]["usd_cif"], 1120)

    def test_no_ratio_leaves_cif(self):
        sel = b.select([row(276, "M", 842, 1000, 1120)])
        self.assertEqual(b.to_fob(sel, None)["cif"], 1)
        self.assertEqual(sel[(276, "M", 842)]["usd"], 1120)

    def test_mixed_streams_convert_imports(self):
        rows = [dict(r, cmdCode="6309") for r in importers_with_both([1.05, 1.10, 1.12, 1.20, 1.40])]
        rows.append(row(276, "M", 842, 1000, 1120, cmd="6309"))
        out, rules = b.mixed_streams(rows, streams={"clothing": ["6309"]})
        self.assertIn([1, 842, 276, 1.0, 1000, 0], out["clothing"])
        self.assertEqual(rules["clothing"]["fob"]["ratio"], 1)


if __name__ == "__main__":
    unittest.main()
