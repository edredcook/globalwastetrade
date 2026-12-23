"""Packaging only: the data behind the Packaging page (site/packaging.html).

    python pipeline/build_packaging.py

Run after build_site_data.py (it reads the paper and plastic group files) and before
build_trends.py (which builds the packaging streams' trends, flows and imputed routes).

Four streams, in the group-file format of the other material groups (sitefiles.py):

  pkpap  Paper and card packaging: every HS 4707.10 route (unbleached kraft, corrugated
         paper and paperboard), counted whole, for every exporter. In 2021 to 2024 the
         packaging paper that EU countries reported sending to other EU countries came to 99% to
         114% of their HS 4707.10 exports to the EU (Eurostat env_waspac against Comtrade).
  pkpla  Plastic packaging (HS 3915), pkgla glass packaging (HS 7001) and pkalu aluminium
         packaging (HS 7602): each route from an exporter with packaging statistics, times that
         exporter's packaging percentage for the material, year and destination group.
         Routes from other exporters are excluded.

Packaging percentage for plastic, glass and aluminium (see percentages()):
  EU and EFTA exporters (Eurostat env_waspac, tonnes):
    routes to EU-27 partners      = 'Recycling in other Member States of the EU'
                                    / the exporter's exports of the material to EU-27 partners
    routes to all other partners  = 'Recycling outside the EU'
                                    / the exporter's exports of the material to other partners
  UK (Environment Agency, National Packaging Waste Database, no destination):
    every route                   = packaging exported / the UK's exports of the material
  The exports are the exporter's own report; the importers' reports of the same exporter are
  used only when the exporter reported nothing. A percentage above 100% for one destination group
  is replaced by the exporter's percentage for both groups together, and that is capped at 100%.
  Years from FIRST_YEAR; years after an exporter's last reported year use that year's percentage.

Also writes, for the Packaging page (site/packaging.html):
  packaging_reported.json     the packaging statistics as published, no customs data and no
                              modelling: Eurostat env_waspac by country, material, operation and year,
                              and the UK's net and gross tonnes exported (NPWD)
  packaging_percentages.json  every packaging percentage with its parts (Destinations tab)
  packaging_series.json       modelled packaging by exporter, year and destination group (to EU
                              partners, to others), by view, with coverage (Destinations tab)
  packaging_check.json        packaging reported as sent abroad beside customs exports, exporters'
                              and importers' reports kept apart (Against customs tab)
"""
import json
from pathlib import Path

import sitefiles

SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
REF = Path(__file__).resolve().parent / "reference"

# Percentages run from each exporter's first report with the destination split: Eurostat holds
# one or two countries from 2010, 22 from 2018, 25 in 2020 and 27 to 30 from 2021 (Ed, 13 Dec
# 2026: 'go back as far as we can'). Before reference year 2020 the EU counted recycling at an
# earlier point (material sent for recycling); from 2020 at the input to the recycling process.
FIRST_YEAR = 2010
CHECK_FROM = 2010

# EU-27 (Comtrade codes): the destination group 'other Member States of the EU'
EU27 = {40, 56, 100, 191, 196, 203, 208, 233, 246, 250, 276, 300, 348, 372, 380, 428, 440,
        442, 470, 528, 616, 620, 642, 703, 705, 724, 752}

# Materials scaled by packaging percentages: stream, group file, hidden stream (None = the group's routes)
SCALED = {
    "plastic": {"stream": "pkpla", "group": "plastic", "hidden": None, "code": "HS 3915"},
    "glass": {"stream": "pkgla", "group": "glass", "hidden": "gcullet", "code": "HS 7001"},
    "aluminium": {"stream": "pkalu", "group": "metals", "hidden": "al", "code": "HS 7602"},
}
# Packaging reported as sent abroad against customs exports (Against customs tab)
CHECKED = {
    "paper": {"group": "paper", "hidden": ["pkraft", "pbleach", "pmech", "pmixed"], "code": "HS 4707"},
    "plastic": {"group": "plastic", "hidden": None, "code": "HS 3915"},
    "glass": {"group": "glass", "hidden": ["gcullet"], "code": "HS 7001"},
    "aluminium": {"group": "metals", "hidden": ["al"], "code": "HS 7602"},
}


def load_ref():
    eu = json.loads((REF / "packaging_eurostat.json").read_text(encoding="utf-8"))
    uk = json.loads((REF / "packaging_uk.json").read_text(encoding="utf-8"))
    return eu, uk


def group_routes(doc, hidden):
    """The routes of one stream (or several summed as separate rows) from a group file."""
    if hidden is None:
        return doc["routes"]
    if isinstance(hidden, str):
        hidden = [hidden]
    return [r for h in hidden for r in doc["hidden"].get(h, [])]


