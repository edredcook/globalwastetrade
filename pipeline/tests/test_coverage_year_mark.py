"""Reporting coverage: the listed year is marked under its label, never by a column that reads as a bar, and a year in
progress says which months it has (site/timeseries.js)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

JS = (Path(__file__).resolve().parents[2] / "site" / "timeseries.js").read_text(encoding="utf-8")


class CoverageYearMark(unittest.TestCase):
    def test_no_shaded_column(self):
        body = JS[JS.index("function chartW()"):JS.index("// ---------- trade only one side reported")]
        self.assertNotIn("--raise", body)
        self.assertIn('"data-sel"', body)
        self.assertIn('querySelectorAll("[data-sel]")', JS)  # taken off saved pictures

    def test_saved_colours(self):
        """Marks take their colours from var(), so a White picture of a dark card is not drawn in the card's colours."""
        for a, b in (("function chartW()", "// ---------- at a glance"), ("function dumbbell(", "// ---------- saving")):
            self.assertNotIn("css(", JS[JS.index(a):JS.index(b)])

    def test_part_year(self):
        node = shutil.which("node")
        if not node:
            raise unittest.SkipTest("node not installed")
        fn = re.search(r"function partYear\(.*?\n.*?\n.*?return `.*?`\}", JS, re.S).group(0)
        W = {"years": [2023, 2024, 2025, 2026], "sources": [
            {"modelled": False, "months": []}, {"modelled": True, "months": list(range(1, 13))},
            {"modelled": True, "months": [1]}, {"modelled": True, "months": list(range(1, 12))}]}
        out = subprocess.run([node, "-e", f"{fn};console.log(JSON.stringify([0,1,2,3].map(i=>partYear({json.dumps(W)},i))))"],
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout
        self.assertEqual(json.loads(out), ["", "", "January 2025", "January to November 2026"])


if __name__ == "__main__":
    unittest.main()
