"""Make the files and the text for the dataset's Zenodo record, from site/data.

    python pipeline/build_zenodo.py <folder>

Writes into <folder>:
  files/        what to upload: the data API's CSV files (routes, imputed routes and country totals zipped), README.md
                and CITATION.cff
  record.md     the title, description, keywords and other fields to paste into the Zenodo form

Run it again just before a release, so the record holds that day's data. Nothing is uploaded: Ed publishes the record.
"""
import json
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

import build_api as api

ZIPS = {"routes": "routes.zip", "imputed": "imputed_routes.zip", "country-totals": "country_totals.zip"}
PLAIN = ["totals.csv", "streams.csv", "shares.csv", "countries.csv", "dictionary.csv"]


def description(ix, groups, date):
    y = ix["years"]
    st = ix["year_status"]
    part = [k for k, v in st.items() if v != "reported"]
    return f"""The Global Waste Trade Data Observatory dataset gives the international trade in waste by exporter, importer, waste stream and year, {y[0]} to {y[-1]}, in tonnes (net weight) and US$ (free on board).

It covers {len(groups)} material groups: {", ".join(groups[:-1])} and {groups[-1]}.

Each trade route has three values in separate columns: the exporter's report, the importer's report and a resolved quantity. The resolved quantity is a weighted mean of the two reports. The report of the country whose reports agree more closely with its partners' reports has the larger weight. Where only one country reported, that report is used. Exporters' and importers' reports describe the same trade, so they should never be added together.

The records come from UN Comtrade, with national statistics added for recent months. Records with no weight, or with a price per tonne far from the median, were corrected or reviewed, and are listed at https://globalwastetrade.org/validation.html. Missing reports were imputed from partners' reports or from trends, and the imputed routes are in their own file. {" and ".join(part)} {"were" if len(part) > 1 else "was"} built in part from monthly returns, because annual returns were not complete when the dataset was last updated ({date}).

Methods and sources: https://globalwastetrade.org/methods.html. Data derived from UN Comtrade should also carry 'Source: UN Comtrade'."""


def main(folder):
    out = Path(folder)
    files = out / "files"
    if files.exists():
        shutil.rmtree(files)
    files.mkdir(parents=True)
    man = json.loads((api.SITE_DATA / "manifest.json").read_text(encoding="utf-8"))
    date = man["updated"]
    with tempfile.TemporaryDirectory() as t:
        src = Path(t)
        api.main(out=src)
        ix = json.loads((src / "index.json").read_text(encoding="utf-8"))
        for f in PLAIN:
            shutil.copy(src / f, files / f)
        for d, name in ZIPS.items():
            with zipfile.ZipFile(files / name, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                for p in sorted((src / d).rglob("*.csv")):
                    z.write(p, p.relative_to(src).as_posix())
    shutil.copy(api.ROOT / "CITATION.cff", files / "CITATION.cff")
    low = lambda g: {"ewaste": "e-waste", "hazardous": "hazardous waste", "organic": "animal and organic waste"}.get(g["group"], g["name"].lower())
    text = description(ix, [low(g) for g in ix["groups"]], date)
    (files / "README.md").write_text(f"""# Global Waste Trade Data Observatory: international waste trade data

Data last updated: {date}. Licence: CC BY 4.0. Website: https://globalwastetrade.org

{text}

## Files

| File | Each row |
|---|---|
| `totals.csv` | World total for one waste stream in one year |
| `country_totals.zip` | One country's exports and imports of one material group in one year; one CSV for each group |
| `routes.zip` | One exporter, importer, waste stream and year; one CSV for each group and year |
| `imputed_routes.zip` | One imputed route, with the method used; one CSV for each group and year |
| `streams.csv` | One waste stream, with its material group and HS codes |
| `shares.csv` | Percentage of a material embedded in another group's waste stream, with its source |
| `countries.csv` | One country, with its region and its World Bank income group each year |
| `dictionary.csv` | One column name, with its meaning and unit |

## Rules for use

""" + "\n".join("- " + r for r in ix["rules"]) + f"""

## Cite as

Cook, E. (2026) *Global Waste Trade Data Observatory: international waste trade data* [Data set]. Zenodo. DOI: see the Zenodo record.
""", encoding="utf-8")
    (out / "record.md").write_text(f"""# Fields for the Zenodo form

**Resource type:** Dataset

**Title:** Global Waste Trade Data Observatory: international waste trade data

**Publication date:** the day you publish

**Creators:** Cook, Ed. ORCID 0000-0003-3902-7705

**Description:**

{text}

**Licence:** Creative Commons Attribution 4.0 International

**Keywords:** waste trade; plastic waste; scrap metal; recovered paper; used clothing; e-waste; hazardous waste; UN Comtrade; Basel Convention; circular economy

**Languages:** English

**Dates:** Collected, {ix["years"][0]}/{ix["years"][-1]}

**Version:** {date}

**Publisher:** Zenodo

**Related works:** Is described by, https://globalwastetrade.org/methods.html (URL). Is supplemented by, https://github.com/edredcook/globalwastetrade (URL, Software)
""", encoding="utf-8")
    size = sum(p.stat().st_size for p in files.iterdir()) / 1e6
    print(f"{len(list(files.iterdir()))} files, {size:.1f} MB, in {files}; form text in {out / 'record.md'}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Give the folder to write to")
    main(sys.argv[1])