def eu_members(year):
    """Partners in the 'other Member States of the EU' group: the UK counts until its
    transition period ended (reference years to 2020)."""
    return EU27 | {826} if year <= 2020 else EU27


def flows(routes, code, view, eu=EU27):
    """(tonnes to EU partners, tonnes to other partners) exported by one country, in one view."""
    to_eu = sum(r[3] for r in routes if r[0] == view and r[1] == code and r[2] in eu)
    other = sum(r[3] for r in routes if r[0] == view and r[1] == code and r[2] not in eu)
    return to_eu, other


def exports(routes, code, eu=EU27):
    """(tonnes to EU partners, tonnes to other partners, view) for one exporter, from its own
    report, or from its partners' reports when it reported nothing."""
    for view in (0, 1):
        to_eu, other = flows(routes, code, view, eu)
        if to_eu + other > 0:
            return to_eu, other, view
    return 0.0, 0.0, None


def split(pk_eu, pk_other, t_eu, t_other):
    """Packaging percentages (as fractions) for routes to EU-27 partners and to other partners."""
    total_pk, total_t = pk_eu + pk_other, t_eu + t_other
    if total_t <= 0:
        return None
    pooled = min(total_pk / total_t, 1.0)
    f_eu = pk_eu / t_eu if t_eu > 0 else (0.0 if pk_eu == 0 else None)
    f_other = pk_other / t_other if t_other > 0 else (0.0 if pk_other == 0 else None)
    if f_eu is None or f_other is None or f_eu > 1 or f_other > 1:
        return {"eu": pooled, "other": pooled, "pooled": True}
    return {"eu": f_eu, "other": f_other, "pooled": False}


def reported_years(eu, uk, material="plastic"):
    """{ISO3: {year: (packaging to EU, packaging to others, source)}} for one material."""
    out = {}
    for iso, mats in eu["data"].items():
        if iso == "EU27":
            continue
        for y, ops in (mats.get(material) or {}).items():
            if "other_eu" in ops or "outside_eu" in ops:
                out.setdefault(iso, {})[int(y)] = (ops.get("other_eu") or 0.0, ops.get("outside_eu") or 0.0, "eurostat")
    for y, t in (uk.get("exported_t", {}).get(material) or {}).items():
        out.setdefault("GBR", {})[int(y)] = (None, t, "npwd")
    return out


def percentages(year, routes, iso_of, held):
    """{exporter code: {"eu", "other", "pooled", "year", "source", ...}} for one year's routes."""
    code_of = {v: k for k, v in iso_of.items()}
    out = {}
    for iso, years in held.items():
        code = code_of.get(iso)
        if code is None:
            continue
        use = [y for y in years if FIRST_YEAR <= y <= year]
        if not use:
            continue
        src_year = max(use)
        pk_eu, pk_other, source = years[src_year]
        # the percentage comes from the year it was reported, applied to this year's routes
        src_routes = routes[src_year] if src_year in routes else routes[year]
        t_eu, t_other, view = exports(src_routes, code, eu_members(src_year))
        if source == "npwd":       # no destination: one percentage for every route
            if t_eu + t_other <= 0:
                continue
            raw = pk_other / (t_eu + t_other)
            s = {"eu": min(raw, 1.0), "other": min(raw, 1.0), "pooled": True, "raw_eu": raw, "raw_other": raw}
        else:
            s = split(pk_eu, pk_other, t_eu, t_other)
            if s is None:
                continue
            # the reported percentages before any cap or pooling, to show the overshoot
            s.update(raw_eu=pk_eu / t_eu if t_eu > 0 else None, raw_other=pk_other / t_other if t_other > 0 else None)
        s.update(year=src_year, source=source, view=view, pk_eu=pk_eu, pk_other=pk_other,
                 t_eu=round(t_eu, 1), t_other=round(t_other, 1))
        out[code] = s
    return out


def scale(routes, pct, eu=EU27):
    out = []
    for v, ex, rc, t, usd, est in routes:
        s = pct.get(ex)
        if not s:
            continue
        f = s["eu"] if rc in eu else s["other"]
        if f <= 0:
            continue
        out.append([v, ex, rc, round(t * f, 2), round(usd * f), est])
    return out


# Materials and operations on the Reported tab, in the order shown
REPORTED_MATERIALS = ["all", "paper", "plastic", "glass", "aluminium", "steel", "metal", "wood"]
REPORTED_OPS = ["generated", "recycled", "in_country", "other_eu", "outside_eu"]
# National customs lines held back from the page: Japan's PET line found tables for two years only,
# and its 2020 table (332 kt to China) needs checking against Japan Customs before it is shown
LINES_HELD = {"jp_pet"}
# NPWD gross exports shown: steel's 'Gross Exported' is all steel scrap (about 4 Mt a year against
# 0.1-0.3 Mt of packaging), and aluminium (2014) and glass (2021) have single years far off the rest
GROSS_SHOWN = {"paper", "plastic"}
# Names for reporters that are not in the customs country lists
EXTRA_NAMES = {"TWN": "Taiwan", "LIE": "Liechtenstein", "ISL": "Iceland", "NOR": "Norway", "GBR": "United Kingdom"}


