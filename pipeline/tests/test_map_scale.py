"""The Explorer map draws a quantity at the same size whichever year, country, group or routes are picked (Ed, 2026-12-26)."""
import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_map_scale  # noqa: E402

DATA = ROOT / "site" / "data"
HTML = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
SCALE = HTML[HTML.index("let MSC=null;"):]
SCALE = SCALE[:SCALE.index("\n//", SCALE.index("function mapScale("))]
DRAW = HTML[HTML.index("function drawMap(){"):HTML.index("// ---------- SIDE PANEL")]


class MapScale(unittest.TestCase):
    def test_scale_does_not_read_the_selection(self):
        ref = SCALE[:SCALE.index("function scaleNow(")]
        for bad in ("S.sel", "S.region", "S.fdir", "S.rdir", "S.view", "D.maxr", "YEAR", "routes(", "pass(", "of R)"):
            self.assertNotIn(bad, ref)

    def test_map_sizes_come_from_it(self):
        for bad in ("scaleSqrt", "gmax", "partnerMax", "prMax"):
            self.assertNotIn(bad, DRAW)
        self.assertEqual(len(re.findall(r"MS=mapScale\(w\)", DRAW)), 2)  # countries, and partners by region

    def test_same_quantity_same_size(self):
        node = shutil.which("node")
        if not node:
            raise unittest.SkipTest("node not installed")
        js = """const med=a=>{a=a.slice().sort((x,y)=>x-y);const n=a.length;return n?n%2?a[n>>1]:(a[n/2-1]+a[n/2])/2:undefined};
        const d3={median:med},pos={a:1,b:1,c:1},thin=()=>1,D={line:1},SHADE=q=>q,S={view:2,scrap:false},CONTENT=false;
        const HS={fe:{sk:"fe"},al:{sk:"al"}},HON={fe:{on:true},al:{on:false}},CNT={fe:{f:100},al:{f:100}},polyAll=()=>true;
        let MSREF={years:[1,2,3],streams:{fe:{routes:[["a","b",[100,400,90000],[1,1,1]],["b","a",[50,100,0],[1,1,1]]],totals:[["a",[150,500,90000],[2,2,1]]]},
          al:{routes:[["a","b",[0,1200,0],[1,1,1]]],totals:[["a",[0,1200,0],[1,1,1]]]}}};
        let R=[{v:2,ex:"a",rc:"b",t:900}];
        """ + SCALE + """
        const at=()=>{const m=mapScale("t");return [m.width(400),m.width(4),m.dot(500),m.shade(1000)]};
        const one=at();R=[{v:2,ex:"c",rc:"b",t:7}];S.view=0;const other=at(),odd=mapScale("t").width(9e9);
        HON.al.on=true;R=R.slice();const both=mapScale("t").width(1600);
        MSREF={};S.view=2;R=R.slice();const now=mapScale("t").width(7);
        process.stdout.write(JSON.stringify({one,other,odd,both,now}))"""
        o = json.loads(subprocess.run([node, "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(o["one"], o["other"])     # another year's data, another reporter type
        self.assertAlmostEqual(o["one"][0], 8)     # the median year's largest route, not the odd year's
        self.assertAlmostEqual(o["one"][2], 8)
        self.assertEqual(o["one"][3], 1)
        self.assertEqual(o["odd"], 18)             # an odd year is capped
        self.assertAlmostEqual(o["both"], 8)       # streams ticked are added up: 400 + 1200
        self.assertAlmostEqual(o["now"], 8)        # without the file, the year shown sets it

    def test_two_way_trade_keeps_both_directions(self):
        # Rubber, Canada and the US: the smaller direction led in no year, so the pair counted one direction only
        per = [{("CA", "US"): (20, 20), ("US", "CA"): (9, 6), ("A", "B"): (25, 25)}]
        got = {k for k, *_ in build_map_scale.largest(per, build_map_scale.two_way)}
        self.assertEqual(got, {("A", "B"), ("CA", "US"), ("US", "CA")})
        self.assertEqual({k for k, *_ in build_map_scale.largest(per)}, {("A", "B")})

    def test_routes_shown_is_the_number_drawn(self):
        # A country's map drew at least 40 routes, and counted routes with no place on the map (Areas, nes) before dropping them
        self.assertIn("list=list.filter(r=>pos[r.ex]&&pos[r.rc]&&r.ex!==r.rc).sort((a,b)=>b[w]-a[w]).slice(0,D.maxr);", DRAW)
        self.assertIn('$("#m-maxr").setAttribute("aria-valuetext",rLab(D.maxr))', HTML)

    def test_data_file_is_up_to_date(self):
        o = json.loads((DATA / "map_scale.json").read_text(encoding="utf-8"))
        names = {p.stem.removeprefix("flows").lstrip("_") or "scrap" for p in DATA.glob("flows*.json")}
        self.assertEqual(set(o["streams"]), names)
        for f, n in (("flows_vship.json", "vship"), ("flows_rdf.json", "rdf")):
            _, years, got = build_map_scale.stream(DATA / f)
            self.assertEqual(o["years"], years)
            self.assertEqual(o["streams"][n], got, "run python pipeline/build_map_scale.py")


if __name__ == "__main__":
    unittest.main()
