"""One-off: download the UK's public packaging export files so their columns can be read.

Writes packaging_sources/uk/ (files + index.json + summary.txt with each sheet's first rows).
Not part of the site build.
"""
import html
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "packaging_sources" / "uk"
NPWD = "https://npwd.environment-agency.gov.uk/public/PublicSummaryData.aspx"
EXTRA = {
    "govuk_accredited_monthly.xlsx": "https://assets.publishing.service.gov.uk/media/6b044643da1531561296bc63/23_Nov_2026_UK_Accredited_Packaging_Waste_Monthly_Aggregated_Data.xlsx",
    "daera_table1_B3011.csv": "https://www.daera-ni.gov.uk/sites/default/files/2026-06/TABLE%201%20-%20Green%20list%20waste%20B3011%20plastic%20export%20report%2001%2001%2025-30%2004%2026.CSV",
    "daera_table2_EU3011.csv": "https://www.daera-ni.gov.uk/sites/default/files/2026-06/TABLE%202%20-%20Green%20list%20waste%20EU3011%20plastic%20export%20report%2001%2001%2025-30%2004%2026.CSV",
}
UA = {"User-Agent": "Mozilla/5.0 (globalwastetrade research)"}


def get(url, tries=5):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read(), r.headers.get("Content-Disposition", ""), r.headers.get("Content-Type", "")
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == tries - 1:
                raise
            time.sleep(30 * (i + 1))


def summarise(path, lines):
    lines.append(f"===== {path.name}")
    if path.suffix.lower() in (".csv", ".txt"):
        text = path.read_bytes().decode("utf-8", "replace").splitlines()
        lines += text[:60] + [f"... {len(text)} lines"]
        return
    try:
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception as e:  # noqa: BLE001
        lines.append(f"(not a workbook: {e})")
        return
    for ws in wb.worksheets:
        lines.append(f"--- sheet {ws.title}")
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i >= 80:
                lines.append("...")
                break
            if any(c is not None for c in row):
                lines.append(" | ".join("" if c is None else str(c) for c in row))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    old = json.loads((OUT / "index.json").read_text(encoding="utf-8")) if (OUT / "index.json").exists() else []
    have = {x["url"] for x in old if x.get("file")}
    index, lines = [x for x in old if x.get("file")], []
    page = get(NPWD)[0].decode("utf-8", "replace")
    (OUT / "npwd_page.html").write_text(page, encoding="utf-8")
    # each download link with the text just before it
    for m in re.finditer(r'href=["\']([^"\']*FileDownload\.ashx\?FileId=[^"\']+)["\'][^>]*>(.*?)</a>', page, re.S | re.I):
        href, label = html.unescape(m.group(1)), re.sub(r"<[^>]+>|\s+", " ", m.group(2)).strip()
        before = re.sub(r"<[^>]+>|\s+", " ", page[max(0, m.start() - 400):m.start()])[-200:]
        heading = re.findall(r"(20[12]\d)\s+Q1, ?Q2", re.sub(r"<[^>]+>|\s+", " ", page[max(0, m.start() - 3000):m.start()]))
        years = [int(y) for y in re.findall(r"20[12]\d", before + " " + label)] or [int(y) for y in heading[-1:]]
        if not years or max(years) < 2019 or any(w in (label + before[-60:]).lower() for w in ("revenue", "obligation", "pepr", "01 january", "1 january")) or href in have or (html.unescape(href) in have):
            continue
        time.sleep(20)
        url = href if href.startswith("http") else "https://npwd.environment-agency.gov.uk/" + href.lstrip("/")
        try:
            body, disp, ctype = get(url)
        except Exception as e:  # noqa: BLE001
            index.append({"url": url, "label": label, "context": before, "error": str(e)})
            continue
        name = re.findall(r'filename="?([^";]+)', disp)
        name = re.sub(r"[^\w.\-]+", "_", name[0] if name else url.split("=")[-1] + ".bin")
        (OUT / name).write_bytes(body)
        index.append({"url": url, "label": label, "context": before, "file": name, "type": ctype})
    for name, url in {k: v for k, v in EXTRA.items() if not (OUT / k).exists()}.items():
        try:
            (OUT / name).write_bytes(get(url)[0])
            index.append({"url": url, "file": name})
        except Exception as e:  # noqa: BLE001
            index.append({"url": url, "error": str(e)})
    (OUT / "index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")
    for p in sorted(OUT.iterdir()):
        if p.name not in ("index.json", "summary.txt", "npwd_page.html"):
            summarise(p, lines)
    (OUT / "summary.txt").write_text("\n".join(lines), encoding="utf-8")
    print(len(index), "links")


if __name__ == "__main__":
    main()