def reported_doc(eu, uk, names):
    """The packaging statistics as published: {country: {material: {year: {operation: tonnes}}}}."""
    data = {}
    for iso, mats in sorted(eu["data"].items()):
        for mat in REPORTED_MATERIALS:
            for y, ops in sorted((mats.get(mat) or {}).items()):
                row = {op: round(ops[op]) for op in REPORTED_OPS if ops.get(op) is not None}
                if row:
                    data.setdefault(iso, {}).setdefault(mat, {})[y] = row
    uk_doc = {k: {m: {y: round(t) for y, t in ys.items()} for m, ys in (uk.get(k) or {}).items()
                  if k == "exported_t" or m in GROSS_SHOWN}
              for k in ("exported_t", "gross_exported_t")}
    nm = {iso: names.get(iso) or EXTRA_NAMES.get(iso, iso) for iso in data}
    nm.update({"EU27": "EU-27", "GBR": names.get("GBR") or EXTRA_NAMES["GBR"]})
    return {"sources": {"eurostat": eu["source"], "npwd": uk["source"]}, "eurostat_updated": eu.get("updated"),
            "eurostat_downloaded": eu.get("downloaded"), "materials": REPORTED_MATERIALS, "operations": REPORTED_OPS,
            "eurostat": data, "uk": uk_doc, "names": nm}


def coverage(routes, pct):
    """{view: [customs exports from every exporter, from exporters with a packaging percentage]}
    (pct None: every exporter is covered)."""
    out = {}
    for v in (0, 1):
        world = sum(r[3] for r in routes if r[0] == v)
        cov = world if pct is None else sum(r[3] for r in routes if r[0] == v and r[1] in pct)
        out[str(v)] = [round(world), round(cov)]
    return out


def check_rows(material, routes_by_year, iso_by_year, held, gross=None):
    """Packaging reported as sent abroad beside customs exports, one row per country and year."""
    rows = []
    for iso, years in sorted(held.items()):
        for y, (pk_eu, pk_other, source) in sorted(years.items()):
            if y < CHECK_FROM or y not in routes_by_year:
                continue
            code = {v: k for k, v in iso_by_year[y].items()}.get(iso)
            if code is None:
                continue
            x_eu, x_other = flows(routes_by_year[y], code, 0, eu_members(y))
            m_eu, m_other = flows(routes_by_year[y], code, 1, eu_members(y))
            rows.append({"iso": iso, "year": y, "source": source,
                         "pk_eu": None if pk_eu is None else round(pk_eu),
                         "pk_other": None if source == "npwd" else round(pk_other),
                         "pk": round((pk_eu or 0) + pk_other),
                         "x_eu": round(x_eu), "x_other": round(x_other),
                         "m_eu": round(m_eu), "m_other": round(m_other)})
            if source == "npwd" and gross and str(y) in gross:
                rows[-1]["pk_gross"] = round(gross[str(y)])
    return rows


