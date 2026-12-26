"""Write the public data API: plain CSV and JSON files at stable addresses under site/api/v1/.

    python pipeline/build_api.py

The files are made from site/data and are what AI tools, scripts and spreadsheets read.
They are built when the site is deployed (render.yaml), so they are not kept in the repository,
except streams.csv and shares.csv, which come from the site's material settings in
site/controls.js and need Node:

    python pipeline/build_api.py --meta    # after changing streams or shares in site/controls.js

On deploy it runs with --llms, which also writes this release's details (build date, status of each
year, groups, streams and check values) into the 'This release' section of site/llms.txt:

    python pipeline/build_api.py --llms    # changes site/llms.txt: don't commit the result

The rest needs only Python and site/data. Nothing here changes a number on the site: the routes, the
three ways of reading them and the default choices are the Data Explorer's.

- Exporters' reports and importers' reports stay in separate columns and are never added.
  The resolved column is the site default, the reliability-weighted mean
  (pipeline/build_reliability.py): weight on the exporter's report
  = s(importer) / (s(exporter) + s(importer)); where only one side reports, that report.
- Route files keep Hong Kong as reported, a customs territory of its own. Country totals and
  world totals follow the site default and count Hong Kong with mainland China, so trade
  between the two drops out.
- Imputed routes (pipeline/impute.py) are kept in their own files, never mixed into reports.

Writes, in site/api/v1/:
  index.json                      catalogue: groups, streams, years, files, columns, licence
  dictionary.csv                  every column of every file, with its plain label, meaning and unit
  countries.csv                   economies: codes, names, regions, income group each year
  streams.csv                     every stream: its group and HS codes (kept in the repository)
  shares.csv                      percentage of embedded material in other groups' streams (kept in the repository)
  totals.csv                      world totals by group, stream and year
  country-totals/<group>.csv      each economy's exports and imports, by year
  routes/<group>/<year>.csv       every route, stream by stream, with the three readings
  imputed/<group>/<year>.csv      routes filled in for economies that did not report
  countries.txt, countries/<ISO3>.txt, countries/<ISO3>/<group>.txt
                                  plain-text pages per economy: totals by stream and year, and the largest partners
                                  in the two latest reported years
  groups/<group>.txt              one plain-text page per group: streams, world totals by year and the full address
                                  of every file (some AI assistants open only addresses they have read somewhere)
  compact/                        the same numbers as small JSON files for the AI connector (mcp/):
                                  index.json, totals.json, country-totals/<group>.json, routes/<group>/<year>.json;
                                  its routes count Hong Kong with mainland China, as the totals do
"""
import csv
import io
import json
import re
import shutil
import subprocess
from collections import defaultdict
from pathlib import Path

import sitefiles

ROOT = Path(__file__).resolve().parent.parent
SITE_DATA = ROOT / "site" / "data"
OUT = ROOT / "site" / "api" / "v1"
LLMS = ROOT / "site" / "llms.txt"
BASE = "https://globalwastetrade.org/api/v1/"
HK, CN = "344", "156"
CITE = ("Cook, E. (2026) Global Waste Trade Data Observatory. Available at: https://globalwastetrade.org "
        "(Accessed: <date>). Licensed under CC BY 4.0.")
INCOMES = {"HIC", "UMC", "LMC", "LIC"}
INCOME_LETTER = {"HIC": "H", "UMC": "U", "LMC": "M", "LIC": "L"}   # compact/index.json: one letter per year


def income(cmap, code):
    c = cmap.get(code) or []
    return c[2] if len(c) > 2 and c[2] in INCOMES else "NS"
FLAG = {0: "", 1: "reporter", 2: "cleaning"}
IMPUTE_METHOD = {1: "partner reports", 2: "straight line", 3: "trend"}

# The order of the material groups on the site (site/controls.js GORD).
GROUPS = ["plastic", "paper", "metals", "textiles", "ewaste", "batteries", "glass", "wood", "slag",
          "hazardous", "organic", "ships", "rdf"]


def controls():
    """The site's material groups, streams, shares and sources, read from site/controls.js so the
    API and the pages can never disagree."""
    js = ("global.window={};global.document={addEventListener(){},querySelector(){return null},"
          "querySelectorAll(){return []}};require(process.argv[1]);const G=window.GWTC;"
          "process.stdout.write(JSON.stringify({MCFG:G.MCFG,HOME:G.HOME,GLAB:G.GLAB,GORD:G.GORD,NP:G.NP,NPSRC:G.NPWHY,POLY:G.POLY,"
          "CNT:Object.fromEntries(G.GORD.map(g=>[g,Object.fromEntries(Object.keys(G.MCFG[g].hs).filter(k=>!G.MCFG[g].hs[k].np)"
          ".map(k=>[k,G.atoms(k,G.defSh).filter(a=>a.g.includes(g)).map(a=>[a.n,Math.round(a.f*1e5)/1e3])]))]))}))")
    out = subprocess.run(["node", "-e", js, str(ROOT / "site" / "controls.js")],
                         check=True, capture_output=True, text=True).stdout
    c = json.loads(out)
    c["GLAB"] = {k: v.replace("&amp;", "and") for k, v in c["GLAB"].items()}
    return c


