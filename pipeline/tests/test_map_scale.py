"""The Explorer map draws a quantity at the same size whichever country, group or routes are picked (Ed, 2026-12-26)."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HTML = (Path(__file__).resolve().parents[2] / "site" / "explorer.html").read_text(encoding="utf-8")
SCALE = HTML[HTML.index("let MSC=null;"):]
SCALE = SCALE[:SCALE.index("\n//")]
DRAW = HTML[HTML.index("function drawMap(){"):HTML.index("// ---------- SIDE PANEL")]


class MapScale(unittest.TestCase):
    def test_scale_does_not_read_the_selection(self):
        self.assertIn("function mapScale(w)", SCALE)
        for bad in ("S.sel", "S.region", "S.fdir", "S.rdir", "D.maxr", "routes(", "pass("):
            self.assertNotIn(bad, SCALE)

    def test_map_sizes_come_from_it(self):
        for bad in ("scaleSqrt", "gmax", "partnerMax", "prMax"):
            self.assertNotIn(bad, DRAW)
        self.assertEqual(len(re.findall(r"MS=mapScale\(w\)", DRAW)), 2)  # countries, and partners by region

    def test_same_quantity_same_size(self):
        node = shutil.which("node")
        if not node:
            raise unittest.SkipTest("node not installed")
        js = """const pos={a:1,b:1,c:1},thin=()=>1,D={line:1},SHADE=q=>q,S={view:2,sel:null};
        let R=[{v:2,ex:"a",rc:"b",t:900},{v:2,ex:"b",rc:"a",t:700},{v:2,ex:"c",rc:"b",t:4},{v:0,ex:"a",rc:"b",t:5000},{v:2,ex:"a",rc:"x",t:9000}];
        """ + SCALE + """
        const at=()=>{MSC=null;const m=mapScale("t");return [m.width(900),m.width(4),m.dot(1600),m.shade(1600)]};
        const all=at();S.sel="c";const one=at();const kept=mapScale("t")===mapScale("t");R=[{v:2,ex:"a",rc:"b",t:3600}];
        process.stdout.write(JSON.stringify({all,one,kept,next:mapScale("t").width(900)}))"""
        o = json.loads(subprocess.run([node, "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(o["all"], o["one"])
        self.assertAlmostEqual(o["all"][0], 8)
        self.assertLess(o["all"][1], 1.2)
        self.assertEqual(o["all"][3], 1)
        self.assertTrue(o["kept"])
        self.assertAlmostEqual(o["next"], .6 + 7.4 / 2)  # other data, other scale


if __name__ == "__main__":
    unittest.main()