def main():
    eu, uk = load_ref()
    years = sorted(int(p.stem.split("_")[1]) for p in SITE_DATA.glob("paper_*.json"))
    groups = {g: {} for g in {"paper", "plastic", "glass", "metals"}}
    for g in groups:
        for y in years:
            p = SITE_DATA / f"{g}_{y}.json"
            if p.exists():
                groups[g][y] = sitefiles.read(p)
    iso_by_year = {}
    for y in years:
        m = {}
        for g in groups:
            if y in groups[g]:
                m.update({int(k): v[0] for k, v in groups[g][y]["countries"].items()})
        iso_by_year[y] = m
    held = {mat: reported_years(eu, uk, mat) for mat in set(SCALED) | set(CHECKED)}
    table = {}
    series = {"streams": {}, "coverage": {}}
    for y in years:
        paper = groups["paper"][y]
        hidden = {"pkpap": paper["hidden"].get("pkraft", [])}
        countries = {}
        for g in groups:
            if y in groups[g]:
                countries.update(groups[g][y]["countries"])
        year_pct = {}
        # customs exports of each material, all exporters and exporters with a packaging percentage,
        # by view (0 exporters' reports, 1 importers' reports): the coverage of each modelled stream
        cover = {"pkpap": coverage(hidden["pkpap"], None)}
        for mat, cfg in SCALED.items():
            docs = groups[cfg["group"]]
            if y not in docs:
                hidden[cfg["stream"]] = []
                continue
            routes = {yy: group_routes(d, cfg["hidden"]) for yy, d in docs.items()}
            pct = percentages(y, routes, iso_by_year[y], held[mat])
            hidden[cfg["stream"]] = scale(routes[y], pct, eu_members(y))
            cover[cfg["stream"]] = coverage(routes[y], pct)
            year_pct[mat] = {iso_by_year[y].get(c, str(c)): {k: (round(v * 100, 1) if k in ("eu", "other", "raw_eu", "raw_other") and v is not None else v)
                                                            for k, v in s.items()} for c, s in sorted(pct.items())}
        meta = dict(paper["meta"])
        meta.update(material="packaging", name="Packaging", code="HS 4707.10; HS 3915, 7001, 7602 (part)",
                    desc="Packaging waste: paper and card packaging (HS 4707.10), and plastic (HS 3915), glass "
                         "(HS 7001) and aluminium (HS 7602) packaging from exporters with packaging statistics",
                    packaging_source=f"{eu['source']}, downloaded {eu['downloaded']}; {uk['source']}",
                    coverage=cover)
        pl = groups["plastic"].get(y)
        doc = {"meta": meta, "countries": countries, "routes": [], "schemes": paper["schemes"],
               "aliases": paper.get("aliases", {}), "hidden": hidden,
               "reporting": (pl or paper).get("reporting", {})}
        sitefiles.write(SITE_DATA / f"packaging_{y}.json", doc)
        iso = {int(k): v[0] for k, v in countries.items()}
        for stream, rows in hidden.items():
            for v, ex, rc, t, _usd, _est in rows:
                cell = (series["streams"].setdefault(stream, {}).setdefault(str(v), {})
                        .setdefault(iso.get(ex, str(ex)), {}).setdefault(str(y), [0.0, 0.0]))
                cell[0 if rc in eu_members(y) else 1] += t
            series["coverage"].setdefault(stream, {})[str(y)] = cover.get(stream)
        table[str(y)] = year_pct
    (SITE_DATA / "packaging_percentages.json").write_text(
        json.dumps({"first_year": FIRST_YEAR, "sources": [eu["source"], uk["source"]], "years": table},
                   separators=(",", ":"), sort_keys=True), encoding="utf-8")
    for st in series["streams"].values():
        for v in st.values():
            for ex in v.values():
                for y, c in ex.items():
                    ex[y] = [round(c[0]), round(c[1])]
    names = {}
    for y in years:
        for g in groups:
            if y in groups[g]:
                names.update({v[0]: v[1] for v in groups[g][y]["countries"].values()})
    series["names"] = {i: names.get(i) or EXTRA_NAMES.get(i, i)
                       for st in series["streams"].values() for v in st.values() for i in v}
    (SITE_DATA / "packaging_series.json").write_text(json.dumps(series, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    check = {"from": CHECK_FROM, "sources": {"eurostat": eu["source"], "npwd": uk["source"]},
             "eurostat_updated": eu.get("updated"), "materials": {}}
    for mat, cfg in CHECKED.items():
        docs = groups[cfg["group"]]
        routes = {y: group_routes(d, cfg["hidden"]) for y, d in docs.items()}
        gross = (uk.get("gross_exported_t") or {}).get(mat) if mat in GROSS_SHOWN else None
        check["materials"][mat] = {"code": cfg["code"], "rows": check_rows(mat, routes, iso_by_year, held[mat], gross)}
    check["names"] = {r["iso"]: names.get(r["iso"]) or EXTRA_NAMES.get(r["iso"], r["iso"]) for m in check["materials"].values() for r in m["rows"]}
    (SITE_DATA / "packaging_check.json").write_text(
        json.dumps(check, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    (SITE_DATA / "packaging_reported.json").write_text(
        json.dumps(reported_doc(eu, uk, names), separators=(",", ":"), sort_keys=True), encoding="utf-8")
    lines_path = REF / "packaging_lines.json"
    if lines_path.exists():
        ln = json.loads(lines_path.read_text(encoding="utf-8"))
        keep = [k for k in ln["lines"] if k not in LINES_HELD]
        out = {"lines": {k: ln["lines"][k] for k in keep},
               "data": {k: {y: {p: round(t, 1) for p, t in v.items()} for y, v in ln["data"].get(k, {}).items()} for k in keep},
               "names": {p: names.get(p) or EXTRA_NAMES.get(p, p)
                         for k in keep for v in ln["data"].get(k, {}).values() for p in v}}
        (SITE_DATA / "packaging_lines.json").write_text(json.dumps(out, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    print(f"Wrote packaging_<year>.json for {years[0]} to {years[-1]}")


if __name__ == "__main__":
    main()
