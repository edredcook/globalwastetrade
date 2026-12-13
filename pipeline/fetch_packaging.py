"""Packaging waste sent abroad for recycling, from official packaging statistics.

Eurostat env_waspac (packaging waste by waste management operation) reports, for each country,
material and year, the packaging waste recycled in the country itself, in other EU Member States
and outside the EU, in tonnes. Those are the only destination groups it gives; no countries.

    python pipeline/fetch_packaging.py            # writes pipeline/reference/packaging_eurostat.json

The output keeps tonnes only, for the operations and materials the packaging count uses:
    {"source": ..., "downloaded": ..., "data": {"<ISO3>": {"<material>": {"<year>": {"<op>": t}}}}}
"""
import datetime
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_national import parse_jsonstat  # noqa: E402

API = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/env_waspac"
OUT = Path(__file__).resolve().parent / "reference" / "packaging_eurostat.json"

# Eurostat waste codes -> our material names (other codes are kept under their own code)
MATERIALS = {
    "W1501": "all",
    "W150101": "paper",
    "W150102": "plastic",
    "W150103": "wood",
    "W150104": "metal",
    "W15010401": "aluminium",
    "W15010402": "steel",
    "W150107": "glass",
}
OPERATIONS = {"GEN": "generated", "RCY": "recycled", "RCY_NAT": "in_country",
              "RCY_EU_FOR": "other_eu", "RCY_NEU": "outside_eu"}

# Eurostat's two-letter codes -> ISO3 (Greece is EL at Eurostat, the UK is UK)
ISO2_FIX = {"EL": "GR", "UK": "GB"}


_ISO2 = json.loads((Path(__file__).resolve().parent / "reference" / "national_codes.json")
                   .read_text(encoding="utf-8"))["iso2"]
BASE_DIMS = {"freq", "unit", "geo", "waste", "wst_oper", "time"}


def iso3(code):
    if code == "EU27_2020":
        return "EU27"
    if not code or len(code) != 2:
        return None
    return _ISO2.get(ISO2_FIX.get(code, code))


def fetch():
    params = [("format", "JSON"), ("lang", "en"), ("unit", "T")]
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "globalwastetrade-pipeline"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)


def compact(js):
    out = {}
    for cell, v in parse_jsonstat(js):
        geo = iso3(cell.get("geo"))
        mat = MATERIALS.get(cell.get("waste"), cell.get("waste"))
        op = OPERATIONS.get(cell.get("wst_oper"))
        if not geo or not mat or not op or v is None:
            continue
        extra = [f"{d}={cell[d]}" for d in cell if d not in BASE_DIMS]
        if extra:  # any further dimension (such as a calculation method) stays in the key
            op = op + "|" + "|".join(extra)
        year = str(cell.get("time"))
        out.setdefault(geo, {}).setdefault(mat, {}).setdefault(year, {})[op] = round(float(v), 1)
    return out


def main():
    js = fetch()
    data = compact(js)
    if len(data) < 25:  # a partial download: keep the last good copy
        raise SystemExit(f"env_waspac: only {len(data)} countries, not written")
    doc = {"source": "Eurostat, Packaging waste by waste management operations (env_waspac), tonnes; "
                     "https://ec.europa.eu/eurostat/databrowser/view/env_waspac/default/table",
           "updated": js.get("updated"),
           "downloaded": datetime.date.today().isoformat(),
           "materials": MATERIALS, "operations": OPERATIONS,
           "waste_labels": js["dimension"]["waste"]["category"].get("label", {}),
           "data": data}
    OUT.write_text(json.dumps(doc, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    print(f"{len(data)} countries written to {OUT}")


if __name__ == "__main__":
    main()
