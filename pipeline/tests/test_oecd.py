import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_trends as t  # noqa: E402


class OecdMembers(unittest.TestCase):
    def setUp(self):
        self.m = t.oecd_members()["members"]

    def test_current_membership(self):
        self.assertEqual(len(self.m), 38)
        schemes = json.loads((ROOT / "pipeline" / "reference" / "region_schemes.json").read_text(encoding="utf-8"))["oecd"]
        self.assertEqual(set(self.m), {c for c, v in schemes.items() if v.startswith("OECD")})

    def test_accession_years(self):
        self.assertFalse(t.is_oecd(self.m, 152, 2009))   # Chile joined in 2010
        self.assertTrue(t.is_oecd(self.m, 152, 2010))
        self.assertFalse(t.is_oecd(self.m, 188, 2020))   # Costa Rica joined in 2021
        self.assertTrue(t.is_oecd(self.m, 842, 2008))    # United States, founder
        self.assertFalse(t.is_oecd(self.m, 156, 2026))   # China is not a member

    def test_pages_load_membership(self):
        # Routes "OECD -> non-OECD" and "Among OECD countries" read this file; without it they show 0 t.
        self.assertTrue((ROOT / "site" / "data" / "oecd.json").exists())
        for page in ("explorer.html", "timeseries.js"):
            self.assertIn('GWTData.fetch("oecd.json"', (ROOT / "site" / page).read_text(encoding="utf-8"), page)


if __name__ == "__main__":
    unittest.main()
