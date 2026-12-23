"""UK packaging exported for overseas reprocessing, from the National Packaging Waste Database.

    python pipeline/fetch_npwd.py [first_year]

Writes pipeline/reference/packaging_uk.json:
  exported_t        net tonnes exported by accredited exporters, by material and calendar year
                    (the 'Exporter' rows of each year's monthly split file; quarterly files'
                    Table 1 'Waste Exported for Overseas Reprocessing' summed where a year has no
                    monthly split)
  gross_exported_t  gross tonnes exported (Table 2 'Gross Exported' totals of the quarterly
                    files): the shipped weight before the agreed protocols take out non-packaging
                    and contamination

NPWD answers HTTP 429 when files are fetched quickly, so each download waits 20 seconds.
The site is blocked from the cloud sandbox: run this in GitHub Actions. Needs xlrd and openpyxl.
"""
import datetime
import html
import io
import json
import re
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent / "reference" / "packaging_uk.json"
PAGE = "https://npwd.environment-agency.gov.uk/public/PublicSummaryData.aspx"
SOURCE = ("Environment Agency, National Packaging Waste Database, public summary data (accredited "
          "exporters, tonnes); " + PAGE)
# NPWD row names -> our materials
MAT = {"plastic": "plastic", "paper/board": "paper", "paper": "paper", "glass re-melt": "glass",
       "aluminium": "aluminium", "steel": "steel"}
GROSS = {"total paper": "paper", "total plastic": "plastic", "total aluminium": "aluminium",
         "total steel": "steel", "total glass": "glass_all"}


def get(url, tries=6):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "globalwastetrade-pipeline"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read(), r.headers.get("Content-Disposition") or ""
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == tries - 1:
                raise
            time.sleep(60 * (i + 1))


def links(page):
    """(year, label, url) for the quarterly and monthly split files, year taken from the
    section heading ('2021 Q1, Q2, Q3 & Q4 ...') above each link."""
    flat = re.sub(r"\s+", " ", page)
    out = []
    for m in re.finditer(r'href=["\']([^"\']*FileDownload\.ashx\?FileId=[^"\']+)["\'][^>]*>(.*?)</a>', flat, re.I):
        label = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        ctx = re.sub(r"<[^>]+>", " ", flat[max(0, m.start() - 3000):m.start()])
        heads = re.findall(r"(20[012]\d)\s*(?:Q1|Obligation|Quarter)", ctx)
        if not heads or not label.lower().startswith(("quarter", "2010, 2011")):
            continue
        url = html.unescape(m.group(1))
        if not url.startswith("http"):
            url = "https://npwd.environment-agency.gov.uk/" + url.lstrip("/")
        out.append((int(heads[-1]), label, url))
    return out


def sheets(body, name):
    """[(sheet title, rows)] for an xls or xlsx file."""
    if name.lower().endswith(".xlsx") or body[:2] == b"PK":
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
        return [(ws.title, [list(r) for r in ws.iter_rows(values_only=True)]) for ws in wb.worksheets]
    import xlrd
    wb = xlrd.open_workbook(file_contents=body)
    return [(sh.name, [sh.row_values(i) for i in range(sh.nrows)]) for sh in wb.sheets()]


def num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def monthly_split(tables):
    """{year: {material: net tonnes exported}} from a monthly split file."""
    out = defaultdict(dict)
    for title, rows in tables:
        year = None
        for r in rows[:3]:
            for c in r:
                if isinstance(c, (datetime.date, datetime.datetime)):
                    year = c.year
                    break
            if year:
                break
        if not year:
            m = re.search(r"(20[012]\d)", title)
            year = int(m.group(1)) if m else None
        if not year:
            continue
        for r in rows:
            cells = [c for c in r if c not in (None, "")]
            if len(cells) < 3 or not isinstance(cells[0], str):
                continue
            label = cells[0].strip().lower()
            kind = cells[1].strip().lower() if isinstance(cells[1], str) else ""
            exporter = kind == "exporter" or re.search(r"\bexp\.?$", label)
            if not exporter or "rep" in kind:
                continue
            base = re.sub(r"\s*exp\.?$", "", label).strip()
            mat = MAT.get(base)
            vals = [c for c in cells if num(c)]
            if mat and vals:
                out[year][mat] = round(vals[-1])
    return out


