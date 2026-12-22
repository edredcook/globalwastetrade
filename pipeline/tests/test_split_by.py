"""Time series > Split by: two choices (whose side, then the grouping) that still reach all eleven splits."""
import re
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"
OLD = {"bs", "rep", "none", "gp", "mt", "sx", "rx", "rg", "sg", "rr", "sr"}


class SplitBy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (SITE / "explorer.html").read_text(encoding="utf-8")
        cls.js = (SITE / "timeseries.js").read_text(encoding="utf-8")

    def sides(self):
        body = re.search(r"const SIDES=\{(.*?)\};", self.js).group(1)
        return {k: (sd, lv) for k, sd, lv in re.findall(r'(\w+):\["(\w+)","(\w*)"\]', body)}

    def test_every_split_is_reachable(self):
        sides = self.sides()
        self.assertEqual(set(sides), OLD)
        self.assertEqual(len(set(sides.values())), len(OLD))
        side = re.search(r'id="tsside">(.*?)</div>', self.html).group(1)
        self.assertEqual(set(re.findall(r'data-v="(\w+)"', side)), {sd for sd, _ in sides.values()})
        lev = re.search(r'id="tslev">(.*?)</div></div>', self.html).group(1)
        shown = set()
        for on, btns in re.findall(r'data-side="([\w ]+)">(.*?)(?:</div>|$)', lev):
            shown |= {(sd, v) for sd in on.split() for v in re.findall(r'data-v="(\w+)"', btns)}
        self.assertEqual(shown | {("no", "")}, set(sides.values()))

    def test_split_names_match(self):
        names = re.search(r"const SPLITN=\{(.*?)\};", self.js).group(1)
        self.assertEqual(set(re.findall(r'(\w+):"', names)), OLD)

    def test_old_filter_links_still_read(self):
        for k in ("from", "to", "ts", "tr", "tfd"):
            self.assertIn(f'q.get("{k}")', self.js)
        self.assertIn('id="tsold"', self.html)

    def test_direction_words(self):
        for t in ("`Exporting to ${S.focus.name}`", "`Importing from ${S.focus.name}`"):
            self.assertIn(t, self.js)


if __name__ == "__main__":
    unittest.main()
