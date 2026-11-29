import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_site_data as b  # noqa: E402
import check_hs_editions as h  # noqa: E402


def rec(rep, flow, ed, usd=100.0, cif=None, fob=None):
    return {"reporterCode": rep, "flowCode": flow, "classificationCode": ed,
            "primaryValue": usd, "cifvalue": cif, "fobvalue": fob}


class Editions(unittest.TestCase):
    def test_codes_of_older_editions_listed(self):
        # Reporters still on HS 2002 or HS 1996 use these codes for the same waste.
        mats = {k: v for cfg in b.MATERIALS.values() for k, v in cfg["streams"].items()}
        self.assertIn("300680", mats["zpharm"])
        self.assertIn("411000", mats["oleather"])
        self.assertTrue({"711210", "711220", "711290"} <= set(mats["pm"]))
        self.assertTrue({"262020", "262090"} <= set(mats["sash"]))
        self.assertIn("262100", mats["sother"])

    def test_check_flags_gaps_and_overlaps(self):
        lists = {ed: {} for ed in h.EDITIONS if ed != h.FUTURE}
        for ed in h.IN_USE:
            lists[ed]["470710"] = "x"
        lists["H6"]["4707"] = "x"
        lists["H2"]["999999"] = "x"
        problems = h.check(lists, {"paper:pkraft": ["4707", "470710"], "x": ["999999"], "y": ["123456"]})
        self.assertIn("paper:pkraft: 4707 and 470710 overlap in HS 2022", problems)
        self.assertIn("x: no code in HS 2022", problems)
        self.assertIn("y: 123456 is in no HS edition", problems)

    def test_hs2028_list_flagged_when_published(self):
        lists = {ed: {"3915": "x"} for ed in h.EDITIONS}
        self.assertTrue(any("HS 2028" in p for p in h.check(lists, {"hs3915": ["3915"]})))
        del lists[h.FUTURE]
        self.assertEqual(h.check(lists, {"hs3915": ["3915"]}), [])

    def test_known_gaps_name_real_streams(self):
        names = set(h.streams())
        keys = {n.split(":")[-1] for n in names}
        for k in h.FROM:
            self.assertIn(k, keys)
        for n, ed in h.KNOWN:
            self.assertIn(n, names)
            self.assertIn(ed, h.EDITIONS)

    def test_source_notes(self):
        rows = [rec(124, "M", "H6", 50, cif=0, fob=50), rec(842, "M", "H6", 113, cif=113, fob=100),
                rec(887, "X", "H4"), rec(842, "X", "H6")]
        lines = b.source_notes(rows, {"124": "Canada", "842": "United States", "887": "Yemen"})
        self.assertIn("| HS 2022 | 1 | 2 |", lines)
        self.assertIn("On an older edition: Yemen.", lines)
        self.assertIn("Imports valued FOB, not CIF: Canada.", lines)
        self.assertEqual(b.source_notes([{"reporterCode": 1, "flowCode": "M", "primaryValue": 5}], {}), [])


if __name__ == "__main__":
    unittest.main()