def scrap_shares(C):
    """Plastic scrap's parts by polymer code and period (site/controls.js NP): plastic, paper and metal, each counted
    by its own group when the site counts material content. Other non-plastic is the rest and sits in no group."""
    out, part = [], {"plastic": None, "paper": 1, "metals": 2}
    names = {"plastic": "Plastic in plastic scrap", "paper": "Paper and labels in plastic scrap", "metals": "Metal in plastic scrap"}
    for p, periods in C["NP"].items():
        start = None
        for last, paper, metal, other in periods:
            when = ("to %d" % last if start is None else "from %d" % start) if len(periods) > 1 else "all years"
            num = lambda x: int(x) if float(x).is_integer() else x
            vals = {"plastic": num(round(100 - paper - metal - other, 2)), "paper": num(paper), "metals": num(metal)}
            for g in ("plastic", "paper", "metals"):
                out.append({"group": g, "group_name": C["GLAB"][g], "stream": "scrap",
                            "stream_name_in_group": "%s: %s (%s), %s" % (names[g], C["POLY"][p]["s"], C["POLY"][p]["codes"], when),
                            "share_pct": vals[g], "source": C["NPSRC"][p]})
            start = last + 1
    return out


def stream_table(C):
    """One row per stream (its home group) and one per share of material found in it."""
    streams, shares = {}, []
    streams["scrap"] = {"stream": "scrap", "stream_name": "Plastic scrap", "group": "plastic",
                        "group_name": C["GLAB"]["plastic"], "hs_codes": "HS 3915"}
    for g in C["GORD"]:
        for k, h in C["MCFG"][g]["hs"].items():
            if h.get("core"):
                streams.setdefault(k, {"stream": k, "stream_name": h["n"], "group": g,
                                       "group_name": C["GLAB"][g], "hs_codes": h["codes"]})
    shares.extend(scrap_shares(C))
    for g in C["GORD"]:
        cfg = C["MCFG"][g]
        for k, h in cfg["hs"].items():
            if h.get("np"):
                continue
            if not h.get("core"):
                # the percentage the Data Explorer counts: a share can apply to part of a shipment only (the synthetic
                # share of clothing is of its fibre, beside footwear and other materials)
                parts, src, pct = C["CNT"][g][k], (h.get("src") or "").strip(), h["f"]
                total = round(sum(f for _, f in parts), 3)
                if abs(total - h["f"]) > 0.0005:
                    pct = total
                    src += " Counted: %s. The %g%% is of the fibre, after other materials%s." % (
                        " and ".join("%g%% %s" % (f, n) for n, f in parts), h["f"], " and footwear" if len(parts) > 1 else "")
                shares.append({"group": g, "group_name": C["GLAB"][g], "stream": k,
                               "stream_name_in_group": h["n"], "share_pct": pct, "source": src})
    return streams, shares


def years_status(man):
    mod, part = set(man.get("modelled", [])), set(man.get("part_modelled", []))
    return {y: "modelled" if y in mod else "part modelled" if y in part else "reported" for y in man["years"]}


def group_years(man, g):
    return man["years"] if g == "plastic" else man["materials"].get(g, [])


def group_file(g, y):
    return SITE_DATA / ("plastic_%d.json" % y if g == "plastic" else "%s_%d.json" % (g, y))


def imputed_file(g, y):
    return SITE_DATA / ("imputed_%d.json" % y if g == "plastic" else "imputed_%s_%d.json" % (g, y))


def own_streams(g, data):
    """{stream: routes} for the streams whose shipments belong to group g."""
    out = {}
    if g == "plastic":
        out["scrap"] = data.get("routes") or []
    for k, rows in (data.get("hidden") or {}).items():
        if not sitefiles.is_claim(g, k):
            out[k] = rows
    return out


def views(rows):
    """{(exporter, importer): {0: [t, usd, flag], 1: [...]}} with numeric codes as strings."""
    out = defaultdict(dict)
    for v, ex, rc, t, usd, est in rows:
        ex, rc = str(ex), str(rc)
        cur = out[(ex, rc)].get(v)
        if cur:
            cur[0] += t
            cur[1] += usd
            cur[2] = max(cur[2], est)
        else:
            out[(ex, rc)][v] = [t, usd, est]
    return out


def resolve(x, m, sx, sm):
    """The reliability-weighted mean of the exporter's (x) and importer's (m) reports;
    sx, sm their disagreement scores. Where only one side reports, that report."""
    if not (x > 0) or not (m > 0):
        return max(x, m)
    w = sm / (sx + sm) if sx + sm > 0 else 0.5
    return w * x + (1 - w) * m


class Scores:
    def __init__(self):
        rel = json.loads((SITE_DATA / "reliability.json").read_text(encoding="utf-8"))
        self.scores, self.median = rel.get("scores", {}), rel.get("median", {})

    def of(self, y):
        sc, med = self.scores.get(str(y), {}), self.median.get(str(y), 0.5)
        return lambda code: sc.get(code, med)


def three(pair, sv, ex, rc):
    """(resolved t, exporter t, importer t, resolved US$, exporter US$, importer US$)."""
    x = pair.get(0, [0, 0, 0])
    m = pair.get(1, [0, 0, 0])
    se, si = sv(ex), sv(rc)
    xt, mt = (x[0] if 0 in pair else None), (m[0] if 1 in pair else None)
    rt = resolve(x[0], m[0], se, si)
    # Values follow the same weights; where one side is zero, the larger report.
    if x[0] > 0 and m[0] > 0:
        w = si / (se + si) if se + si > 0 else 0.5
        ru = w * x[1] + (1 - w) * m[1]
    else:
        ru = max(x[1], m[1])
    xu, mu = (x[1] if 0 in pair else None), (m[1] if 1 in pair else None)
    return rt, xt, mt, ru, xu, mu


