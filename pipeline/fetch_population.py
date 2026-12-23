"""Population of every economy, for sizing economies in Reporting coverage.

    python pipeline/fetch_population.py [--dir FOLDER]

Source: United Nations, World Population Prospects 2024 (CC BY 3.0 IGO): total population on
1 July, estimates to 2023 and the medium projection after that. The UN's update files replace
the first release for the economies they hold (Togo, January 2026). Writes
pipeline/reference/population.json, {"years": [...], "population": {ISO3: [people, ...]}}.
Run it again when the UN publishes a new edition, or when LAST is reached. --dir reads files
already downloaded, under the names in FILES.
"""
import argparse
import csv
import gzip
import io
import json
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

REF = Path(__file__).resolve().parent / "reference"
BASE = "https://population.un.org/wpp/assets/Excel%20Files/1_Indicator%20(Standard)/"
FILES = ["CSV_FILES/WPP2024_Demographic_Indicators_Medium.csv.gz", "WPP2024_CSV_files_update.zip"]
FIRST, LAST = 2008, 2035


def tables(name, blob):
    """The Demographic Indicators tables in a .csv.gz or .zip, as text."""
    if name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            for n in z.namelist():
                if "Demographic_Indicators_Medium" in n and n.endswith((".csv", ".csv.gz")):
                    b = z.read(n)
                    yield (gzip.decompress(b) if n.endswith(".gz") else b).decode("utf-8-sig")
    else:
        yield gzip.decompress(blob).decode("utf-8-sig")


def people(text):
    """{ISO3: {year: people}} from one table: Medium variant, countries and areas only."""
    out = {}
    for r in csv.DictReader(io.StringIO(text)):
        iso, y = r.get("ISO3_code"), int(float(r["Time"] or 0))
        if iso and FIRST <= y <= LAST and r["TPopulation1July"]:
            out.setdefault(iso, {})[y] = round(float(r["TPopulation1July"]) * 1000)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path)
    a = ap.parse_args()
    pop = {}
    for f in FILES:
        if a.dir:
            blob = (a.dir / Path(f).name).read_bytes()
        else:
            with urllib.request.urlopen(BASE + f, timeout=300) as r:
                blob = r.read()
        for text in tables(f, blob):
            for iso, ys in people(text).items():
                pop.setdefault(iso, {}).update(ys)
    years = list(range(FIRST, LAST + 1))
    short = [iso for iso, ys in pop.items() if len(ys) != len(years)]
    if len(pop) < 230 or short:
        raise SystemExit(f"{len(pop)} economies, incomplete: {short[:10]}")
    out = {"source": "United Nations, Department of Economic and Social Affairs, Population Division (2024). "
                     "World Population Prospects 2024.",
           "url": "https://population.un.org/wpp/", "licence": "CC BY 3.0 IGO", "retrieved": date.today().isoformat(),
           "note": "People on 1 July. Estimates to 2023, medium projection from 2024.",
           "years": years, "population": {k: [pop[k][y] for y in years] for k in sorted(pop)}}
    (REF / "population.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(pop)} economies, {years[0]} to {years[-1]}")


if __name__ == "__main__":
    main()
