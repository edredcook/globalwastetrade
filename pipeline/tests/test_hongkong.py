import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import build_api  # noqa: E402
import build_stories  # noqa: E402
import build_trends as t  # noqa: E402
import build_validation as v  # noqa: E402

CS = {"156": ["CHN", "China", "UMC"], "344": ["HKG", "Hong Kong", "HIC"], "842": ["USA", "United States", "HIC"]}
ROUTES = [[0, 842, 344, 100, 10, 0], [0, 344, 156, 90, 9, 0], [1, 344, 156, 40, 4, 0],
          [0, 156, 344, 5, 1, 0], [1, 842, 156, 70, 7, 0]]


class HongKongChina(unittest.TestCase):
    def test_trade_between_hong_kong_and_china_is_kept_per_view(self):
        out = t.summarise([2014], [(ROUTES, CS)])
        self.assertEqual(out["hkcn"]["0"]["t"], [95])   # exporters: 90 + 5
        self.assertEqual(out["hkcn"]["1"]["t"], [40])   # importers: 40
        self.assertEqual(out["world"]["0"]["t"], [195])  # world totals still include it


# The United Arab Emirates' used clothing, 2023: the UAE reports exports to mainland China, which reports nothing, and
# Hong Kong reports 0.23 t from the UAE (found by an outside check, 2026-12-25). The two are different trade.
UAE = [[0, 784, 156, 55494, 555, 0], [1, 784, 344, 0.23, 2, 0]]
# Both sides report trade with each of the two.
USA = [[0, 842, 156, 100, 10, 0], [1, 842, 156, 60, 8, 0], [0, 842, 344, 40, 4, 0], [1, 842, 344, 80, 6, 0], [0, 344, 156, 90, 9, 0]]
EVEN = lambda code: 0.5