def with_china(rows, sv):
    """{(exporter, importer): three(...)} with Hong Kong counted with mainland China, as the site does by default.
    Each route is resolved before the two are added, so a report of trade with one of them is never averaged with a
    report of trade with the other (Ed, 2026-12-25). Trade between the two drops out."""
    out = {}
    for (ex, rc), pair in views(rows).items():
        key = (CN if ex == HK else ex, CN if rc == HK else rc)
        if key[0] != key[1]:
            add_read(out.setdefault(key, [None] * 6), three(pair, sv, ex, rc))
    return out


def fmt_t(v):
    return "" if v is None else ("%.2f" % v).rstrip("0").rstrip(".")


def fmt_u(v):
    return "" if v is None else "%d" % round(v)


def rnd(v):
    return None if v is None else round(v, 1)


def num_or_none(s):
    return None if s == "" else (float(s) if "." in str(s) else int(s))


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def write_compact_routes(path, y, status, g, crow):
    """Routes for the connector: stream and economy names as lists, rows as numbers."""
    ks, cs = sorted({r[0] for r in crow}), sorted({r[1] for r in crow} | {r[2] for r in crow})
    ki, ci = {k: i for i, k in enumerate(ks)}, {c: i for i, c in enumerate(cs)}
    write_json(path, {"year": y, "year_status": status, "group": g, "streams": ks, "iso3": cs,
                      "cols": ["stream", "exporter", "importer", "resolved_t", "exporter_report_t",
                               "importer_report_t", "resolved_usd"],
                      "rows": [[ki[r[0]], ci[r[1]], ci[r[2]]] + r[3:] for r in crow]})


