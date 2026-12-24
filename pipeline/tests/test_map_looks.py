"""The Explorer map's looks (Layers > Map colours): the list, the colour rules and the default agree."""
import re
import unittest
from pathlib import Path

HTML = (Path(__file__).resolve().parents[2] / "site" / "explorer.html").read_text(encoding="utf-8")


class MapLooks(unittest.TestCase):
    def setUp(self):
        block = HTML[HTML.index("const MAPLOOKS={"):HTML.index("if(!MAPLOOKS[D.mlook])")]
        self.looks = dict(re.findall(r"(\w+):\{n:\"([^\"]+)\"", block))
        self.dark = re.findall(r"(\w+):\{n:\"[^\"]+\",dark:1", block)

    def test_all_looks_offered(self):
        self.assertEqual(list(self.looks), ["glow", "dots", "slate", "white", "black", "nat", "grey"])
        self.assertEqual(len(set(self.looks.values())), len(self.looks))

    def test_default_is_the_tyres_look(self):
        self.assertIn('<html lang="en" data-maplook="glow">', HTML)
        self.assertIn('mlook:"glow"', HTML)

    def test_each_look_has_its_colours(self):
        for k in self.looks:
            if k != "nat":  # Blue and green is the plain [data-maplook] rule
                self.assertRegex(HTML, rf'\[data-maplook="{k}"\][^{{}}]*\{{[^}}]*--msea:')
        slate = next(r for r in HTML.splitlines() if r.startswith(":is([data-maplook=") and "#map{" in r)
        for k in self.dark:
            self.assertIn(f'[data-maplook="{k}"]', slate)

    def test_map_code_uses_the_looks_colours(self):
        code = HTML[HTML.index("function lineCols()"):HTML.index("// ---------- SIDE PANEL")]
        for bad in ('css("--out")', 'css("--in")', 'css("--net")', 'var(--net)'):
            self.assertNotIn(bad, code)
        self.assertIsNone(re.search(r'(?<!m)css\("--(land|ink|muted)"\)', code))


if __name__ == "__main__":
    unittest.main()