def quarterly(tables):
    """({material: net exported}, {material: gross exported}) from one quarterly summary."""
    net, gross = {}, {}
    for _, rows in tables:
        col = None
        for r in rows:
            texts = [str(c).strip().lower() if c is not None else "" for c in r]
            if any(t.startswith("waste exported for overseas") for t in texts):
                col = [i for i, t in enumerate(texts) if t.startswith("waste exported for overseas")][0]
                continue
            first = next((t for t in texts if t), "")
            if col is not None and first in MAT and len(r) > col and num(r[col]):
                net.setdefault(MAT[first], round(r[col]))
            g = next((t for t in texts if t.startswith("total ")), None)
            if g in GROSS:
                vals = [c for c in r if num(c)]
                if len(vals) >= 6:
                    gross.setdefault(GROSS[g], round(vals[1]))
    return net, gross


def main():
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 2010
    page = get(PAGE)[0].decode("utf-8", "replace")
    split = defaultdict(dict)
    qnet, qgross = defaultdict(lambda: defaultdict(dict)), defaultdict(lambda: defaultdict(dict))
    log = []
    for year, label, url in links(page):
        if year < first:
            continue
        time.sleep(20)
        try:
            body, disp = get(url)
        except Exception as e:  # noqa: BLE001
            log.append(f"{year} {label}: {e}")
            continue
        name = (re.findall(r'filename="?([^";]+)', disp) or ["file.xls"])[0]
        try:
            tables = sheets(body, name)
        except Exception as e:  # noqa: BLE001
            log.append(f"{year} {label} {name}: unreadable ({e})")
            continue
        if "," in label or "&" in label:
            for y, mats in monthly_split(tables).items():
                split[y].update(mats)
            log.append(f"{year} {label} {name}: monthly split")
        else:
            q = re.search(r"(\d)", label).group(1)
            n, g = quarterly(tables)
            for mat, t in n.items():
                qnet[year][mat][q] = t
            for mat, t in g.items():
                qgross[year][mat][q] = t
            log.append(f"{year} Q{q} {name}: net {n} gross {g}")
    exported, gross = defaultdict(dict), defaultdict(dict)
    for y in sorted(set(split) | set(qnet)):
        for mat in ("aluminium", "glass", "paper", "plastic", "steel"):
            if mat in split.get(y, {}):
                exported[mat][str(y)] = split[y][mat]
            elif len(qnet[y].get(mat, {})) == 4:
                exported[mat][str(y)] = sum(qnet[y][mat].values())
    for y in sorted(qgross):
        for mat, qs in qgross[y].items():
            if len(qs) == 4:
                gross[mat][str(y)] = sum(qs.values())
    doc = {"source": SOURCE,
           "note": ("exported_t: packaging exported by accredited exporters, net tonnes, calendar year, from "
                    "each year's monthly split file ('Exporter' rows), or the four quarterly summaries' "
                    "'Waste Exported for Overseas Reprocessing'. Glass is 'Glass Re-melt' only: 'Glass "
                    "Other' is not split between exporters and reprocessors. gross_exported_t: the "
                    "quarterly summaries' Table 2 'Gross Exported' totals (glass_all = all glass). "
                    "No destination is published."),
           "exported_t": exported, "gross_exported_t": gross, "log": log}
    OUT.write_text(json.dumps(doc, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    for mat, ys in exported.items():
        print(mat, ys)
    print("\n".join(log))


if __name__ == "__main__":
    main()
