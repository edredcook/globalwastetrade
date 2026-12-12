"""Chart titles name the streams shown (site/controls.js GWTC.matPhrase)."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"


def phrase(cases):
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node not installed")
    js = ("global.window={};global.document={};require(process.argv[1]);const G=window.GWTC,M=G.MCFG;"
          "const C=JSON.parse(require('fs').readFileSync(0,'utf8'));"
          "process.stdout.write(JSON.stringify(C.map(c=>{const g=c.groups==='all'?G.GORD:c.groups;"
          "return G.matPhrase({groups:g,full:x=>M[x].n.toLowerCase(),has:()=>true,on:k=>!(c.off||[]).includes(k),"
          "scrap:g.includes('plastic')?c.scrap!==false:null,poly:c.poly||true,content:false,claims:()=>false,many:3})})))")
    r = subprocess.run([node, "-e", js, str(SITE / "controls.js")], input=json.dumps(cases),
                       capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


class Titles(unittest.TestCase):
    def test_streams_named(self):
        cases = [
            ({"groups": ["plastic"]}, "plastics", True),
            ({"groups": ["plastic"], "scrap": False, "off": ["rubber"]}, "used tyres", True),
            ({"groups": ["plastic"], "off": ["tyres", "rubber"], "poly": ["pe", "pvc"]}, "plastic scrap (PE and PVC)", False),
            ({"groups": "all"}, "13 materials", True),
            ({"groups": "all", "scrap": False, "off": ["rubber"]}, "12 materials and used tyres", True),
            ({"groups": ["metals"], "off": ["ss"]}, "metals except stainless steel", True),
        ]
        got = phrase([c for c, _, _ in cases])
        for (c, t, many), g in zip(cases, got):
            self.assertEqual(g["t"], t, c)
            self.assertEqual(g["many"], many, c)
            self.assertNotIn("()", g["t"])
            self.assertNotIn("waste", g["t"])


if __name__ == "__main__":
    unittest.main()