def write_csv(path, header, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        w.writerows(rows)


ROUTE_COLS = ["year", "year_status", "group", "stream", "exporter_iso3", "exporter", "importer_iso3", "importer",
              "resolved_t", "exporter_report_t", "importer_report_t",
              "resolved_usd", "exporter_report_usd", "importer_report_usd",
              "exporter_report_weight_estimated", "importer_report_weight_estimated"]
IMPUTED_COLS = ["year", "year_status", "group", "stream", "exporter_iso3", "exporter", "importer_iso3", "importer",
                "filled_view", "tonnes", "usd", "method"]
CT_COLS = ["year", "year_status", "group", "iso3", "economy", "income_group", "region",
           "exports_resolved_t", "exports_exporter_reports_t", "exports_importer_reports_t",
           "imports_resolved_t", "imports_exporter_reports_t", "imports_importer_reports_t",
           "exports_resolved_usd", "imports_resolved_usd"]
TOTAL_COLS = ["year", "year_status", "group", "stream", "stream_name",
              "resolved_t", "exporter_reports_t", "importer_reports_t",
              "resolved_usd", "exporter_reports_usd", "importer_reports_usd", "routes"]

DICTIONARY = [
    # (column, label, files, meaning, unit); label is the plain name the site's Excel downloads use
    ("year", "Year", "all", "Calendar year of the trade.", "year"),
    ("year_status", "Year status", "all", "'reported': annual returns. 'part modelled': some reporters' annual returns are not out yet, so their year is built from the monthly returns published so far. 'modelled': the current year, built from monthly returns and national monthly downloads, provisional.", ""),
    ("group", "Material group", "all", "Material group, as on the site's material buttons (see index.json 'groups').", ""),
    ("stream", "Stream", "routes, imputed, totals, streams", "Stream key: one waste code or set of codes (see streams.csv).", ""),
    ("stream_name", "Stream name", "totals, streams", "Name of the stream.", ""),
    ("exporter_iso3 / importer_iso3 / iso3", "Exporter ISO3 code / Importer ISO3 code / ISO3 code", "routes, imputed, country-totals", "ISO 3166 alpha-3 code. Areas with no ISO code (such as 'Areas, nes') use the code in countries.csv, which starts with an underscore or 'M49:'.", ""),
    ("exporter / importer / economy", "Exporter / Importer / Country", "routes, imputed, country-totals", "Economy name as used on the site.", ""),
    ("resolved_t", "Resolved (tonnes)", "routes, totals", "Resolved weight: one number per route from the exporter's and importer's reports, by the reliability-weighted mean (the site default). Where only one side reports, that report.", "tonnes"),
    ("exporter_report_t / exporter_reports_t", "Exporter's report (tonnes) / Exporters' reports (tonnes)", "routes, totals", "Weight as reported by the exporting economy. Blank in a route file: the exporter did not report this route.", "tonnes"),
    ("importer_report_t / importer_reports_t", "Importer's report (tonnes) / Importers' reports (tonnes)", "routes, totals", "Weight as reported by the importing economy. Blank in a route file: the importer did not report this route.", "tonnes"),
    ("resolved_usd", "Value, resolved (US$)", "routes, totals, country-totals", "Resolved value, same weights as resolved_t.", "US$, FOB"),
    ("exporter_report_usd / exporter_reports_usd", "Value, exporter's report (US$) / Value, exporters' reports (US$)", "routes, totals", "Value as reported by the exporter (FOB).", "US$, FOB"),
    ("importer_report_usd / importer_reports_usd", "Value, importer's report (US$) / Value, importers' reports (US$)", "routes, totals", "Value as reported by the importer, put on an FOB basis (CIF values divided by that year's median CIF/FOB ratio for the code).", "US$, FOB"),
    ("exporter_report_weight_estimated / importer_report_weight_estimated", "Exporter's weight estimated / Importer's weight estimated", "routes", "Blank: weight as reported. 'reporter': the reporter (or Comtrade) estimated the weight. 'cleaning': the weight was re-estimated in this site's cleaning (see the Validation page).", ""),
    ("filled_view", "Reading filled", "imputed", "Which reading the route fills: 'exporter_report' (the exporter did not report that year, or reported under 1% of the tonnes its partners did) or 'importer_report' (the same for the importer). Never add it to the other reading.", ""),
    ("tonnes / usd", "Net weight (tonnes) / Value (US$)", "imputed", "Imputed weight and value.", "tonnes / US$"),
    ("method", "Imputation method", "imputed", "'partner reports': partner's report scaled by the economy's usual gap with its partners. 'straight line': between reported years, for gaps of one or two years. 'trend': carried from the nearest reported year, last resort.", ""),
    ("income_group", "Income group", "country-totals, countries", "World Bank income group for that year (historical classification): HIC high income, UMC upper-middle income, LMC lower-middle income, LIC low income, NS not classified.", ""),
    ("region", "Region", "country-totals, countries", "World Bank region (current).", ""),
    ("exports_resolved_t, exports_exporter_reports_t, exports_importer_reports_t", "Exports, resolved (tonnes) / Exports, own reports (tonnes) / Exports, partners' reports (tonnes)", "country-totals", "The economy's exports, whole shipments, all streams of the group: resolved; as the economy itself reported; as its partners reported receiving.", "tonnes"),
    ("imports_resolved_t, imports_exporter_reports_t, imports_importer_reports_t", "Imports, resolved (tonnes) / Imports, partners' reports (tonnes) / Imports, own reports (tonnes)", "country-totals", "The economy's imports: resolved; as its partners reported sending; as the economy itself reported.", "tonnes"),
    ("routes", "Routes", "totals", "Number of exporter-importer routes with any report.", "count"),
    ("share_pct", "Share (%)", "shares", "Share of a stream's weight counted as this group's material when embedded material is allocated (Data Explorer: 'Allocate embedded material' switched on). Fixed by the site, with its source.", "per cent"),
]


META = ["streams.csv", "shares.csv"]
STREAM_COLS = ["stream", "stream_name", "group", "group_name", "hs_codes"]
SHARE_COLS = ["group", "group_name", "stream", "stream_name_in_group", "share_pct", "source"]


def meta_rows(C=None):
    """The rows of streams.csv and shares.csv, from site/controls.js."""
    streams, shares = stream_table(C or controls())
    return ([[s[c] for c in STREAM_COLS] for s in streams.values()],
            [[s[c] for c in SHARE_COLS] for s in shares])


def write_meta():
    st, sh = meta_rows()
    write_csv(OUT / "streams.csv", STREAM_COLS, st)
    write_csv(OUT / "shares.csv", SHARE_COLS, sh)
    print("Wrote streams.csv and shares.csv to", OUT)


def read_csv(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def catalogue(index):
    """index.json with one line per entry, so it stays short enough for tools that read only part of a long file."""
    one = lambda v: json.dumps(v, ensure_ascii=False)
    out = []
    for k, v in index.items():
        if isinstance(v, dict) and k not in ("counts", "year_status"):
            tight = lambda b: json.dumps(b, ensure_ascii=False, separators=(",", ":")) if k == "sizes" else one(b)
            v = "{\n" + ",\n".join(" %s: %s" % (one(a), tight(b)) for a, b in v.items()) + "\n }"
        elif k in ("groups", "rules"):
            v = "[\n" + ",\n".join("  " + one(x) for x in v) + "\n ]"
        else:
            v = one(v)
        out.append(" %s: %s" % (one(k), v))
    return "{\n" + ",\n".join(out) + "\n}\n"


def thousands(v):
    return "" if v in ("", None) else format(round(float(v)), ",")


def year_words(status):
    """'2008 to 2024 reported; 2025 part modelled; 2026 modelled'"""
    out = []
    for y, s in status.items():
        if out and out[-1][2] == s:
            out[-1][1] = y
        else:
            out.append([y, y, s])
    return "; ".join("%s %s" % (a if a == b else "%s to %s" % (a, b), s) for a, b, s in out)


def write_group_pages(index, streams, totals, files):
    """groups/<group>.txt: everything needed to pick a file for one group, in plain text."""
    (OUT / "groups").mkdir(parents=True, exist_ok=True)
    for g in index["groups"]:
        key = g["group"]
        mine = [f for f in files if f[1] == key]
        L = ["# %s (group key: %s)" % (g["name"], key), "",
             "Global Waste Trade Data Observatory, data built %s. Rules for using the data: %s" % (index["built"], index["start_here"]),
             "Years: %s." % year_words({y: index["year_status"][str(y)] for y in g["years"]}), "",
             "## Streams", ""]
        L += ["- %s: %s (%s)" % (k, streams[k]["stream_name"], streams[k]["hs_codes"]) for k in g["streams"]]
        L += ["", "Each stream is separate trade: adding streams within the group counts each shipment once.", "",
              "## World totals by year, tonnes", "",
              "Resolved, exporters' reports and importers' reports are three readings of the same trade. Never add them together.",
              "Hong Kong is counted with mainland China. Imputed routes are not included.",
              "The data record trade between countries. They do not show whether material was recycled, reused or dumped after import."]
        for k in g["streams"]:
            rows = [r for r in totals if r[2] == key and r[3] == k]
            if rows:
                L += ["", "### %s: %s" % (k, streams[k]["stream_name"]), "", "year,year_status,resolved_t,exporter_reports_t,importer_reports_t"]
                L += [",".join([str(r[0]), r[1]] + [fmt_t(round(float(v))) for v in r[5:8]]) for r in rows]
        L += ["", "## Files (CSV)", "", "Each economy's exports and imports by year, whole group:"]
        L += ["- %s (%s rows)" % (BASE + f[3].relative_to(OUT).as_posix(), thousands(f[4])) for f in mine if f[0] == "country-totals"]
        for kind, head in (("routes", "Every route by stream, with both reports and the resolved reading, one file per year:"),
                           ("imputed", "Imputed routes, for economies that did not report, one file per year (not in the totals above):")):
            these = [f for f in mine if f[0] == kind]
            if these:
                L += ["", head] + ["- %s (%s rows)" % (BASE + f[3].relative_to(OUT).as_posix(), thousands(f[4])) for f in these]
        (OUT / "groups" / ("%s.txt" % key)).write_text("\n".join(L) + "\n", encoding="utf-8")


PARTNERS = 10        # partners listed for each stream and direction
PARTNER_YEARS = 2    # the latest reported years


def add_read(a, vals):
    """Adds one route's three readings to a running sum; a reading nobody gave stays None."""
    for i, v in enumerate(vals):
        if v is not None:
            a[i] = (a[i] or 0) + v


def write_country_pages(index, streams, countries, econ):
    """countries.txt, countries/<ISO3>.txt and countries/<ISO3>/<group>.txt: one economy's totals by stream and
    year, with its largest partners, short enough for AI assistants that cannot open or read whole CSV files."""
    root = OUT / "countries"
    root.mkdir(parents=True, exist_ok=True)
    name = {c["iso3"]: c["name"] for c in countries.values()}
    name["CHN"] = "China incl. Hong Kong"
    slug = lambda iso: re.sub(r"[^A-Za-z0-9_]+", "-", iso.strip())   # some areas' codes hold a colon or a space
    url = lambda iso, g=None: BASE + "countries/%s%s.txt" % (slug(iso), "/" + g if g else "")
    glab = {g["group"]: g["name"] for g in index["groups"]}
    status = index["year_status"]
    line = lambda vals: ",".join(fmt_t(None if v is None else round(v)) for v in vals)
    built = "Global Waste Trade Data Observatory, data built %s. Rules for using the data: %s" % (index["built"], index["start_here"])
    of = defaultdict(list)
    for iso, g in econ:
        of[iso].append(g)
    pages = 0
    for iso, gs in of.items():
        (root / slug(iso)).mkdir(exist_ok=True)
        S = ["# %s (%s)" % (name.get(iso, iso), iso), "", built, "",
             "Each page gives this economy's exports and imports by stream and year, and its largest trading partners:", ""]
        for g in (g for g in GROUPS if g in gs):
            S.append("- %s: %s" % (glab[g], url(iso, g)))
            L = ["# %s: %s (%s, group key: %s)" % (name.get(iso, iso), glab[g], iso, g), "", built, "",
                 "- Unit: tonnes, net weight.",
                 "- resolved: one number made from the two reports, or the only report where one side reported.",
                 "- own: as this economy reported. partners: as its trading partners reported. Never add own and partners together.",
                 "- Blank: not reported. Imputed routes are not included.",
                 "- Hong Kong is counted with mainland China: trade with each was resolved, then the two were added. Trade between them is left out.",
                 "- The data record trade between countries. They do not show whether material was recycled, reused or dumped after import."]
            for k in index["streams_of"][g]:
                if k not in econ[iso, g]:
                    continue
                tot, par = econ[iso, g][k]
                L += ["", "## %s: %s (%s)" % (k, streams[k]["stream_name"], streams[k]["hs_codes"]), "",
                      "year,year_status,exports_resolved,exports_own,exports_partners,imports_resolved,imports_own,imports_partners"]
                blank = [None] * 3
                for y in sorted({y for y, d in tot}):
                    L.append("%d,%s,%s,%s" % (y, status[str(y)], line(tot.get((y, "exports"), blank)), line(tot.get((y, "imports"), blank))))
                for d in ("exports", "imports"):
                    for y in sorted({y for y, e in par if e == d}, reverse=True):
                        rows = sorted(par[y, d].items(), key=lambda kv: -(kv[1][0] or 0))
                        L += ["", "%s %d, %s:" % ("Exported to" if d == "exports" else "Imported from", y,
                                                  "%d largest of %d partners" % (PARTNERS, len(rows)) if len(rows) > PARTNERS else "all partners"),
                              "rank,partner,iso3,resolved,own,partners"]
                        L += ["%d,%s,%s,%s" % (i + 1, name.get(p, p).replace(",", ""), p, line(v)) for i, (p, v) in enumerate(rows[:PARTNERS])]
                        rest = [None] * 3
                        for p, v in rows[PARTNERS:]:
                            add_read(rest, v)
                        if rows[PARTNERS:]:
                            L.append(",All other partners,,%s" % line(rest))
            L += ["", "Every partner and year: %sroutes/%s/<year>.csv, addresses in %sgroups/%s.txt" % (BASE, g, BASE, g)]
            (root / slug(iso) / ("%s.txt" % g)).write_text("\n".join(L) + "\n", encoding="utf-8")
            pages += 1
        (root / ("%s.txt" % slug(iso))).write_text("\n".join(S) + "\n", encoding="utf-8")
    L = ["# Countries and territories", "", built, "",
         "Each address opens a list of that economy's plain-text pages, one per material group. Hong Kong is counted with China.", ""]
    L += ["- %s (%s): %s" % (name.get(i, i), i, url(i)) for i in sorted(of, key=lambda i: name.get(i, i))]
    (OUT / "countries.txt").write_text("\n".join(L) + "\n", encoding="utf-8")
    return pages


RELEASE = "## This release"


def llms_release(text, index, streams):
    """llms.txt with its 'This release' section written from the data just built."""
    status = index["year_status"]
    full = max(y for y, s in status.items() if s == "reported")
    L = [RELEASE, "",
         "- Data built: %s. Give this date as the version of the data." % index["built"],
         "- Years: %s." % year_words(status),
         "- %d material groups and %d streams. %s" % (index["counts"]["groups"], index["counts"]["streams"], index["counts"]["note"])]
    total = [r for r in read_csv(OUT / "totals.csv") if (r["year"], r["group"], r["stream"]) == (full, "plastic", "scrap")]
    route = OUT / "routes" / "plastic" / ("%s.csv" % full)
    if total and route.exists():
        gbr = [r for r in read_csv(route) if r["stream"] == "scrap" and r["exporter_iso3"] == "GBR"]
        top = max(gbr, key=lambda r: float(r["resolved_t"]))
        L += ["- Values to test a calculation against, plastic scrap (HS 3915) in %s: world total %s tonnes, resolved (%stotals.csv); "
              "the United Kingdom's exports %s tonnes, resolved; of which to %s %s tonnes, resolved, where the exporter reported %s and the importer %s (%s)."
              % (full, thousands(total[0]["resolved_t"]), BASE, thousands(sum(float(r["resolved_t"]) for r in gbr)), top["importer"],
                 thousands(top["resolved_t"]), thousands(top["exporter_report_t"]) or "nothing", thousands(top["importer_report_t"]) or "nothing",
                 BASE + "routes/plastic/%s.csv" % full)]
    L += ["", "Each group has a plain-text page with its streams, HS codes, world totals by year and the address of every file:", ""]
    L += ["- [%s](%s): %s" % (g["name"], g["page"], ", ".join("%s (%s)" % (k, streams[k]["stream_name"]) for k in g["streams"])) for g in index["groups"]]
    head, rest = text.split(RELEASE + "\n", 1)
    after = rest.find("\n## ")
    return head + "\n".join(L) + "\n" + rest[after:]


def main(out=None, groups=None, years=None, llms=False):
    global OUT
    if out:
        OUT = Path(out)
    man = json.loads((SITE_DATA / "manifest.json").read_text(encoding="utf-8"))
    status = years_status(man)
    rel = Scores()
    meta_dir = ROOT / "site" / "api" / "v1"
    streams = {r["stream"]: r for r in read_csv(meta_dir / "streams.csv")}
    glab = {r["group"]: r["group_name"] for r in streams.values()}
    OUT.mkdir(parents=True, exist_ok=True)
    for sub in ("routes", "imputed", "country-totals", "compact", "groups", "countries"):
        if (OUT / sub).exists():
            shutil.rmtree(OUT / sub)
    if OUT != meta_dir:
        for m in META:
            shutil.copy(meta_dir / m, OUT / m)

    countries = {}   # code -> dict
    totals, files = [], []
    econ = defaultdict(dict)   # (iso3, group) -> stream -> ({(year, direction): readings}, {(year, direction): {partner: readings}})
    recent = sorted(y for y, s in status.items() if s == "reported")[-PARTNER_YEARS:]
    for g in groups or GROUPS:
        ct_rows = []
        for y in group_years(man, g):
            if years and y not in years:
                continue
            p = group_file(g, y)
            if not p.exists():
                continue
            data = sitefiles.read(p)
            cmap = data["countries"]
            wb = (data.get("schemes") or {}).get("wb", {})
            for code, c in cmap.items():
                e = countries.setdefault(code, {"code": code, "iso3": c[0] or "M49:" + code, "name": c[1],
                                                "region": wb.get(code, ""), "income": {}})
                e["income"][y] = c[2] if len(c) > 2 else "NS"
                if wb.get(code):
                    e["region"] = wb[code]
            iso = lambda code: (cmap.get(code) or [""])[0] or "M49:" + code
            name = lambda code: (cmap.get(code) or [None, "Code " + code])[1]
            sv = rel.of(y)
            rows, crow = [], []
            exp_tot, imp_tot = defaultdict(lambda: [0.0] * 4), defaultdict(lambda: [0.0] * 4)
            for k, rr in own_streams(g, data).items():
                for (ex, rc), pair in sorted(views(rr).items(), key=lambda kv: -max(v[0] for v in kv[1].values())):
                    rt, xt, mt, ru, xu, mu = three(pair, sv, ex, rc)
                    rows.append([y, status[y], g, k, iso(ex), name(ex), iso(rc), name(rc),
                                 fmt_t(rt), fmt_t(xt), fmt_t(mt), fmt_u(ru), fmt_u(xu), fmt_u(mu),
                                 FLAG.get(pair.get(0, [0, 0, 0])[2], "") if 0 in pair else "",
                                 FLAG.get(pair.get(1, [0, 0, 0])[2], "") if 1 in pair else ""])
                # World and country totals: Hong Kong counted with mainland China (site default).
                tt = [0.0] * 6
                merged = with_china(rr, sv)
                for (ex, rc), (rt, xt, mt, ru, xu, mu) in merged.items():
                    # The connector's routes, so its partner lists add up to these totals.
                    crow.append([k, iso(ex), iso(rc), rnd(rt), rnd(xt), rnd(mt), round(ru)])
                    for me, other, d, vals in ((iso(ex), iso(rc), "exports", (rt, xt, mt)), (iso(rc), iso(ex), "imports", (rt, mt, xt))):
                        tot, par = econ[me, g].setdefault(k, ({}, {}))
                        add_read(tot.setdefault((y, d), [None] * 3), vals)
                        if y in recent:
                            add_read(par.setdefault((y, d), {}).setdefault(other, [None] * 3), vals)
                    for i, v in enumerate((rt, xt or 0, mt or 0, ru, xu or 0, mu or 0)):
                        tt[i] += v
                    for tot, who in ((exp_tot, ex), (imp_tot, rc)):
                        a = tot[who]
                        a[0] += rt
                        a[1] += xt or 0
                        a[2] += mt or 0
                        a[3] += ru
                s = streams.get(k, {"stream_name": k})
                totals.append([y, status[y], g, k, s["stream_name"], fmt_t(tt[0]), fmt_t(tt[1]), fmt_t(tt[2]),
                               fmt_u(tt[3]), fmt_u(tt[4]), fmt_u(tt[5]), len(merged)])
            path = OUT / "routes" / g / ("%d.csv" % y)
            write_csv(path, ROUTE_COLS, rows)
            files.append(("routes", g, y, path, len(rows)))
            write_compact_routes(OUT / "compact" / "routes" / g / ("%d.json" % y), y, status[y], g, crow)
            for code in sorted(set(exp_tot) | set(imp_tot), key=lambda c: -(exp_tot[c][0] + imp_tot[c][0])):
                e, i = exp_tot[code], imp_tot[code]
                nm = "China incl. Hong Kong" if code == CN and HK in cmap else name(code)
                ct_rows.append([y, status[y], g, iso(code), nm, income(cmap, code), wb.get(code, ""),
                                fmt_t(e[0]), fmt_t(e[1]), fmt_t(e[2]), fmt_t(i[0]), fmt_t(i[1]), fmt_t(i[2]),
                                fmt_u(e[3]), fmt_u(i[3])])
            # Imputed routes, kept apart.
            ip = imputed_file(g, y)
            if ip.exists():
                imp = json.loads(ip.read_text(encoding="utf-8"))
                irows = []
                for k, rr in imp.items():
                    k2 = "scrap" if k == "plastic" else k
                    if k2 not in streams or streams[k2]["group"] != g and not (g == "plastic" and k2 == "scrap"):
                        continue
                    for v, ex, rc, t, usd, meth in rr:
                        ex, rc = str(ex), str(rc)
                        irows.append([y, status[y], g, k2, iso(ex), name(ex), iso(rc), name(rc),
                                      "exporter_report" if v == 0 else "importer_report",
                                      fmt_t(t), fmt_u(usd), IMPUTE_METHOD.get(meth, str(meth))])
                path = OUT / "imputed" / g / ("%d.csv" % y)
                write_csv(path, IMPUTED_COLS, irows)
                files.append(("imputed", g, y, path, len(irows)))
        path = OUT / "country-totals" / ("%s.csv" % g)
        write_csv(path, CT_COLS, ct_rows)
        files.append(("country-totals", g, None, path, len(ct_rows)))
        write_json(OUT / "compact" / "country-totals" / ("%s.json" % g), {
            "group": g, "cols": ["year", "iso3", "exports_resolved_t", "exports_exporter_reports_t",
                                 "exports_importer_reports_t", "imports_resolved_t", "imports_exporter_reports_t",
                                 "imports_importer_reports_t", "exports_resolved_usd", "imports_resolved_usd"],
            "rows": [[r[0], r[3]] + [num_or_none(v) for v in r[7:]] for r in ct_rows]})

    path = OUT / "totals.csv"
    write_csv(path, TOTAL_COLS, totals)
    years = man["years"]
    write_csv(OUT / "countries.csv", ["iso3", "m49", "name", "region"] + ["income_%d" % y for y in years],
              [[c["iso3"], c["code"], c["name"], c["region"]] + [c["income"].get(y, "") for y in years]
               for c in sorted(countries.values(), key=lambda c: c["name"])])
    write_csv(OUT / "dictionary.csv", ["column", "label", "files", "meaning", "unit"], DICTIONARY)

    index = {
        "name": "Global Waste Trade Data Observatory: data API",
        "version": "v1",
        "site": "https://globalwastetrade.org",
        "licence": "CC BY 4.0, https://creativecommons.org/licenses/by/4.0/",
        "cite_as": CITE,
        "source": "UN Comtrade (HS as reported), cleaned and reconciled by the Observatory; see https://globalwastetrade.org/methods.html",
        "built": max((json.loads(group_file("plastic", y).read_text(encoding="utf-8"))["meta"].get("built", "")
                      for y in years if group_file("plastic", y).exists()), default=""),
        "years": years, "default_year": man.get("default"), "year_status": {str(y): s for y, s in status.items()},
        "start_here": "https://globalwastetrade.org/llms.txt",
        "counts": {"groups": len(GROUPS), "streams": len(streams),
                   "note": "The home page and the Data Explorer count 3 more streams, because they split plastic scrap "
                           "(HS 3915, the one stream 'scrap' here) into its four polymer codes: HS 3915.10, 3915.20, 3915.30 and 3915.90."},
        "rules": [
            "Exporters' reports and importers' reports are separate readings of the same trade. Never add them together.",
            "Some routes were reported by one side only. Keep them. A blank report means that side did not report the route. It does not mean zero.",
            "resolved_t is the site default (reliability-weighted mean). Sum one reading at a time.",
            "Route files keep Hong Kong separate, as reported. Country totals, world totals and country pages count Hong Kong with mainland China (site default): each route was resolved, then the two were added, and trade between them drops out. Routes added up in the same way give the same totals, within the rounding of each route (up to 0.005 t).",
            "Imputed routes are in their own files and are not in any total here. The world total on the home page includes them.",
            "The data record trade between countries. They do not show whether material was recycled, reused or dumped after import.",
            "Streams belong to one group each, so summing streams within a group never double counts. Shares in shares.csv are only for counting material content, as the Data Explorer does when 'Allocate embedded material' is switched on.",
            "Weights are tonnes (net weight); values are US$ on an FOB basis.",
        ],
        "groups": [{"group": g, "name": glab.get(g, g), "years": group_years(man, g),
                    "streams": [k for k, s in streams.items() if s["group"] == g],
                    "page": BASE + "groups/%s.txt" % g} for g in GROUPS],
        "files": {
            "dictionary": BASE + "dictionary.csv", "countries": BASE + "countries.csv",
            "streams": BASE + "streams.csv", "shares": BASE + "shares.csv", "totals": BASE + "totals.csv",
            "country_totals": BASE + "country-totals/{group}.csv",
            "routes": BASE + "routes/{group}/{year}.csv",
            "imputed": BASE + "imputed/{group}/{year}.csv",
            "group_pages": BASE + "groups/{group}.txt",
            "country_pages": BASE + "countries/{iso3}/{group}.txt", "country_page_list": BASE + "countries.txt",
        },
        "columns": {"routes": ROUTE_COLS, "imputed": IMPUTED_COLS, "country_totals": CT_COLS, "totals": TOTAL_COLS},
        "sizes": {f[3].relative_to(OUT).as_posix(): {"rows": f[4], "bytes": f[3].stat().st_size} for f in files}
                 | {p: {"rows": len(read_csv(OUT / p)), "bytes": (OUT / p).stat().st_size}
                    for p in ("totals.csv", "countries.csv", "streams.csv", "shares.csv", "dictionary.csv")},
    }
    (OUT / "index.json").write_text(catalogue(index), encoding="utf-8")
    write_group_pages(index, streams, totals, files)
    write_country_pages(dict(index, streams_of={g["group"]: g["streams"] for g in index["groups"]}), streams, countries, econ)
    if llms:
        LLMS.write_text(llms_release(LLMS.read_text(encoding="utf-8"), index, streams), encoding="utf-8")
    write_json(OUT / "compact" / "totals.json", {
        "cols": ["year", "group", "stream", "resolved_t", "exporter_reports_t", "importer_reports_t",
                 "resolved_usd", "routes"],
        "rows": [[r[0], r[2], r[3], num_or_none(r[5]), num_or_none(r[6]), num_or_none(r[7]), num_or_none(r[8]), r[11]]
                 for r in totals]})
    write_json(OUT / "compact" / "index.json", {
        "built": index["built"], "years": years, "default_year": index["default_year"],
        "year_status": index["year_status"], "rules": index["rules"], "cite_as": CITE, "licence": index["licence"],
        "groups": {g["group"]: {"name": g["name"], "years": g["years"], "streams": g["streams"]} for g in index["groups"]},
        "streams": {k: {"name": v["stream_name"], "group": v["group"], "hs": v["hs_codes"]} for k, v in streams.items()},
        "countries": {c["iso3"]: [c["name"], c["region"], "".join(INCOME_LETTER.get(c["income"].get(y), "N") for y in years)]
                      for c in countries.values()},
    })
    size = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print("Wrote %d files, %.1f MB, to %s" % (sum(1 for p in OUT.rglob("*") if p.is_file()), size / 1e6, OUT))


if __name__ == "__main__":
    import sys
    write_meta() if "--meta" in sys.argv[1:] else main(llms="--llms" in sys.argv[1:])
