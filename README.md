# Global Waste Trade Data Observatory

Free, open data on the international trade in waste, by country, waste stream and year since 2008. This repository holds the source of [globalwastetrade.org](https://globalwastetrade.org) and the pipeline that builds its data from UN Comtrade and national statistics.

- **Materials:** 13 groups: plastics, paper and card, metals, textiles, e-waste, batteries, glass, wood, slag and ash, hazardous waste, animal and organic waste, ships for breaking and refuse-derived fuel.
- **Three views of every trade route:** exporters' reports, importers' reports, and a resolved quantity made from the two. Exporters' and importers' reports are never added together.
- **See it:** [Data Explorer](https://globalwastetrade.org/explorer.html) (map, country profiles, charts and downloads), [Overview](https://globalwastetrade.org/overview.html), [Plastics](https://globalwastetrade.org/plastics.html), [Tyres](https://globalwastetrade.org/tyres.html), [Validation](https://globalwastetrade.org/validation.html).
- **Download it:** CSV and JSON files listed in the [data API catalogue](https://globalwastetrade.org/api/v1/index.json), or ask an AI assistant with the prompt or connector on [AI data access](https://globalwastetrade.org/ai.html).
- **Cite it:** Cook, E. (2026) *Global Waste Trade Data Observatory*. Available at: https://globalwastetrade.org. Licence: CC BY 4.0.

## What's here

| Path | What it is |
|---|---|
| `site/` | The website: the Explorer (`explorer.html`, with its Time series tab in `timeseries.js`; `trends.html` forwards old Trends links there), Validation (`validation.html`, `validation.js`), AI data access (`ai.html`, `ai.js`), Methods (`methods.html`, `methods.js`) and About (`about.html`), served as is, apart from the two steps Render runs on each deploy (`pipeline/build_api.py` and `pipeline/prerender.js`). |
| `site/data/` | The data the page loads: `manifest.json` lists the years, `plastic_<year>.json` holds each year's trade records, `trends.json` and `trends_<stream>.json` the yearly totals (used by the explorer's side panel), and `flows.json` and `flows_<stream>.json` every route for every year, per view, which the Trends page filters by country, region and income group. `completeness.json` and `completeness.csv` say who reported HS 3915 exports and imports each year, and each `plastic_<year>.json` carries a `reporting` block used to hatch non-reporters on the map. `imputed_<year>.json` (and `imputed` in each flows file) holds the routes filled in for non-reporters by `pipeline/impute.py`, shown only when "Imputed" is switched on. `manifest.json` also names the `default` year (the most recent with normal coverage) and the `modelled` years. |
| `site/vendor/` | d3 7.8.5, d3-sankey 0.12.3 and topojson-client 3.1.0, kept locally. |
| `pipeline/fetch_comtrade.py` | Downloads one year of HS 3915 records from the Comtrade API, or with `--name mixed` the wastes that carry plastic amongst other materials. |
| `pipeline/build_site_data.py` | Applies the data rules, writes `site/data/` and a check report in `pipeline/reports/`. |
| `pipeline/build_site_data.py --material <group>` | Builds the other material groups (paper, metals, textiles, ewaste, glass, wood, slag, hazardous, organic, ships) from `pipeline/raw/comtrade_<material>_<year>.json` (glass to ships share one download, `comtrade_others_<year>.json`, to save Comtrade calls) into `site/data/<material>_<year>.json` (same shape as the plastic file, every stream under `hidden`), with a check report `pipeline/reports/<material>_<year>.md`. The codes of each group are in `MATERIALS` in `build_site_data.py`. Each stream counts in full in its own group; other groups add a sourced share of it (set on the page). Run the plastic build for the year first, since some streams are taken from it. |
| `pipeline/build_trends.py` | Summarises every year into the trend and flow files, for plastic waste and each mixed stream. |
| `pipeline/build_map_scale.py` | Writes `site/data/map_scale.json`, which keeps the Explorer map's line widths, markers and shading on one scale for every year. |
| `pipeline/build_flags.py` | Lists every record the cleaning changed or flagged, with the rule, review group and decision, in `site/data/flagged_records.csv`. |
| `pipeline/build_validation.py` | Compares the site's figures with published studies and official statistics listed in `pipeline/reference/validation_sources.json`, and writes `site/data/validation.json` for the Validation page (`validation.html`). Uses reported routes only, never imputed routes or modelled years. |
| `pipeline/check_hs_editions.py` | Checks every HS code the site uses against Comtrade's code list for each HS edition (HS 1992 to HS 2022) and writes `pipeline/reports/hs_editions.md`: codes in no edition, streams with no code in an edition reporters still use, and codes that overlap within one edition. The refresh workflow runs it first. |
| `pipeline/income_history.py` | Turns the World Bank's historical income classification (OGHIST.xlsx) into `pipeline/reference/income_history.json`. |
| `pipeline/reference/` | Country names, income groups (the World Bank group for each year), region schemes, and BACI 2023 figures kept only to check the Comtrade figures for plastic traded amongst other materials. |
| `pipeline/build_api.py` | Writes the public data API in `site/api/v1/` (routes, country totals and world totals as CSV, with a catalogue, data dictionary and a plain-text page per group) from `site/data`. Render runs it on every deploy, with `--llms` to fill in the 'This release' section of `site/llms.txt`; `--meta` rewrites `streams.csv` and `shares.csv` from `site/controls.js`. `site/llms.txt` points AI tools to it. |
| `pipeline/build_country_pages.py` | Writes the country pages in `site/country/` (exports and imports by year, material and partner for ten countries) and lists them in the sitemap. The monthly refresh runs it. |
| `pipeline/build_zenodo.py` | Makes the files and form text for the dataset's Zenodo record. Run by hand before a release; it uploads nothing. |
| `pipeline/prerender.js` | Writes the page text edited at /admin (`site/content/*.json`) and the Validation tables into the HTML, and the dates into the sitemap, for search engines and AI tools that do not run scripts. Render runs it on every deploy; its output is not kept here. |
| `mcp/` | The AI connector: an MCP server on Cloudflare Workers (free plan) that answers questions from AI apps using the files in `api/v1/compact/`. Live at https://globalwastetrade-mcp.globalwastetrade.workers.dev/mcp. Deployed by `.github/workflows/mcp.yml` when `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets are set. Tests: `cd mcp && node --test`. |
| `render.yaml` | Render Blueprint for hosting. |

## Data rules

- Exporter-reported and importer-reported figures are kept apart and never added together. The page can also show a resolved figure, which is one number per route.
- Each year uses the World Bank income group based on that year's GNI. Economies the World Bank left unclassified that year show as not classified.
- Wastes that carry plastic amongst other materials (worn clothing, rags, synthetic fibre, e-waste, municipal waste, paper) come from Comtrade with the same rules, code by code, and keep exporters' and importers' figures apart. E-waste codes (HS 8549) start in 2022.
- Comtrade's HS data are as reported, so one year mixes HS editions (in 2023, 26 reporters were still on HS 2017 or earlier). Each stream lists the code of every edition in use since 2008, where an older edition has a code for the same waste; a reporter files a year in one edition, so nothing is counted twice. Each check report lists the editions reporters used, and the importers that value imports FOB rather than CIF.
- Importers' values are put on an FOB basis, like exporters': a record that gives both CIF and FOB takes its own FOB value; a CIF record is divided by the median CIF/FOB ratio, that year and code, of the importers that report both (ratios outside 1 to 2 are not used; at least five importers are needed, else every code of the download together). Importers that report FOB stay as they are. This is done after cleaning, which compares each record with prices in its own flow.
- Ships for breaking (HS 8908) are valued at a scrap price, so their weights from value use that year's scrap price per tonne (US$ per tonne over importers' own-weight records of at least 1,000 t) instead of the median, and Comtrade's own weight estimates for them are replaced in the same way. A year with too few such records takes the nearest earlier year's price.
- One record per reporter, flow and partner. Use the partner-2 World total where the reporter gives one, otherwise sum the partner-2 detail.
- Customs procedure and transport mode totals only (C00, mode 0).
- Trade with World, and a country's trade with itself, are left out.
- Cleaning, with every change listed in the check report:
  - A record with a value but no weight takes the partner's weight. If there is no usable partner report, the weight is the value divided by the median US$ per tonne.
  - A record whose US$ per tonne is more than 10 times above or below the median takes the partner's weight, if the partner's report is in range. Otherwise, if it is more than 100 times out (a units error), its weight is the value at the median US$ per tonne; this is not applied to municipal waste (HS 3825.10), which can genuinely move at near-zero value. Anything else is left as reported and listed.
  - Where Comtrade has replaced a reporter's own weights with its own estimate and the result is out of line, the estimate is replaced: by the partner's weight, or by the value at the reporter's usual US$ per tonne where partners book the trade differently. The cases are listed, with reasons, in `pipeline/reference/estimated_weights.json` (China's 2016 imports and Hong Kong's 2013 exports).
  - Records left out of range were reviewed in groups on 27 November 2026. Each group, its decision, who agreed it and why are in `pipeline/reference/record_decisions.json`. Records listed there as reporting mistakes (India's 2009 imports from unspecified partners, Yemen's exports in six years) take the value at the median US$ per tonne. The rest are kept as reported.
  - Re-estimated weights are marked as such on the page and in downloads.
  - `pipeline/build_flags.py` lists every record a cleaning rule changed or flagged, with its group and decision, in `site/data/flagged_records.csv`. The Validation page summarises it and links to it.
- The build stops without changing the site if either view's tonnes fall below 60% of the previous file, or if a view has fewer than 300 routes.

## Refreshing the data

The **Refresh Comtrade data** workflow runs at 06:00 UTC on the 1st of each month and refreshes the last three years, since countries keep revising recent data. Every January it also re-fetches every earlier year from 2008 (annual returns only), spread over 2, 3 and 4 January to stay inside Comtrade's daily limit; a manual run can do the same with **Annual returns only** ticked. It can also be started by hand from the Actions tab for any years. It needs a `COMTRADE_API_KEY` repository secret. The free Comtrade tier is enough.

When the data changes, the workflow opens a draft pull request whose description holds the check reports. Merging it publishes the new data. For the workflow to open pull requests, turn on **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**.

To run it locally:

```sh
export COMTRADE_API_KEY=...        # never commit this
python pipeline/fetch_comtrade.py --year 2023
python pipeline/fetch_comtrade.py --year 2023 --name mixed \
  --cmd 550510,6309,6310,854931,854939,854991,854999,382510,4707
python pipeline/build_site_data.py --year 2023
for m in paper metals textiles ewaste; do
  python pipeline/fetch_comtrade.py --year 2023 --name $m \
    --cmd "$(python -c "import sys; sys.path.insert(0,'pipeline'); import build_site_data as b; print(','.join(b.material_codes('$m')))")"
  python pipeline/build_site_data.py --year 2023 --material $m
done
python pipeline/build_trends.py
python pipeline/build_map_scale.py
python pipeline/build_flags.py
python pipeline/build_validation.py
python -m unittest discover -s pipeline/tests
python -m http.server -d site 8000  # then open http://localhost:8000
```

## Hosting

Render serves `site/` as a static site (see `render.yaml`). Every merge to `main` redeploys it.

## Licence

The site's text, charts and processed data are CC BY 4.0; see [LICENSE.md](LICENSE.md). Sources are on the Methods page and the "Please cite as" line is on the About page.

## Modelled current year

`pipeline/fetch_comtrade.py --year <y> --monthly` downloads the monthly returns published so far, and
`pipeline/model_part_year.py --year <y>` turns them into a full-year raw file (annual returns where filed,
the rest scaled from the months so far by each reporter's pattern the year before). Then run
`build_site_data.py` and `build_trends.py` as usual. The monthly workflow does this for last year and the current year.
