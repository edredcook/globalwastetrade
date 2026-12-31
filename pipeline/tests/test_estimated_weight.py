"""The percentage of the quantity with an estimated weight, on the Explorer map (ChatGPT's audit, G66, 30 Dec 2026):
ships showed 0% because only the plastic scrap part of a route was counted."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
S = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")


def cut(a, b):
    return S[S.index(a):S.index(b, S.index(a))]


@unittest.skipUnless(shutil.which("node"), "needs Node")
class EstimatedWeight(unittest.TestCase):
    def run_js(self, body):
        js = """const d3={sum:(a,f)=>a.reduce((s,x)=>s+f(x),0),max:(a,f)=>Math.max(...a.map(f))},S={resolve:"rel",basis:"all"},HFR={},relW=()=>.5,rkOf=r=>r.ex+r.rc;
        %s
        console.log(JSON.stringify((()=>{%s})()))""" % (
            cut("// One route from its two reports", "// each stream's rows with its resolved ones") + cut("const agg=rs=>", "// Split into reported"), body)
        return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)

    def test_tonnes_of_one_report(self):
        got = self.run_js("""const r=(o)=>estT({t:100,est:0,...o});
          return [r({}),r({est:2}),r({est:1}),r({est:2,imp:1}),r({est:2,pa:[{t:30,est:2},{t:70,est:0}]}),r({t:50,est:2,pa:[{t:30,est:2},{t:70,est:0}]})]""")
        self.assertEqual(got, [0, 100, 100, 0, 30, 15])   # imputed routes are not estimated weights; of China's two parts, only one was

    def test_resolved_needs_both_reports_estimated(self):
        got = self.run_js("""const p=(a,b)=>[{v:0,ex:"1",rc:"2",t:80,usd:8,est:a},{v:1,ex:"1",rc:"2",t:120,usd:12,est:b}];
          return [p(2,2),p(2,0),p(2,2).slice(0,1)].map(L=>estT(pairUp(L)[0]))""")
        self.assertEqual(got, [100, 0, 80])

    def test_total_adds_each_streams_estimated_tonnes(self):
        # a route of three streams: only the stream that was estimated counts, not the whole route
        got = self.run_js("return agg([{t:100,usd:1,et:30,est:2},{t:100,usd:1,et:0,est:0}]).est")
        self.assertEqual(got, 30)
        self.assertIn("const ew=estT(h)*f*kb", S)


if __name__ == "__main__":
    unittest.main()
