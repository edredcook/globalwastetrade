"""National export lines that separate packaging-type scrap, by partner and year.

    python pipeline/fetch_packaging_lines.py [first_year] [last_year]

Writes pipeline/reference/packaging_lines.json:
  {"lines": {line: {"country", "code", "name"}},
   "data": {line: {year: {partner ISO3: tonnes}}}}

  us_pet  US Census, Schedule B 3915.90.0010 'Of polyethylene terephthalate (PET) plastics'
  us_ubc  US Census, Schedule B 7602.00.0035 'Recyclable used beverage containers'
  jp_pet  Japan Customs (e-Stat), statistical codes 3915.90-110 and 3915.90-190 (PET)

Exports only, from each country's own customs report, summed over the calendar months.
Needs CENSUS_API_KEY and ESTAT_APP_ID (both hosts are blocked from the cloud sandbox,
so this runs in GitHub Actions).
"""
import json
import os
import sys
import unicodedata
import urllib.parse
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_national as fn  # noqa: E402

OUT = Path(__file__).resolve().parent / "reference" / "packaging_lines.json"
LINES = {
    "us_pet": {"country": "USA", "code": "3915.90.0010", "name": "PET scrap (Schedule B 3915.90.0010)"},
    "us_ubc": {"country": "USA", "code": "7602.00.0035", "name": "Used beverage cans (Schedule B 7602.00.0035)"},
    "jp_pet": {"country": "JPN", "code": "3915.90-110, -190", "name": "PET scrap (Japan 3915.90-110 and -190)"},
}
US_CODES = {"us_pet": "3915900010", "us_ubc": "7602000035"}
JP_PREFIX = ("391590110", "391590190")


def us_month(month, key, data):
    for line, code in US_CODES.items():
        params = {"get": "CTY_CODE,CTY_NAME,E_COMMODITY,ALL_VAL_MO,QTY_1_MO,UNIT_QY1",
                  "COMM_LVL": "HS10", "E_COMMODITY": code, "time": month, "key": key}
        body = fn.get(f"{fn.CENSUS}/exports/hs?" + urllib.parse.urlencode(params, safe=","), raw=True)
        if not body.strip():
            continue
        res = json.loads(body)
        ix = {c: i for i, c in enumerate(res[0])}
        for r in res[1:]:
            cty, name = r[ix["CTY_CODE"]], r[ix["CTY_NAME"]]
            if not cty.isdigit() or cty.startswith("0"):
                continue
            kg = float(r[ix["QTY_1_MO"]] or 0) * {"KG": 1, "T": 1000}.get(r[ix["UNIT_QY1"]], 0)
            if kg:
                data[line][month[:4]][fn.iso3_from_name(name) or name] += kg / 1000


def jp_year(year, app, data):
    # The year's table is listed under one of its months, not always January: try each, latest first
    table = None
    for m in range(12, 0, -1):
        table = fn.estat_table_ids(app, f"{year}-{m:02d}").get("X")
        if table:
            break
    if not table:
        raise RuntimeError(f"e-Stat: no export table for {year}")
    meta = fn.get(fn.ESTAT + "/getMetaInfo?" + urllib.parse.urlencode({"appId": app, "statsDataId": table, "lang": "E"}))
    classes = {o["@id"]: fn._list(o.get("CLASS")) for o in
               fn._list(meta["GET_META_INFO"]["METADATA_INF"]["CLASS_INF"]["CLASS_OBJ"])}
    goods = [c["@code"] for c in classes["cat01"] if c["@code"].startswith(JP_PREFIX)]
    areas = {c["@code"]: c["@name"] for c in classes["area"]}
    qcols, ucols = {}, {}
    for c in classes["cat02"]:
        n = c["@name"].lower()
        for i, mon in enumerate(fn.MONTHS):
            if mon in n and n.startswith("quantity1"):
                qcols[c["@code"]] = "q"
            elif mon in n and n.startswith("quantity2"):
                qcols[c["@code"]] = "q2"
        if n == "unit1":
            ucols[c["@code"]] = "u"
        elif n == "unit2":
            ucols[c["@code"]] = "u2"
    print(f"e-Stat {year} {table}: goods {goods}; quantity columns",
          [c["@name"] for c in classes["cat02"] if c["@code"] in qcols])
    if not goods:
        raise RuntimeError(f"e-Stat {year}: no PET lines in {[c['@code'] for c in classes['cat01'] if c['@code'].startswith('3915')]}")
    cells = defaultdict(dict)
    start = 1
    while start:
        res = fn.get(fn.ESTAT + "/getStatsData?" + urllib.parse.urlencode(
            {"appId": app, "statsDataId": table, "lang": "E", "cdCat01": ",".join(goods),
             "cdCat02": ",".join(list(qcols) + list(ucols)), "startPosition": start, "limit": 100000}))
        d = res["GET_STATS_DATA"]["STATISTICAL_DATA"]
        for v in fn._list(d.get("DATA_INF", {}).get("VALUE")):
            cells[(v["@cat01"], v["@area"])][v["@cat02"]] = v.get("$")
        start = (d.get("RESULT_INF") or {}).get("NEXT_KEY")
    for (good, area), c in cells.items():
        units = {ucols[k]: unicodedata.normalize("NFKC", str(x or "")).strip().upper() for k, x in c.items() if k in ucols}
        for which, uk in (("q", "u"), ("q2", "u2")):
            f = {"KG": 1, "MT": 1000, "TNE": 1000}.get(units.get(uk), 0)
            if not f:
                continue
            kg = 0.0
            for k, x in c.items():
                if qcols.get(k) == which:
                    try:
                        kg += float(x) * f
                    except (TypeError, ValueError):
                        pass
            if kg:
                name = areas.get(area, area)
                data["jp_pet"][str(year)][fn.iso3_from_name(name) or name] += kg / 1000
            break


def main():
    y0 = int(sys.argv[1]) if len(sys.argv) > 1 else 2019
    y1 = int(sys.argv[2]) if len(sys.argv) > 2 else 2025
    data = {k: defaultdict(lambda: defaultdict(float)) for k in LINES}
    errors = []
    key, app = os.environ.get("CENSUS_API_KEY"), os.environ.get("ESTAT_APP_ID")
    for y in range(y0, y1 + 1):
        if key:
            for m in range(1, 13):
                try:
                    us_month(f"{y}-{m:02d}", key, data)
                except Exception as e:  # noqa: BLE001
                    errors.append(f"US {y}-{m:02d}: {e}")
        if app:
            try:
                jp_year(y, app, data)
            except Exception as e:  # noqa: BLE001
                errors.append(f"Japan {y}: {e}")
    out = {"lines": LINES, "errors": errors,
           "data": {k: {y: {p: round(t, 1) for p, t in sorted(v.items())} for y, v in sorted(d.items())} for k, d in data.items()}}
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    for k, d in out["data"].items():
        print(k, {y: round(sum(v.values())) for y, v in d.items()})
    print(len(errors), "errors", errors[:5])


if __name__ == "__main__":
    main()
