"""Data downloads (site/download.js): every CSV opens with the same '#' notes block and column guide, uses code names
for columns, keeps accuracy without float noise and opens in Excel with accents intact; every Excel file has plain
column names, 1,000 separators and a Notes sheet; file names follow globalwastetrade_<parts>.<ext>."""
import csv
import io
import json
import shutil
import subprocess
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"

SPEC = {
    "name": ["Plastics", "top 60 routes", "world", "2023", "resolved"],
    "title": "Plastics traded between countries: the 2 largest routes, 2023",
    "eachRow": "One route", "materials": "Plastic scrap (HS 3915).", "reporter": "Resolved reports",
    "filters": "Hong Kong trade counted with mainland China", "years": "2023", "source": "UN Comtrade",
    "link": "https://globalwastetrade.org/explorer.html",
    "cols": [["ex", "Exporter", "text", "exporter"], ["t", "Net weight (tonnes)", "t"], ["usd", "Value (US$)", "usd"],
             ["r", "Mirror ratio", "ratio"], ["s", "Share (%)", "share"], ["n", "Count", "int"]],
    "rows": [{"ex": "Côte d'Ivoire", "t": 41318.159999999996, "usd": 21610698.4, "r": 1.0289455, "s": 0.2724, "n": 3},
             {"ex": "Curaçao, \"test\"", "t": 0.0012345, "usd": 0, "r": None, "s": "", "n": 0}],
}

RUN = """global.window={};global.location={href:'https://globalwastetrade.org/x.html'};
global.fetch=async()=>({ok:true,json:async()=>JSON.parse(require('fs').readFileSync(process.argv[1]+'/content/downloads.json','utf8'))});
require(process.argv[1]+'/download.js');
(async()=>{const S=JSON.parse(require('fs').readFileSync(0,'utf8'));const out={};
for(const f of ['csv','json','xlsx']){const [n,d]=await window.GWTDown.make(S,f);
  out[f]={name:n,data:typeof d==='string'?d:Buffer.from(await d.arrayBuffer()).toString('base64')}}
process.stdout.write(JSON.stringify(out))})();"""


def build():
    node = shutil.which("node")
    if not node:
        raise unittest.SkipTest("node not installed")
    r = subprocess.run([node, "-e", RUN, str(SITE)], input=json.dumps(SPEC), capture_output=True, text=True,
                       encoding="utf-8", check=True)
    return json.loads(r.stdout)


class Downloads(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = build()

    def test_file_names(self):
        for f in ("csv", "json", "xlsx"):
            self.assertEqual(self.out[f]["name"], f"globalwastetrade_plastics_top-60-routes_world_2023_resolved.{f}")

    def test_csv_notes_then_code_names(self):
        text = self.out["csv"]["data"]
        self.assertTrue(text.startswith("﻿# Title,"), "BOM, then the notes block")
        lines = text.lstrip("﻿").splitlines()
        notes = [next(csv.reader([l]))[0][2:] for l in lines if l.startswith("# ") and not l.startswith("# Column:")]
        self.assertEqual(notes, ["Title", "Each row", "Materials", "Reporter type", "Units", "Filters", "Years", "Rows",
                                 "Source", "Cite as", "This view"])
        self.assertIn("Licence: CC BY 4.0", text)
        guide = [l for l in lines if l.startswith("# Column: ")]
        self.assertEqual(len(guide), len(SPEC["cols"]))
        self.assertTrue(guide[1].startswith("# Column: net_weight_t,"), guide[1])
        data = list(csv.reader(io.StringIO("\n".join(l for l in lines if not l.startswith("#")).strip())))
        self.assertEqual(data[0], ["exporter", "net_weight_t", "value_usd", "mirror_ratio", "share_pct", "count"])
        self.assertEqual(data[1], ["Côte d'Ivoire", "41318.16", "21610698", "1.029", "27.24", "3"])
        self.assertEqual(data[2], ['Curaçao, "test"', "0.0012", "0", "", "", "0"])

    def test_pandas_reads_it(self):
        try:
            import pandas as pd
        except ImportError:
            self.skipTest("pandas not installed")
        df = pd.read_csv(io.StringIO(self.out["csv"]["data"].lstrip("﻿")), comment="#")
        self.assertEqual(list(df.columns)[:2], ["exporter", "net_weight_t"])
        self.assertEqual(len(df), 2)

    def test_json(self):
        j = json.loads(self.out["json"]["data"])
        self.assertEqual(j["notes"]["title"], SPEC["title"])
        self.assertEqual([c["key"] for c in j["columns"]][:3], ["exporter", "net_weight_t", "value_usd"])
        self.assertTrue(j["columns"][1]["meaning"])
        self.assertEqual(j["rows"][1]["mirror_ratio"], None)

    def test_excel(self):
        import base64
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(self.out["xlsx"]["data"])))
        self.assertIsNone(z.testzip())
        self.assertIn("xl/worksheets/sheet2.xml", z.namelist())
        try:
            import openpyxl
        except ImportError:
            self.skipTest("openpyxl not installed")
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            wb = openpyxl.load_workbook(io.BytesIO(base64.b64decode(self.out["xlsx"]["data"])))
        self.assertEqual(wb.sheetnames, ["Data", "Notes"])
        ws = wb["Data"]
        self.assertEqual(ws["A1"].value, SPEC["title"])
        self.assertEqual([c.value for c in ws[3]], [c[1] for c in SPEC["cols"]])
        b = ws["B4"]
        self.assertAlmostEqual(b.value, 41318.159999999996)  # full accuracy kept
        self.assertEqual(b.number_format, "#,##0")  # shown as a whole number with 1,000 separators
        self.assertEqual(ws["D4"].number_format, "0.00")
        self.assertEqual(ws["B5"].number_format, "0.0###")  # small values are not shown as 0
        notes = {r[0].value: r[1].value for r in wb["Notes"].iter_rows(min_row=3) if r[0].value}
        self.assertIn("Cite as", notes)
        self.assertTrue(notes["Net weight (tonnes)"])

    def test_every_page_loads_download_js_after_share_js(self):
        for page in ("explorer", "trends", "overview", "plastics", "tyres", "ewaste", "textiles", "validation"):
            html = (SITE / f"{page}.html").read_text(encoding="utf-8")
            self.assertLess(html.find('src="share.js'), html.find('src="download.js'), page)


if __name__ == "__main__":
    unittest.main()
