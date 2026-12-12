"""Packaging only: site/data/packaging_<year>.json, the Explorer's Packaging count.

    python pipeline/build_packaging.py

Run after build_site_data.py (it reads the paper and plastic group files) and before
build_trends.py (which builds the packaging streams' trends, flows and imputed routes).

Two streams, in the group-file format of the other material groups (sitefiles.py):

  pkpap  Paper and card packaging: every HS 4707.10 route (unbleached kraft, corrugated
         paper and paperboard), counted whole, for every exporter. In 2021 to 2024 the
         packaging paper that EU countries reported sending to other EU countries came to 99% to
         114% of their HS 4707.10 exports to the EU (Eurostat env_waspac against Comtrade).
  pkpla  Plastic packaging: each HS 3915 route from an exporter with packaging statistics,
         times that exporter's packaging percentage for the year and the destination group.
         Routes from other exporters are excluded.

Plastic packaging percentage (see percentages()):
  EU and EFTA exporters (Eurostat env_waspac, tonnes):
    routes to EU-27 partners      = 'Recycling in other Member States of the EU'
                                    / the exporter's HS 3915 exports to EU-27 partners
    routes to all other partners  = 'Recycling outside the EU'
                                    / the exporter's HS 3915 exports to other partners
  UK (Environment Agency, National Packaging Waste Database, no destination):
    every route                   = plastic packaging exported / the UK's HS 3915 exports
  The exports are the exporter's own report; the importers' reports of the same exporter are
  used only when the exporter reported nothing. A percentage above 100% for one destination group
  is replaced by the exporter's percentage for both groups together, and that is capped at 100%.
  Years from FIRST_YEAR; years after an exporter's last reported year use that year's percentage.

Also writes site/data/packaging_percentages.json: every percentage with its parts, for the
Explorer's pop-out and downloads.
"""
import json
from pathlib import Path

import sitefiles

SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
REF = Path(__file__).resolve().parent / "reference"

# Plastic packaging starts in 2021, the first year every EU and EFTA country reported packaging
# recycled abroad by destination group (22 countries in 2019, 25 in 2020, 27 to 30 from 2021).
FIRST_YEAR = 2021

# EU-27 (Comtrade codes): the destination group 'other Member States of the EU'
EU27 = {40, 56, 100, 191, 196, 203, 208, 233, 246, 250, 276, 300, 348, 372, 380, 428, 440,
        442, 470, 528, 616, 620, 642, 703, 705, 724, 752}

STREAMS = {
    "pkpap": {"name": "Paper and card packaging", "code": "HS 4707.10"},
    "pkpla": {"name": "Plastic packaging", "code": "HS 3915 (part)"},
}


def load_ref():
    eu = json.loads((REF / "packaging_eurostat.json").read_text(encoding="utf-8"))
    uk = json.loads((REF / "packaging_uk.json").read_text(encoding="utf-8"))
    return eu, uk


def exports(routes, code):
    """(tonnes to EU-27 partners, tonnes to other partners) for one exporter, from its own
    report, or from its partners' reports when it reported nothing."""
    for view in (0, 1):
        to_eu = sum(r[3] for r in routes if r[0] == view and r[1] == code and r[2] in EU27)
        other = sum(r[3] for r in routes if r[0] == view and r[1] == code and r[2] not in EU27)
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


def reported_years(eu, uk):
    """{ISO3: {year: (packaging to EU, packaging to others, source)}} for the plastic years held."""
    out = {}
    for iso, mats in eu["data"].items():
        if iso == "EU27":
            continue
        for y, ops in (mats.get("plastic") or {}).items():
            if "other_eu" in ops or "outside_eu" in ops:
                out.setdefault(iso, {})[int(y)] = (ops.get("other_eu") or 0.0, ops.get("outside_eu") or 0.0, "eurostat")
    for y, t in uk["plastic_exported_t"].items():
        out.setdefault("GBR", {})[int(y)] = (None, t, "npwd")
    return out


def percentages(year, routes, iso_of, held):
    """{exporter code: {"eu", "other", "pooled", "year", "source", ...}} for one year's HS 3915 routes."""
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
        t_eu, t_other, view = exports(src_routes, code)
        if source == "npwd":       # no destination: one percentage for every route
            if t_eu + t_other <= 0:
                continue
            f = min(pk_other / (t_eu + t_other), 1.0)
            s = {"eu": f, "other": f, "pooled": True}
        else:
            s = split(pk_eu, pk_other, t_eu, t_other)
            if s is None:
                continue
        s.update(year=src_year, source=source, view=view, pk_eu=pk_eu, pk_other=pk_other,
                 t_eu=round(t_eu, 1), t_other=round(t_other, 1))
        out[code] = s
    return out


def scale(routes, pct):
    out = []
    for v, ex, rc, t, usd, est in routes:
        s = pct.get(ex)
        if not s:
            continue
        f = s["eu"] if rc in EU27 else s["other"]
        if f <= 0:
            continue
        out.append([v, ex, rc, round(t * f, 2), round(usd * f), est])
    return out


def main():
    eu, uk = load_ref()
    held = reported_years(eu, uk)
    years = sorted(int(p.stem.split("_")[1]) for p in SITE_DATA.glob("paper_*.json"))
    plastic = {}
    for y in years:
        p = SITE_DATA / f"plastic_{y}.json"
        if p.exists():
            plastic[y] = sitefiles.read(p)
    routes = {y: d["routes"] for y, d in plastic.items()}
    table = {}
    for y in years:
        paper = sitefiles.read(SITE_DATA / f"paper_{y}.json")
        pl = plastic.get(y)
        iso_of = {int(k): v[0] for k, v in (pl or paper)["countries"].items()}
        pct = percentages(y, routes, iso_of, held) if pl else {}
        hidden = {"pkpap": paper["hidden"].get("pkraft", []),
                  "pkpla": scale(pl["routes"], pct) if pl else []}
        countries = dict(paper["countries"])
        if pl:
            countries.update(pl["countries"])
        meta = dict(paper["meta"])
        meta.update(material="packaging", name="Packaging", code="HS 4707.10; HS 3915 (part)",
                    desc="Packaging waste: paper and card packaging (HS 4707.10) and plastic packaging "
                         "(part of HS 3915, exporters with packaging statistics)",
                    packaging_source=f"{eu['source']}, downloaded {eu['downloaded']}; {uk['source']}")
        doc = {"meta": meta, "countries": countries, "routes": [], "schemes": paper["schemes"],
               "aliases": paper.get("aliases", {}), "hidden": hidden,
               "reporting": (pl or paper).get("reporting", {})}
        sitefiles.write(SITE_DATA / f"packaging_{y}.json", doc)
        table[str(y)] = {iso_of.get(c, str(c)): {k: (round(v * 100, 1) if k in ("eu", "other") else v)
                                               for k, v in s.items()} for c, s in sorted(pct.items())}
    (SITE_DATA / "packaging_percentages.json").write_text(
        json.dumps({"first_year": FIRST_YEAR, "sources": [eu["source"], uk["source"]], "years": table},
                   separators=(",", ":"), sort_keys=True), encoding="utf-8")
    print(f"Wrote packaging_<year>.json for {years[0]} to {years[-1]}")


if __name__ == "__main__":
    main()
