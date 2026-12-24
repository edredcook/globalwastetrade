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


class ImputedNote(unittest.TestCase):
    """Ed, 20 Dec 2026: 'were traded'; the imputed part sits in a note under the map or chart, not in the title,
    and saved pictures carry it in the caption."""

    @classmethod
    def setUpClass(cls):
        cls.html = (SITE / "explorer.html").read_text(encoding="utf-8")

    def test_were_traded(self):
        self.assertNotIn("${PW()} was traded", self.html)
        self.assertEqual(self.html.count("of ${PW()} were traded"), 3)

    def test_titles_carry_year_only(self):
        h = self.html
        self.assertIn("MYL=ylT();MAPIMP=impNoteOf(sr);", h)
        self.assertIn("CYL=ylT();CIMP=impNoteOf(", h)
        self.assertNotIn("of it imputed", h)
        # titles use the plain year; YL (with the imputed part) is left for the year list and download notes
        import re
        self.assertEqual(re.findall(r"\$\{YL\}", h), [])
        self.assertIn("years:YL", h)

    def test_note_under_map_and_chart(self):
        h = self.html
        self.assertIn('impKey=n=>n?{h:"Imputed",star:true,def:"imp",items:[KI.tx(n)],nosave:true}:null', h)
        self.assertIn("KEY.push(impKey(MAPIMP));", h)
        self.assertIn("impKey(CIMP)]", h)

    def test_saved_caption(self):
        h = self.html
        self.assertIn("was imputed.", h)
        # Ed, 21 Dec 2026: 'of the data shown'
        self.assertIn("of the data shown", h)
        self.assertNotIn("of the quantity shown`", h)
        self.assertNotIn("of the tonnes shown", h)
        self.assertIn("impSentence(MAPIMP)+` Source:", h)
        self.assertIn("impSentence(CIMP)", h)
        self.assertIn("MAPKEY.filter(g=>!g.nosave)", h)


class ImputedStar(unittest.TestCase):
    """Ed, 21 Dec 2026: the year list marks a year with imputed data with a star, not '(x% imputed)'; the key's
    Imputed heading carries the same star and a pop-out linking to About#imputation."""

    @classmethod
    def setUpClass(cls):
        cls.html = (SITE / "explorer.html").read_text(encoding="utf-8")
        cls.gloss = (SITE / "glossary.js").read_text(encoding="utf-8")

    def test_year_list_star(self):
        h = self.html
        self.assertIn('>${ystar(y)}</option>', h)
        self.assertIn('o.textContent=ylShare(w[0],w[1])!==String(YEAR)?YEAR+"*":ystar(YEAR)', h)

    def test_key_heading(self):
        self.assertIn('class="lgstar"', self.html)
        self.assertIn('data-def="${g.def}"', self.html)

    def test_pop_out(self):
        import json
        t = json.loads((SITE / "content" / "terms.json").read_text(encoding="utf-8"))
        for k in ("imputed_title", "imputed_text", "imputed_link"):
            self.assertTrue(t.get(k), k)
        self.assertIn('IMP="methods.html#imputation"', self.gloss)
        self.assertIn("imp:impHtml", self.gloss)
        a = json.loads((SITE / "content" / "methods.json").read_text(encoding="utf-8"))
        self.assertIn("### Imputation {#imputation}", a["method"])


if __name__ == "__main__":
    unittest.main()