class ResolvedBeforeTheyAreAdded(unittest.TestCase):
    """China incl. Hong Kong (Ed, 2026-12-25): trade with each is resolved on its own, then the two are added."""

    def test_data_files(self):
        r = build_api.with_china(UAE, EVEN)
        self.assertEqual(list(r), [("784", "156")])
        self.assertAlmostEqual(r["784", "156"][0], 55494.23)
        self.assertEqual(r["784", "156"][1:3], [55494, 0.23])
        r = build_api.with_china(USA, EVEN)
        self.assertEqual(list(r), [("842", "156")])   # trade between Hong Kong and mainland China drops out
        self.assertAlmostEqual(r["842", "156"][0], 80 + 60)

    def test_stories(self):
        side = lambda rows, v: {(str(ex), str(rc)): (t, u) for w, ex, rc, t, u, e in rows if w == v}
        self.assertAlmostEqual(build_stories.with_china(side(UAE, 0), side(UAE, 1), 0)["784", "156"][0], 55494.23)
        self.assertEqual(list(build_stories.with_china(side(USA, 0), side(USA, 1), 0)), [("842", "156")])

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_data_explorer(self):
        s = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        code = s[s.index("// One route from its two reports"):s.index("// each stream's rows with its resolved ones")]
        row = lambda rows, v: {"v": v, "ex": str(rows[0][1]), "rc": "156", "t": sum(r[3] for r in rows if r[0] == v and r[1] != 344),
                               "usd": sum(r[4] for r in rows if r[0] == v and r[1] != 344), "est": 0, "mf": 0,
                               "pa": [{"ex": str(r[1]), "rc": str(r[2]), "t": r[3], "usd": r[4], "est": 0, "mf": 0} for r in rows if r[0] == v and r[1] != 344]}
        js = """const d3={sum:(a,f)=>a.reduce((s,x)=>s+f(x),0),max:(a,f)=>Math.max(...a.map(f))},S={resolve:"rel"},HFR={},relW=()=>.5,rkOf=r=>r.ex+r.rc;
        %s
        const out=[%s].map(rows=>{const a=pairUp(rows).map(r=>r.t);const half=pairUp(rows.map(r=>({...r,t:r.t/2}))).map(r=>r.t);return [a,half]});
        S.resolve="max";out.push(pairUp(%s).map(r=>r.t));console.log(JSON.stringify(out))""" % (
            code, ",".join(json.dumps([row(R, 0), row(R, 1)]) for R in (UAE, USA)), json.dumps([row(USA, 0), row(USA, 1)]))
        got = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got, [[[55494.23], [27747.12]], [[140], [70]], [180]])   # half: some polymers unticked

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_filed_and_filled_in_reports_make_one_route(self):
        # Japan to China incl. Hong Kong, 2023, importers: Hong Kong filed its report, mainland China's was filled in. The
        # map drew two lines on top of each other and its pop-up gave one of the two (ChatGPT's audit, G68, 31 Dec 2026).
        s = (ROOT / "site" / "explorer.html").read_text(encoding="utf-8")
        cut = lambda a, b: s[s.index(a):s.index(b, s.index(a))]
        js = """const rkOf=r=>+r.ex*4096+ +r.rc,S={scrap:true};
        %s
        const row=o=>({v:1,ex:"392",rc:"156",mt:0,it:0,ic:0,icu:0,mc:0,si:0,sh:0,et:0,ec:0,est:0,sest:0,...o});
        const filed=()=>row({t:2371.22,usd:765304,pt:[1,2],pu:[3,4],basis:"importer report"}),
          filled=()=>row({t:2329.47,usd:2173650,it:2329.47,ic:2329.47,icu:2173650,si:2329.47,sh:2,imp:1,pt:[10,20],pu:[30,40],basis:"imputed, from partner reports"});
        const a=oneRow([filed(),row({v:0,t:5,usd:1}),filled(),row({ex:"410",t:7,usd:1})]),b=oneRow([filled()])[0];
        console.log(JSON.stringify([a.length,a[0].t,a[0].usd,a[0].it,a[0].pt,a[0].pu,a[0].imp,impTxt(a[0]),impTxt(a[1]),impTxt(b),impTxt({...b,t:b.t+5})]))""" % (
            cut("const pcR=", "const ylShare") + cut("const IMPHOW=", "const impRows") + cut("const IMPBIT=", "const EST=") +
            cut("function oneRow", "let BWORLD") + cut("const impTxt=", "// a route's weight note"))
        js = js.replace("toFixed(1):d3.format(\",.0f\")(x)", "toFixed(1):x.toFixed(0)")
        got = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got[0], 3)
        self.assertAlmostEqual(got[1], 4700.69)
        self.assertEqual(got[2:6], [2938954, 2329.47, [11, 22], [33, 44]])
        self.assertEqual(got[6:], [0, "50%, from partner reports", "", "from partner reports", "over 99%, from partner reports"])
        self.assertIn("const rows=oneRow(", s)

    @unittest.skipUnless(shutil.which("node"), "needs Node")
    def test_time_series(self):
        s = (ROOT / "site" / "timeseries.js").read_text(encoding="utf-8")
        cut = lambda a, b: s[s.index(a):s.index(b, s.index(a))]
        code = cut("function hkMerge", "function hkApply") + cut("function resolvedArr", "// ---------- materials")
        flat = lambda rows, v: [x for r in rows if r[0] == v for x in ({784: 0, 842: 1, 156: 2, 344: 3}[r[1]], {156: 2, 344: 3}[r[2]], r[3], r[4])]
        js = """const S={res:"rel"},REL={scores:{},median:{}},D={years:[2023],codes:["784","842","156","344"],mats:{}};const highMap=()=>({});
        %s
        const P=()=>[new Map([[2,.5]])];console.log(JSON.stringify([%s].map(F0=>{D.mats.k={F0,P0:[P(),P()],hk:[3,2],R:{},RM:{}};
          return [[...resolvedArr("k",0)],[...D.mats.k.RM.rel0]]})))""" % (
            code, ",".join(json.dumps([[flat(R, 0)], [flat(R, 1)]]) for R in (UAE, USA)))
        got = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(got[0], [[0, 2, 55494.23, 557], [0]])
        self.assertEqual(got[1], [[1, 2, 140, 14], [15]])   # modelled: half of China's own report of 60 t, at half weight


class MultiYearSum(unittest.TestCase):
    def test_sum_over_years(self):
        year = {"countries": CS, "schemes": {}, "routes": ROUTES, "hidden": {}}
        check = {"years": [2014, 2015], "agg": "sum", "measure": {"from": "*", "to": "*"}}
        x, m, lg = v.ours(check, {2014: year, 2015: year})
        self.assertEqual((x, m), (390, 220))


if __name__ == "__main__":
    unittest.main()
