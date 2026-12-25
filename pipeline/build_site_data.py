"""Turn a raw Comtrade download into the site's data file and a check report.

    python pipeline/build_site_data.py --year 2023

Reads  pipeline/raw/comtrade_hs3915_<year>.json and pipeline/reference/*.json
Writes site/data/plastic_<year>.json, site/data/manifest.json
       and pipeline/reports/hs3915_<year>.md

Data rules (from the July 2026 audit):
- one record per reporter, flow and partner: use the partner-2 "World" total
  where the reporter gives one, otherwise sum the partner-2 detail;
- customs procedure and transport mode totals only (C00, mode 0);
- exporter-reported and importer-reported figures are kept apart, never added;
- trade with "World" and a country's trade with itself are left out.
"""
import argparse
import datetime as dt
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sitefiles  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / "pipeline" / "reference"
RAW = ROOT / "pipeline" / "raw"
REPORTS = ROOT / "pipeline" / "reports"
SITE_DATA = ROOT / "site" / "data"

# Comtrade codes whose map shape uses another M49 id in world-atlas.
MAP_ID = {"842": "840", "251": "250", "699": "356", "757": "756", "579": "578", "490": "158"}
NAMES = {"490": "Taiwan", "842": "United States"}
WORLD = 0


def s(v):
    # Comtrade pads some codes in older years ("0 " for mosCode), so strip.
    return "" if v is None else str(v).strip()


def is_total(r):
    return s(r.get("customsCode")) in ("C00", "") and s(r.get("motCode")) in ("0", "") \
        and s(r.get("mosCode")) in ("0", "")


def tonnes(r):
    w = r.get("netWgt")
    if w in (None, 0) and s(r.get("qtyUnitAbbr")).lower() == "kg":
        w = r.get("qty")
    # Monthly records without a net weight sometimes give it as the alternative quantity, in kg (unit 8).
    if w in (None, 0) and r.get("altQtyUnitCode") == 8:
        w = r.get("altQty")
    return (w or 0) / 1000.0


def select(rows):
    """One figure per (reporter, flow, partner). Returns dict key -> record."""
    groups = defaultdict(list)
    for r in rows:
        flow = s(r.get("flowCode"))
        rep, par = int(r["reporterCode"]), int(r["partnerCode"])
        if flow not in ("X", "M") or par == WORLD or rep == par:
            continue
        if not is_total(r):
            continue
        groups[(rep, flow, par)].append(r)
    out = {}
    for key, rs in groups.items():
        world = [r for r in rs if int(r.get("partner2Code") or 0) == WORLD]
        if world:
            # Duplicates of the World row can occur; take the largest weight.
            r = max(world, key=tonnes)
            pick, basis = [r], "partner2 World"
        else:
            pick, basis = rs, "partner2 detail summed"
        t = sum(tonnes(r) for r in pick)
        usd = sum(r.get("primaryValue") or 0 for r in pick)
        est = any(bool(r.get("isNetWgtEstimated")) for r in pick)
        if t <= 0 and usd <= 0:
            continue
        out[key] = {"t": t, "usd": usd, "est": est, "basis": basis, "rows": pick}
    return out


def view_medians(selected):
    """Median US$ per tonne for each flow, from records with both weight and value."""
    med = {}
    for flow in ("X", "M"):
        uv = sorted(v["usd"] / v["t"] for (r, f, p), v in selected.items() if f == flow and v["t"] > 0 and v["usd"] > 0)
        med[flow] = uv[len(uv) // 2] if uv else None
    return med


def clean(selected, factor=10.0, gross=100.0, replace_est=None, decisions=None, price=None):
    """Repair weights in place. Returns a list of changes for the check report.

    E. Weights that Comtrade estimated for a reporter and flow listed in
       pipeline/reference/estimated_weights.json (replace_est maps (reporter, flow)
       to a method). "partner": take the partner's weight if its report is in range,
       otherwise value / that flow's median US$ per tonne. A number: value divided by
       that US$ per tonne (the reporter's own price in nearby years).

    A. No weight but a value: take the partner's weight if its mirror report is in
       range, otherwise weight = value / that flow's median US$ per tonne.
    B. US$ per tonne more than `factor` times away from the flow's median, and the
       partner's mirror report of the same route is within range: take the
       partner's weight. The value stays as reported.
    D. No usable partner report and US$ per tonne more than `gross` times away from
       the median (a units error, such as 2.4 Mt of clothing at US$1 a tonne):
       weight = value / that flow's median US$ per tonne.
    C. Other out-of-range records are left as reported and listed.
    F. A rule C record that pipeline/reference/record_decisions.json marks
       "weight_from_value" (decisions maps (reporter, flow, partner) to the action):
       weight = value / that flow's median US$ per tonne.
    Two more actions in that file come before every rule. "as_reported": the record stays as
       it was reported, with no weight if none was given. "partner_weight": the weight comes
       from the partner's own report, whatever its price (rule F).
    price: a fixed US$ per tonne used in place of both flows' medians (ships for breaking,
       valued at a scrap price per tonne); Comtrade's own weight estimates are then replaced
       by value / price too (rule E).
    Re-estimated weights are marked est = 2 (1 means the reporter estimated it).
    A rule F record's partner is compared with the F record as reported, so the
    reviewed estimate is not passed on to the other side of the route.
    """
    med = view_medians(selected)
    if price:
        med = {"X": price, "M": price}
    changes = []

    def in_range(v, flow):
        m = med[flow]
        return m and v["t"] > 0 and v["usd"] > 0 and m / factor <= v["usd"] / v["t"] <= m * factor

    replace_est = replace_est or {}
    decisions = decisions or {}
    reported = {k: dict(selected[k]) for k in decisions if k in selected}
    for (rep, flow, par), v in selected.items():
        m = med[flow]
        if not m:
            continue
        mflow = "M" if flow == "X" else "X"
        mirror = selected.get((par, mflow, rep))
        if (par, mflow, rep) in decisions and mirror:
            mirror = reported[(par, mflow, rep)]
        action = decisions.get((rep, flow, par))
        if action == "as_reported":
            continue
        if action == "partner_weight" and mirror and mirror["t"] > 0:
            changes.append({"rule": "F", "key": (rep, flow, par), "old_t": v["t"], "new_t": mirror["t"], "usd": v["usd"]})
            v.update(t=mirror["t"], est=2, cleaned="weight from partner's report (reviewed)")
            continue
        how_e = replace_est.get((rep, flow))
        if price and how_e is None:
            how_e = price
        if how_e is not None and v["est"] and v["usd"] > 0:
            if how_e == "partner" and mirror and in_range(mirror, mflow):
                new, how = mirror["t"], "Comtrade estimate replaced by partner's weight"
            elif how_e == "partner":
                new, how = v["usd"] / m, "Comtrade estimate replaced by value at the median US$ per tonne"
            elif price and how_e == price:
                new, how = v["usd"] / price, "Comtrade estimate replaced by value at the scrap price per tonne"
            else:
                new, how = v["usd"] / float(how_e), "Comtrade estimate replaced by value at the reporter's usual US$ per tonne"
            changes.append({"rule": "E", "key": (rep, flow, par), "old_t": v["t"], "new_t": new, "usd": v["usd"]})
            v.update(t=new, est=2, cleaned=how)
            continue
        if v["t"] <= 0 and v["usd"] > 0:
            if mirror and in_range(mirror, mflow):
                new, how = mirror["t"], "weight from partner's report"
            else:
                new, how = v["usd"] / m, "weight estimated from value"
            changes.append({"rule": "A", "key": (rep, flow, par), "old_t": v["t"], "new_t": new, "usd": v["usd"]})
            v.update(t=new, est=2, cleaned=how)
            continue
        if v["t"] > 0 and v["usd"] > 0 and in_range(v, flow) and decisions.get((rep, flow, par)) == "weight_from_value":
            # A reviewed mistake can sit inside the usual range (within `factor` of the median).
            new = v["usd"] / m
            changes.append({"rule": "F", "key": (rep, flow, par), "old_t": v["t"], "new_t": new, "usd": v["usd"]})
            v.update(t=new, est=2, cleaned="weight estimated from value (reviewed)")
            continue
        if v["t"] <= 0 or v["usd"] <= 0 or in_range(v, flow):
            continue
        if mirror and in_range(mirror, mflow):
            changes.append({"rule": "B", "key": (rep, flow, par), "old_t": v["t"], "new_t": mirror["t"], "usd": v["usd"]})
            v.update(t=mirror["t"], est=2, cleaned="weight from partner's report")
        elif gross and not m / gross <= v["usd"] / v["t"] <= m * gross:
            new = v["usd"] / m
            changes.append({"rule": "D", "key": (rep, flow, par), "old_t": v["t"], "new_t": new, "usd": v["usd"]})
            v.update(t=new, est=2, cleaned="weight estimated from value")
        elif decisions.get((rep, flow, par)) == "weight_from_value":
            new = v["usd"] / m
            changes.append({"rule": "F", "key": (rep, flow, par), "old_t": v["t"], "new_t": new, "usd": v["usd"]})
            v.update(t=new, est=2, cleaned="weight estimated from value (reviewed)")
        else:
            changes.append({"rule": "C", "key": (rep, flow, par), "old_t": v["t"], "new_t": v["t"], "usd": v["usd"]})
    return changes, med


# Importers value goods CIF (with freight and insurance), exporters FOB. Importers' values
# are put on an FOB basis (Ed, 29 November 2026) with the CIF/FOB ratio observed among
# importers that report both: no distance or gravity model. Ratios outside 1 to 2 are
# treated as reporting errors and not used.
FOB_RANGE = (1.0, 2.0)
FOB_SOURCE = "; importers' values on an FOB basis: CIF divided by the median CIF/FOB ratio of importers reporting both"
FOB_MIN_REPORTERS = 5


def fob_ratio(selected):
    """(median CIF/FOB ratio, reporters used) over importers that give both values on
    the same records; (None, n) when fewer than FOB_MIN_REPORTERS do."""
    acc = defaultdict(lambda: [0.0, 0.0])
    for (rep, flow, par), v in selected.items():
        if flow != "M":
            continue
        for r in v["rows"]:
            c, f = r.get("cifvalue") or 0, r.get("fobvalue") or 0
            if c > 0 and f > 0:
                acc[rep][0] += c
                acc[rep][1] += f
    rs = sorted(c / f for c, f in acc.values() if FOB_RANGE[0] <= c / f <= FOB_RANGE[1])
    n = len(rs)
    if n < FOB_MIN_REPORTERS:
        return None, n
    return (rs[n // 2] if n % 2 else (rs[n // 2 - 1] + rs[n // 2]) / 2), n


def import_basis(v):
    """"FOB" (the importer reports FOB only), "both" (CIF and FOB on every record) or "CIF"."""
    rows = v["rows"]

    def near(x, pv):
        return abs(x - pv) <= max(1.0, 0.01 * abs(pv))

    if rows and all(not r.get("cifvalue") and r.get("fobvalue")
                    and near(r["fobvalue"], r.get("primaryValue") or 0) for r in rows):
        return "FOB"
    if rows and all((r.get("cifvalue") or 0) > 0 and (r.get("fobvalue") or 0) > 0
                    and near(r["cifvalue"], r.get("primaryValue") or 0) for r in rows):
        return "both"
    return "CIF"


def to_fob(selected, ratio):
    """Put importers' values on an FOB basis, in place, after cleaning (which compares each
    record with its own flow's prices). A record with both values takes its own FOB value;
    a CIF record is divided by ratio; FOB records stay. With no ratio, CIF records stay
    as reported. Returns counts per case."""
    n = {"own": 0, "ratio": 0, "fob": 0, "cif": 0}
    for (rep, flow, par), v in selected.items():
        if flow != "M" or v["usd"] <= 0:
            continue
        b = import_basis(v)
        if b == "FOB":
            n["fob"] += 1
            continue
        if b == "both":
            new = sum(r["fobvalue"] for r in v["rows"])
            n["own"] += 1
        elif ratio:
            new = v["usd"] / ratio
            n["ratio"] += 1
        else:
            n["cif"] += 1
            continue
        v["usd_cif"], v["usd"] = v["usd"], new
    return n


def fob_line(ratio, n_rep, counts):
    """Check-report line on the CIF to FOB conversion of importers' values."""
    if not any(counts.values()):
        return ""
    if ratio:
        head = f"Importers' values put on an FOB basis: CIF divided by {ratio:.3f}, the median ratio of {n_rep} importers reporting both"
    else:
        head = f"Importers' CIF values left as reported: only {n_rep} importers report both CIF and FOB"
    return (head + f". Records: {counts['own']:,} own FOB value, {counts['ratio']:,} divided by the ratio, "
            f"{counts['fob']:,} already FOB, {counts['cif']:,} left CIF.")


# Ships for breaking (HS 8908) are bought by weight at a scrap price per light displacement
# tonne, far below the price of ships traded as ships, so Comtrade's median US$ per tonne
# (12,000 to 31,000 in 2023) makes weights from value far too low. Their reference price is
# instead the scrap price paid that year: US$ per tonne over importers' records of at least
# 1,000 t that give their own weight (Ed, 29 November 2026).
SCRAP_CODES = {"890800"}
SCRAP_MIN_T, SCRAP_MIN_RECORDS = 1000.0, 5
SCRAP_RANGE = (100.0, 1500.0)   # World Bank (2010): US$120 to 700 per LDT over 1994-2009


def scrap_price(selected):
    """Quantity-weighted US$ per tonne of importers' own-weight records of at least
    SCRAP_MIN_T, or None with fewer than SCRAP_MIN_RECORDS or outside SCRAP_RANGE."""
    rs = [v for (rep, flow, par), v in selected.items()
          if flow == "M" and v["t"] >= SCRAP_MIN_T and v["usd"] > 0 and not v["est"]]
    if len(rs) < SCRAP_MIN_RECORDS:
        return None
    p = sum(v["usd"] for v in rs) / sum(v["t"] for v in rs)
    return p if SCRAP_RANGE[0] <= p <= SCRAP_RANGE[1] else None

def routes_from(selected):
    """Site format: [view, exporter, recipient, tonnes, usd, estimated]."""
    routes = []
    for (rep, flow, par), v in selected.items():
        view, ex, rc = (0, rep, par) if flow == "X" else (1, par, rep)
        routes.append([view, ex, rc, round(v["t"], 2), round(v["usd"]), int(v["est"])])
    routes.sort(key=lambda r: (r[0], -r[3]))
    return routes


def countries_for(routes, rows, ref, map_ids):
    used = {str(c) for r in routes for c in (r[1], r[2])}
    desc = {}
    for r in rows:
        desc[str(r["reporterCode"])] = (r.get("reporterISO"), r.get("reporterDesc"))
        desc[str(r["partnerCode"])] = (r.get("partnerISO"), r.get("partnerDesc"))
    # Keep every reference country, so the map can name places with no trade.
    out, new = dict(ref), []
    for c in sorted(used, key=int):
        if c in ref:
            continue
        iso, name = desc.get(c, (None, None))
        mid = MAP_ID.get(c, c.zfill(3))
        out[c] = [iso or "", NAMES.get(c, name or f"Code {c}"), "NS", mid if mid in map_ids else None]
        new.append(c)
    return out, new


# Municipal waste often moves at a gate fee, so a near-zero US$ per tonne can be
# genuine: rule D is not applied to it.
NO_RULE_D = {"382510"}

# Wastes with embedded plastic (plastic inside other materials). Each is selected and cleaned
# code by code with the same rules as HS 3915, then the codes are summed.
STREAMS = {
    "fibre": ["550510"],
    "clothing": ["6309"],
    "rags": ["6310"],
    "weee": ["854931", "854939"],   # HS 8549 exists from HS 2022
    "weeeo": ["854991", "854999"],
    "rdf": ["382510"],
    "paper": ["4707"],
    "tyres": ["401220"],
    "rubber": ["4004"],
}


# The other material groups. Each stream belongs to one group, which counts its whole
# quantity. "borrow" lists streams of other groups (already in plastic_<year>.json) that
# the group also shows: in full where they belong to it (textiles: clothing, rags,
# synthetic fibre; e-waste: assemblies and other electrical scrap), or as a share of
# them (metals in e-waste, paper and textiles in refuse-derived fuel), set on the page.
# Codes are HS as reported, so a stream lists the code of every HS edition reporters used
# since 2008 (pipeline/check_hs_editions.py checks them against Comtrade's code lists)
# (HS 8548.10 batteries until HS 2017, HS 8549.11-.19 from HS 2022); a reporter uses
# one edition a year, so summing them never counts the same trade twice.
# "raw" names a download shared by several groups (comtrade_<raw>_<year>.json), which keeps
# the number of Comtrade calls down; "shares" scales a stream to the part of it counted.
MATERIALS = {
    "paper": {
        "name": "Paper and card", "code": "HS 4707",
        "desc": "Recovered (waste and scrap) paper or paperboard",
        "streams": {"pkraft": ["470710"], "pbleach": ["470720"], "pmech": ["470730"], "pmixed": ["470790"]},
        "borrow": ["rdf"],
    },
    "metals": {
        "name": "Metals", "code": "HS 7204, 7404, 7602 and other metal waste and scrap",
        "desc": "Ferrous and non-ferrous metal waste and scrap",
        "streams": {
            "fe": ["720410", "720429", "720430", "720441", "720449", "720450"],
            "ss": ["720421"], "al": ["7602"], "cu": ["7404"], "pb": ["7802"], "zn": ["7902"],
            "ni": ["7503"], "sn": ["8002"],
            # 7112.10, .20, .90: HS 1996 and earlier (split into 7112.30 and 7112.91-.99 in HS 2002)
            # 7112.99 at US$1-15 per kg is circuit-board scrap, counted in E-waste
            "pm": ["711291", "711292", "711299@!1-15", "711210", "711220", "711290"],
            "om": ["810197", "810297", "810330", "810420", "810530", "810730", "810830", "810930",
                   "810931", "810939", "811020", "811213", "811222", "811252", "811261"],
            # Codes that hold the metal and its articles as well as its waste and scrap
            "omix": ["810600", "810610", "810690", "811100", "811231", "811241", "811292", "811300",
                     "811291"],  # 8112.91: HS 1996 and earlier, the same text as 8112.92
        },
        "borrow": ["weee", "weeeo"],
    },
    "textiles": {
        "name": "Textiles", "code": "HS 6309, 6310 and textile fibre waste",
        "desc": "Used clothing, rags and textile fibre waste",
        "streams": {"tartif": ["550520"], "tcotton": ["5202"], "twool": ["5103", "5104"],
                    "tsilk": ["5003", "530130"]},
        "borrow": ["clothing", "rags", "fibre", "rdf"],
    },
    "ewaste": {
        "name": "E-waste", "code": "HS 8549.21 to 8549.99; HS 7112.99 at US$1 to 15 per kg",
        "desc": "Electrical and electronic waste and scrap, and circuit-board scrap",
        "streams": {"eprec": ["854921", "854929"], "epcb": ["711299@1-15"]},
        "borrow": ["weee", "weeeo"],
    },
    # Batteries are not electrical and electronic equipment (Baldé et al. 2024, p. 20), so
    # they are a group of their own. HS 8548.10 held every type until HS 2017.
    "batteries": {
        "name": "Batteries", "code": "HS 8549.11 to 8549.19 (HS 8548.10 before 2022)",
        "desc": "Waste and scrap of batteries and accumulators",
        "streams": {"bpba": ["854911"], "bpbo": ["854912"], "bsort": ["854913"], "bunsort": ["854914"],
                    "both": ["854919"], "ball": ["854810"]},
        "borrow": [],
    },
    "glass": {
        "raw": "others", "name": "Glass", "code": "HS 7001",
        "desc": "Cullet and other waste and scrap of glass",
        "streams": {"gcullet": ["700100"]},
        "borrow": [],
    },
    # HS 4401.3 and 4401.4 change in every edition: HS 2007 has one code (4401.30); HS 2012 splits
    # off pellets (4401.31), its 4401.39 still holding loose sawdust and scrap; HS 2017 moves those
    # to 4401.40; HS 2022 splits briquettes (4401.32) and sawdust (4401.41) from the rest.
    "wood": {
        "raw": "others", "name": "Wood", "code": "HS 4401.31 to 4401.49, 4501.90",
        "desc": "Sawdust, wood waste and scrap, loose or agglomerated, and cork waste",
        "streams": {"wsaw": ["440130", "440140", "440141", "440149"], "wpellet": ["440131"],
                    "wagglo": ["440132", "440139"], "wcork": ["450190"]},
        "borrow": ["rdf"],
    },
    "slag": {
        "raw": "others", "name": "Slag and ash", "code": "HS 2618 to 2621 and other slag, ash and mineral waste",
        "desc": "Slag, dross, ash and residues from metal making and incineration",
        "streams": {"sgran": ["261800"], "sslag": ["261900"],
                    "sash": ["262011", "262019", "262021", "262029", "262030", "262040", "262060",
                             "262091", "262099", "711230",
                             "262020", "262050", "262090"],  # HS 1996 and earlier
                    # 2621.00: HS 1996 and earlier, before incineration ash had its own code
                    "sinc": ["262110"], "sother": ["262190", "262100"], "smac": ["251720"], "smica": ["252530"]},
        "borrow": [],
    },
    # Radioactive residues have their own code (2844.44) only from HS 2022.
    "hazardous": {
        "raw": "others", "name": "Hazardous", "code": "HS 2710.91, 2710.99, 3825.20 to 3825.69, 3006.92, 2844.44, 2844.50",
        "desc": "Waste oils, sewage sludge, clinical, chemical, pharmaceutical and radioactive waste",
        "streams": {"zoil": ["271091", "271099"], "zsludge": ["382520"], "zclin": ["382530"],
                    "zsolv": ["382541", "382549"], "zfluid": ["382550"], "zchem": ["382561", "382569"],
                    "zpharm": ["300692", "300680"],  # 3006.80 in HS 2002
                    "zrad": ["284444", "284450"]},
        "borrow": [],
    },
    "organic": {
        "raw": "others", "name": "Animal and organic", "code": "HS 0501, 0505.90, 0506.90, 0511.99, 1522, 4115.20",
        "desc": "Hair, feathers, bones, other animal waste, fat residues and leather waste",
        "streams": {"ohair": ["050100"], "ofeath": ["050590"], "obone": ["050690"], "oanim": ["051199"],
                    # 4110.00: leather waste in HS 1996 and earlier
                    "odegras": ["152200"], "oleather": ["411520", "411000"]},
        "borrow": [],
        # These codes hold products as well as waste: this share of each is counted (assumption).
        "shares": {"ohair": 0.8, "ofeath": 0.8, "obone": 0.8, "oanim": 0.8},
    },
    "ships": {
        "raw": "others", "name": "Ships for breaking", "code": "HS 8908",
        "desc": "Vessels and other floating structures for breaking up",
        "streams": {"vship": ["890800"]},
        "borrow": [],
    },
    # A group whose only stream is already in the plastic files: no download of its own.
    "rdf": {
        "name": "Refuse-derived fuel", "code": "HS 3825.10",
        "desc": "Municipal waste, prepared as fuel or otherwise",
        "streams": {},
        "borrow": ["rdf"],
    },
}

# A stream code can carry a price window in US$ per kg, applied to each cleaned record:
# "711299@1-15" keeps records priced from 1 to 15 US$/kg, "711299@!1-15" the rest.
# Circuit-board scrap is picked out of precious-metal scrap this way (Baldé et al. 2022,
# p. 22: "Prices between $1 to $15 USD/kg are typical for printed circuit board waste").
# Records with no weight stay on the "!" side. A record whose weight was taken from the partner's report is placed by
# the partner's price (window_record), so the two reports of a route stay in one stream (2026-12-25).
def code_window(spec):
    """'711299@1-15' -> ('711299', (1.0, 15.0, True)); a plain code -> (code, None)."""
    if "@" not in spec:
        return spec, None
    code, w = spec.split("@", 1)
    inside = not w.startswith("!")
    lo, hi = (float(x) for x in w.lstrip("!").split("-"))
    return code, (lo, hi, inside)


def in_window(v, win):
    lo, hi, inside = win
    kg = v["t"] * 1000
    ok = kg > 0 and lo <= v["usd"] / kg <= hi
    return ok if inside else not ok


def window_record(sel, key):
    """The record whose price places record key in a price window: its own, or its partner's where cleaning took the
    partner's weight (its own value then belongs to the weight that was replaced)."""
    rep, flow, par = key
    v = sel[key]
    if "partner" in (v.get("cleaned") or ""):
        return sel.get((par, "M" if flow == "X" else "X", rep), v)
    return v


def build_polymers(year, factor=10.0):
    """Build site/data/polymers_<year>.json: HS 3915 by polymer, six-digit routes.

    Reads pipeline/raw/comtrade_poly_<year>.json (annual returns) and, where it exists,
    comtrade_poly_<year>_monthly.json: reporters and flows with no annual return yet are
    taken from the months they have filed, each month cleaned on its own and summed.
    Rows: [view, exporter, recipient, tonnes by polymer (4), US$ by polymer (4)], in the
    order of polymers.KEYS. The site uses them only as shares of the HS 3915 routes.
    """
    from polymers import KEYS, CODES
    streams = {k: [CODES[k]] for k in KEYS}
    apath, mpath = RAW / f"comtrade_poly_{year}.json", RAW / f"comtrade_poly_{year}_monthly.json"
    annual = load(apath) if apath.exists() else {"meta": {}, "data": []}
    st, rules = mixed_streams(annual["data"], factor, streams)
    filed = {(int(r["reporterCode"]), s(r.get("flowCode"))) for r in annual["data"]}
    months, dl = [], annual["meta"].get("downloaded")
    if mpath.exists():
        mon = load(mpath)
        dl = dl or mon["meta"].get("downloaded")
        months = mon["meta"].get("months", [])
        by_p = defaultdict(list)
        for r in mon["data"]:
            if (int(r["reporterCode"]), s(r.get("flowCode"))) not in filed:
                by_p[s(r.get("period"))].append(r)
        for p in sorted(by_p):
            part, _ = mixed_streams(by_p[p], factor, streams)
            for k, rs in part.items():
                st[k] = st.get(k, []) + rs
    rows = {}
    for i, k in enumerate(KEYS):
        for v, ex, rc, t, usd, est in st.get(k, []):
            r = rows.setdefault((v, ex, rc), [v, ex, rc] + [0.0] * 4 + [0] * 4)
            r[3 + i] += t
            r[7 + i] += usd
    out = sorted(([*r[:3], *(round(x, 1) for x in r[3:7]), *(round(x) for x in r[7:])] for r in rows.values()),
                 key=lambda r: (r[0], -sum(r[3:7])))
    if not out:
        raise SystemExit(f"No HS 3915 six-digit routes for {year}; the site data was not changed.")
    meta = {"year": year, "keys": KEYS, "codes": ["HS " + CODES[k][:4] + "." + CODES[k][4:] for k in KEYS],
            "source": f"UN Comtrade API, HS as reported, downloaded {dl}; "
                      "same selection and cleaning as HS 3915, code by code",
            "built": dt.date.today().isoformat()}
    if months:
        meta["months"] = months
        meta["source"] += "; reporters with no annual return yet from the months they have filed"
    with open(SITE_DATA / f"polymers_{year}.json", "w", encoding="utf-8") as f:
        json.dump({"meta": meta, "routes": out}, f, separators=(",", ":"))
    # Check report: polymer totals beside HS 3915.
    plas = SITE_DATA / f"plastic_{year}.json"
    p3915 = totals(load(plas)["routes"]) if plas.exists() else None
    lines = [f"# HS 3915 by polymer, {year}: data check", "",
             meta["source"] + f". Built {meta['built']}.", "",
             "| Polymer | HS | Exporters' reports, t | Importers' reports, t | Cleaned A / B / D / C |", "|---|---|---:|---:|---|"]
    tv = {0: 0.0, 1: 0.0}
    for i, k in enumerate(KEYS):
        x = {v: sum(r[3 + i] for r in out if r[0] == v) for v in (0, 1)}
        tv[0] += x[0]
        tv[1] += x[1]
        ru = rules.get(k, {})
        lines.append(f"| {k} | {meta['codes'][i]} | {x[0]:,.0f} | {x[1]:,.0f} | "
                     f"{ru.get('A', 0)} / {ru.get('B', 0)} / {ru.get('D', 0)} / {ru.get('C', 0)} |")
    lines.append(f"| All four | | {tv[0]:,.0f} | {tv[1]:,.0f} | |")
    if p3915:
        lines.append(f"| HS 3915 on the site | | {p3915[0][1]:,.0f} | {p3915[1][1]:,.0f} | |")
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"polymers_{year}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote polymers_{year}.json: {len(out):,} routes" + (f", months {months}" if months else ""))


def material_codes(mat):
    """The HS codes to download for a group, each once (price windows stripped)."""
    out = []
    for cs in MATERIALS[mat]["streams"].values():
        for spec in cs:
            c = code_window(spec)[0]
            if c not in out:
                out.append(c)
    return out


def apply_shares(streams, shares):
    """Scale each listed stream's routes (tonnes and US$) to the share of it counted."""
    for k, f in shares.items():
        streams[k] = [[v, ex, rc, round(t * f, 2), round(usd * f), est] for v, ex, rc, t, usd, est in streams.get(k, [])]
    return streams


def raw_names():
    """Raw download names of the material groups: the group's own, or a file it shares."""
    return sorted({cfg.get("raw", m) for m, cfg in MATERIALS.items() if cfg["streams"]})


def raw_codes(name):
    """Every HS code fetched into comtrade_<name>_<year>.json."""
    return [c for m, cfg in MATERIALS.items() if cfg.get("raw", m) == name for c in material_codes(m)]


def reported_fractions(rows, scale, streams, used=None):
    """The part of each modelled reporter flow's tonnes that comes from the months it filed.

    scale: model_part_year.py's {"392X": f} (keys "<code>:392X" when the file has several codes):
    the reporter flow's months filed were multiplied by f to make a year, so 1 / f of its tonnes
    were reported and the rest modelled. streams: {stream: [code, ...]}; a stream with several
    codes takes each code's own scale, weighted by its tonnes, or by its value where the flow
    reported no weights (ships for breaking, India's exports). used: mixed_streams' cleaned records
    counted in each stream, so that a code split between streams by price (HS 7112.99) weighs in
    each with its own part only; without it, every record of the code counts. Returns {stream: {"392X": part}},
    only for reporter flows with some modelled tonnes; the site counts every other route as reported.
    """
    if not scale:
        return {}
    part = flow_parts(rows, streams, used, lambda code, key: 1 / (scale.get(key_of(scale, code, key), 1.0) or 1.0))
    out = {k: {key: round(x, 4) for key, x in p.items() if x < 0.99995} for k, p in part.items()}
    return {k: p for k, p in out.items() if p}


def key_of(d, code, key):
    """The key of a reporter flow in model_part_year.py's filed and scale."""
    return f"{code}:{key}" if any(":" in k for k in d) else key


def annual_parts(rows, filed, streams, used=None):
    """The part of each reporter flow's tonnes that comes from codes it filed an annual return for, where
    it has monthly returns for the stream's other codes: {stream: {"208X": 0.98}}. Without it the flow's
    tonnes all count as monthly returns. filed as in unscaled_flows; streams and used as in reported_fractions.
    """
    if not any(":" in k for k in filed or {}):   # one code in the file: a flow is all annual or all monthly
        return {}
    part = flow_parts(rows, streams, used, lambda code, key: 0 if f"{code}:{key}" in filed else 1)
    monthly = unscaled_flows(filed, streams, {})
    out = {k: {key: round(x, 4) for key, x in p.items() if key in set(monthly[k]) and round(x, 4) > 0}
           for k, p in part.items()}
    return {k: p for k, p in out.items() if p}


def flow_parts(rows, streams, used, of):
    """{stream: {"392X": part}}: of(code, "392X"), a part from 0 to 1, over the stream's codes, weighted
    by each code's tonnes, or by its value where the flow reported no weights."""
    by_code = defaultdict(list)
    for r in rows:
        by_code[s(r.get("cmdCode"))].append(r)
    out = {}
    for k, specs in streams.items():
        acc = defaultdict(lambda: [0.0, 0.0])
        value = defaultdict(lambda: [0.0, 0.0])
        for spec in specs:
            code = code_window(spec)[0]
            recs = select(by_code.get(code, [])) if used is None else used.get(k, {}).get(code, {})
            for (rep, flow, _), v in recs.items():
                key = f"{rep}{flow}"
                x = of(code, key)
                acc[key][0] += v["t"]
                acc[key][1] += v["t"] * x
                value[key][0] += v["usd"]
                value[key][1] += v["usd"] * x
        acc = {key: w if w[0] > 0 else value[key] for key, w in acc.items()}
        out[k] = {key: b / a for key, (a, b) in sorted(acc.items()) if a > 0}
    return out


def unscaled_flows(filed, streams, parts):
    """{stream: ["392X", ...]}: the reporter flows built from monthly returns whose months needed no
    scaling (reported_fractions gives them no part). Their tonnes are monthly returns, not annual ones.

    filed: model_part_year.py's {"392X": [months]} (keys "<code>:392X" when the file has several codes).
    """
    out = {}
    for k, specs in streams.items():
        codes = {code_window(spec)[0] for spec in specs}
        flows = {key.split(":")[-1] for key in filed or {} if ":" not in key or key.split(":")[0] in codes}
        out[k] = sorted(flows - set(parts.get(k, {})))
    return out


def mixed_streams(rows, factor=10.0, streams=None, prices=None, year=None, used=None):
    """Comtrade routes for each mixed stream, in the site's route format.

    prices: {code: US$ per tonne} to fall back on for SCRAP_CODES when this year's records
    give no scrap price (the last year that did).
    used: a dict to fill with the cleaned records counted in each stream, {stream: {code: records}},
    for reported_fractions.
    Returns ({stream: routes}, {stream: {"A": n, "B": n, "C": n, ...}}); a stream with a
    scrap code also gets "price": [code, US$ per tonne, "observed" | "carried"].
    """
    by_code = defaultdict(list)
    for r in rows:
        by_code[s(r.get("cmdCode"))].append(r)
    out, rules = {}, {}
    pooled = None
    for k, codes in (streams or STREAMS).items():
        merged = {}
        rules[k] = {"A": 0, "B": 0, "C": 0, "D": 0, "E": 0, "fob": {"own": 0, "ratio": 0, "fob": 0, "cif": 0}}
        for spec in codes:
            code, win = code_window(spec)
            sel = select(by_code.get(code, []))
            price = None
            if code in SCRAP_CODES:
                price, basis = scrap_price(sel), "observed"
                if price is None and (prices or {}).get(code):
                    price, basis = prices[code], "carried"
                if price:
                    rules[k]["price"] = [code, round(price, 1), basis]
            changes, _ = clean(sel, factor, None if code in NO_RULE_D else 100.0, price=price,
                               decisions=record_decisions(year, code) if year else None)
            if win:
                keep = {key for key in sel if in_window(window_record(sel, key), win)}
                changes = [c for c in changes if c["key"] in keep]
                sel = {key: v for key, v in sel.items() if key in keep}
            if used is not None:
                used.setdefault(k, {})[code] = sel
            for c in changes:
                rules[k][c["rule"]] = rules[k].get(c["rule"], 0) + 1
            ratio, _ = fob_ratio(sel)
            if ratio is None:
                if pooled is None:   # every code of the file together, when one code has too few
                    pooled = fob_ratio(select(rows))[0] or 0
                ratio = pooled or None
            for case, x in to_fob(sel, ratio).items():
                rules[k]["fob"][case] += x
            for v, ex, rc, t, usd, est in routes_from(sel):
                m = merged.setdefault((v, ex, rc), [v, ex, rc, 0.0, 0, 0])
                m[3] = round(m[3] + t, 2)
                m[4] += usd
                m[5] = max(m[5], est)
        out[k] = sorted(merged.values(), key=lambda r: (r[0], -r[3]))
    return out, rules


WB_ISO = {"S19": "TWN"}  # Comtrade's code for Taiwan
# Economies inside another reporter's customs figures: left out of the reporting count.
# (Puerto Rico, the US Virgin Islands, Monaco and Liechtenstein have no Comtrade code.)
COVERED = {"674": "380"}  # San Marino, in Italy's figures


def apply_income(countries, history, year):
    """Set each country's income group to the World Bank's group for this data year.

    Economies the World Bank lists, but left unclassified that year, get "NS".
    Places it never lists keep the group from countries.json.
    """
    last = str(min(year, history["years"][1]))
    changed = 0
    for c, v in countries.items():
        g = history["groups"].get(WB_ISO.get(v[0], v[0]))
        if g is None:
            continue
        new = g.get(last, "NS")
        if new != v[2]:
            countries[c] = [v[0], v[1], new] + v[3:]
            changed += 1
    return changed


def reporting(rows, ref, history, year):
    """Who filed a report for this code and year.

    X and M list the Comtrade codes of countries with any export or import record
    (the World total counts). universe lists every economy the World Bank classified
    that year, plus any other reporter: {code: [iso, name, map id]}.
    """
    rep = {"X": set(), "M": set()}
    for r in rows:
        f = s(r.get("flowCode"))
        if f in rep:
            rep[f].add(str(int(r["reporterCode"])))
    yr = str(min(year, history["years"][1]))
    universe = {}
    for c, v in ref.items():
        g = history["groups"].get(WB_ISO.get(v[0], v[0]), {}).get(yr)
        if c in COVERED and c not in rep["X"] and c not in rep["M"]:
            continue
        if g in ("HIC", "UMC", "LMC", "LIC") or c in rep["X"] or c in rep["M"]:
            universe[c] = [v[0], v[1], v[3]]
    return {"X": sorted(rep["X"] & universe.keys(), key=int), "M": sorted(rep["M"] & universe.keys(), key=int),
            "universe": dict(sorted(universe.items(), key=lambda kv: int(kv[0])))}


def totals(routes):
    t = defaultdict(lambda: [0, 0.0, 0.0, 0])
    for v, ex, rc, w, usd, est in routes:
        t[v][0] += 1
        t[v][1] += w
        t[v][2] += usd
        t[v][3] += est
    return t


def cleaning_section(changes, med, factor, names):
    flows = {"X": "exporters' reports", "M": "importers' reports"}
    rules = {"A": "No weight given: partner's weight, or value at the median US$ per tonne",
             "B": "US$ per tonne out of range: weight taken from the partner's report",
             "D": "US$ per tonne 100 times out, no usable partner report: value at the median US$ per tonne",
             "C": "US$ per tonne out of range, no usable partner report: left as reported",
             "E": "Comtrade's own weight estimate replaced (see pipeline/reference/estimated_weights.json)",
             "F": "Reviewed as a reporting mistake: value at the median US$ per tonne (see pipeline/reference/record_decisions.json)"}
    lines = ["## Cleaning", "",
             "Median US$ per tonne: " + ", ".join(f"{flows[f]} {m:,.0f}" for f, m in med.items() if m) +
             f". Out of range means more than {factor:g} times above or below the median.", "",
             "| Rule | Records | Tonnes before | Tonnes after |", "|---|---:|---:|---:|"]
    for k, label in rules.items():
        cs = [c for c in changes if c["rule"] == k]
        lines.append(f"| {label} | {len(cs):,} | {sum(c['old_t'] for c in cs):,.0f} | {sum(c['new_t'] for c in cs):,.0f} |")
    lines.append("")
    for k in ("E", "F", "B", "D", "C"):
        cs = sorted((c for c in changes if c["rule"] == k), key=lambda c: -max(c["old_t"], c["new_t"], c["usd"] / 1e4))[:25]
        if not cs:
            continue
        lines += [f"### Rule {k}, largest 25", "", "| Reporter | Flow | Partner | Tonnes before | Tonnes after | US$ | US$ per tonne as reported |",
                  "|---|---|---|---:|---:|---:|---:|"]
        for c in cs:
            rep, flow, par = c["key"]
            uv = c["usd"] / c["old_t"] if c["old_t"] else 0
            lines.append(f"| {names.get(str(rep), rep)} | {flow} | {names.get(str(par), par)} | {c['old_t']:,.1f} | {c['new_t']:,.1f} | {c['usd']:,.0f} | {uv:,.0f} |")
        lines.append("")
    return lines


def mixed_report(year, mixed, rules, streams=None, title="Wastes with embedded plastic",
                 lead="Whole stream tonnes, before any plastic share is applied.", baci_name="baci_mixed_streams"):
    """Mixed-stream totals per view, checked against BACI where we hold BACI figures."""
    if not mixed:
        return ""
    baci_path = REF / f"{baci_name}_{year}.json"
    baci = load(baci_path)["streams"] if baci_path.exists() else {}
    lines = ["", f"## {title}", "",
             lead
             + (" BACI is shown as a check only; the site uses Comtrade." if baci else ""), "",
             "| Stream | HS | Exporters' reports, t | Importers' reports, t | "
             + ("BACI, t | Exporters ÷ BACI | " if baci else "") + "Cleaned A / B / D / C |",
             "|---|---|---:|---:|" + ("---:|---:|" if baci else "") + "---|"]
    for k, codes in (streams or STREAMS).items():
        rs = mixed.get(k, [])
        x = sum(r[3] for r in rs if r[0] == 0)
        m = sum(r[3] for r in rs if r[0] == 1)
        row = f"| {k} | {', '.join(codes)} | {x:,.0f} | {m:,.0f} | "
        if baci:
            b = sum(r[2] for r in baci.get(k, []))
            row += f"{b:,.0f} | {x / b:.2f} | " if b else "0 | – | "
        r = rules.get(k, {})
        row += f"{r.get('A', 0)} / {r.get('B', 0)} / {r.get('D', 0)} / {r.get('C', 0)} |"
        lines.append(row)
    for k, r in rules.items():
        if r.get("price"):
            code, p, basis = r["price"]
            lines += ["", f"{k}: weights from value at a scrap price of US${p:,.0f} per tonne "
                          f"({'observed this year' if basis == 'observed' else 'carried from an earlier year'}); "
                          f"{r.get('E', 0)} Comtrade estimates replaced."]
    fob = {c: sum(r.get("fob", {}).get(c, 0) for r in rules.values()) for c in ("own", "ratio", "fob", "cif")}
    if any(fob.values()):
        lines += ["", f"Importers' values, records: {fob['own']:,} own FOB value, {fob['ratio']:,} CIF divided by "
                      f"each code's median CIF/FOB ratio, {fob['fob']:,} already FOB, {fob['cif']:,} left CIF."]
    return "\n".join(lines) + "\n"


EDITION_NAMES = {"H0": "HS 1992", "H1": "HS 1996", "H2": "HS 2002", "H3": "HS 2007",
                 "H4": "HS 2012", "H5": "HS 2017", "H6": "HS 2022", "H7": "HS 2028"}


def source_notes(rows, names):
    """Check-report lines on how reporters filed: HS edition, and imports valued FOB.

    Comtrade's "HS" data are as reported, so a year mixes editions. Importers normally
    value goods CIF (with freight and insurance) and exporters FOB; a few importers
    give FOB only. Older raw files lack these fields and give no lines.
    """
    ed = {"X": defaultdict(set), "M": defaultdict(set)}
    fob = set()
    for r in rows:
        f = s(r.get("flowCode"))
        if f not in ed:
            continue
        c = s(r.get("classificationCode"))
        if c:
            ed[f][c].add(int(r["reporterCode"]))
        if f == "M" and "cifvalue" in r and not r.get("cifvalue") and r.get("fobvalue") \
                and abs((r.get("primaryValue") or 0) - r["fobvalue"]) < 1:
            fob.add(int(r["reporterCode"]))
    lines = []
    if ed["X"] or ed["M"]:
        lines += ["## How reporters filed", "", "| HS edition | Exporters | Importers |", "|---|---:|---:|"]
        for c in sorted(set(ed["X"]) | set(ed["M"]), reverse=True):
            lines.append(f"| {EDITION_NAMES.get(c, c)} | {len(ed['X'][c])} | {len(ed['M'][c])} |")
        old = sorted({names.get(str(r), str(r)) for c, rs in ed["M"].items() if c != max(ed["M"] or ed["X"]) for r in rs} |
                     {names.get(str(r), str(r)) for c, rs in ed["X"].items() if c != max(ed["X"] or ed["M"]) for r in rs})
        if old:
            lines += ["", "On an older edition: " + ", ".join(old) + "."]
        lines.append("")
    h7 = ed["X"].get("H7", set()) | ed["M"].get("H7", set())
    if h7:
        # HS 2028 (from 1 January 2028) replaces 3915.10-.90 with Basel-aligned subheadings,
        # and adds HS 2028 codes no stream lists yet: see pipeline/check_hs_editions.py.
        lines += [f"**HS 2028:** {len(h7)} reporters filed in HS 2028. Map its new codes before trusting "
                  "the polymer split and any stream whose codes changed (pipeline/check_hs_editions.py).", ""]
    if fob:
        lines += ["Imports valued FOB, not CIF: " + ", ".join(sorted(names.get(str(r), str(r)) for r in fob)) + ".", ""]
    return lines


def report(year, raw_meta, rows, selected, routes, countries, new, prev, warn, changes=(), med=None, factor=10.0):
    t = totals(routes)
    names = {k: v[1] for k, v in countries.items()}
    views = {0: "Exporters' reports", 1: "Importers' reports"}
    detail = sum(1 for v in selected.values() if v["basis"] != "partner2 World")
    lines = [f"# HS 3915 plastic waste, {year}: data check", "",
             f"Downloaded {raw_meta.get('downloaded')} from the UN Comtrade API "
             f"({raw_meta.get('records', len(rows)):,} raw records). Built {dt.date.today().isoformat()}.", ""]
    if warn:
        lines += ["## Warnings", ""] + [f"- {w}" for w in warn] + [""]
    lines += ["## Totals", "", "| Reporter type | Routes | Tonnes | US$ | Weight estimated | Change in tonnes vs previous file |",
              "|---|---:|---:|---:|---:|---:|"]
    for v in (0, 1):
        n, w, usd, est = t[v]
        ch = ""
        if prev and prev.get(v):
            ch = f"{(w / prev[v] - 1):+.1%}" if prev[v] else ""
        lines.append(f"| {views[v]} | {n:,} | {w:,.0f} | {usd:,.0f} | {est:,} | {ch} |")
    lines += ["", f"Records built from partner-2 detail (no World total given): {detail:,}.", ""]
    lines += source_notes(rows, names)
    if med:
        lines += cleaning_section(changes, med, factor, names)
    if new:
        lines += ["## Countries not in the reference list", "",
                  "These get no income group or region until added to pipeline/reference.", ""]
        lines += [f"- {c}: {countries[c][1]} ({countries[c][0]})" for c in new] + [""]
    for v in (0, 1):
        lines += [f"## Largest 15 routes, {views[v].lower()}", "", "| From | To | Tonnes | US$ |", "|---|---|---:|---:|"]
        for r in [r for r in routes if r[0] == v][:15]:
            lines.append(f"| {names[str(r[1])]} | {names[str(r[2])]} | {r[3]:,.0f} | {r[4]:,.0f} |")
        lines.append("")
    return "\n".join(lines)


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def estimated_weights(year):
    """(reporter, flow) -> method for this year's entries in estimated_weights.json.
    An entry with "price_years" gets the reporter's own US$ per tonne for that flow,
    from the site data of those years (weights it reported itself)."""
    path = REF / "estimated_weights.json"
    if not path.exists():
        return {}
    out = {}
    for e in load(path)["replace"]:
        if e["year"] != year:
            continue
        how = e.get("method", "partner")
        if how == "own_price":
            view = 0 if e["flow"] == "X" else 1
            t = usd = 0.0
            for y in e["price_years"]:
                for v, ex, rc, w, u, est in load(SITE_DATA / f"plastic_{y}.json")["routes"]:
                    if v == view and (ex if view == 0 else rc) == e["reporter"] and est == 0 and ex != rc:
                        t += w
                        usd += u
            how = usd / t
        out[(e["reporter"], e["flow"])] = how
    return out


def record_decisions(year, cmd="3915"):
    """(reporter, flow, partner) -> action for this year's listed records of one HS code
    in pipeline/reference/record_decisions.json. A group without "cmd" is HS 3915."""
    path = REF / "record_decisions.json"
    if not path.exists():
        return {}
    out = {}
    for g in load(path)["groups"]:
        if cmd not in g.get("cmd", ["3915"]):
            continue
        for y, rep, flow, par in g.get("records", []):
            if y == year:
                out[(rep, flow, par)] = g["action"]
    return out


def scrap_prices(mat, year, back=5):
    """{code: US$ per tonne} from the nearest earlier site file of this group with an
    observed scrap price, for a year whose own records give none."""
    for y in range(year - 1, year - 1 - back, -1):
        p = SITE_DATA / f"{mat}_{y}.json"
        if p.exists():
            sp = load(p)["meta"].get("scrap_price", {})
            got = {c: v[0] for c, v in sp.items() if v[1] == "observed"}
            if got:
                return got
    return {}


def build_material(year, mat, factor=10.0, min_ratio=0.6):
    """Build site/data/<mat>_<year>.json for one of the other material groups.

    Reads pipeline/raw/comtrade_<mat>_<year>.json and, for the streams it borrows,
    site/data/plastic_<year>.json (so run the plastic build for that year first).
    The file has the same shape as plastic_<year>.json, with no "routes": every stream,
    the group's own and the borrowed ones, is under "hidden".
    """
    cfg = MATERIALS[mat]
    if not cfg["streams"]:
        return build_borrowed(year, mat)
    raw = load(RAW / f"comtrade_{cfg.get('raw', mat)}_{year}.json")
    codes = set(material_codes(mat))
    rows = [r for r in raw["data"] if s(r.get("cmdCode")) in codes]
    ref = load(REF / "countries.json")
    world = load(SITE_DATA / "world-110m.json")
    map_ids = {g.get("id") for g in world["objects"]["countries"]["geometries"]}
    used = {}
    own, rules = mixed_streams(rows, factor, cfg["streams"], scrap_prices(mat, year), year=year, used=used)
    apply_shares(own, cfg.get("shares", {}))
    ppath = SITE_DATA / f"plastic_{year}.json"
    plastic = sitefiles.read(ppath) if ppath.exists() else {"hidden": {}, "countries": {}, "meta": {}}
    borrowed = {k: plastic["hidden"].get(k, []) for k in cfg["borrow"]}
    hidden = {k: v for k, v in {**own, **borrowed}.items() if v}
    all_routes = [r for rs in hidden.values() for r in rs]
    countries, new = countries_for(all_routes, rows, {**ref, **plastic["countries"]}, map_ids)
    income = load(REF / "income_history.json")
    apply_income(countries, income, year)

    out_path = SITE_DATA / f"{mat}_{year}.json"
    warn = []
    own_t = {v: sum(r[3] for k in cfg["streams"] for r in own.get(k, []) if r[0] == v) for v in (0, 1)}
    prev = None
    if out_path.exists():
        old = sitefiles.read(out_path)
        prev = {v: sum(r[3] for k in cfg["streams"] for r in old["hidden"].get(k, []) if r[0] == v) for v in (0, 1)}
        for v in (0, 1):
            if prev[v] and own_t[v] < min_ratio * prev[v]:
                warn.append(f"View {v} tonnes fell to {own_t[v] / prev[v]:.0%} of the previous file.")
    if not any(own.values()):
        warn.append("No routes for this group's own streams.")

    m = raw["meta"]
    mine = {k: v for k, v in cfg["streams"].items() if k in hidden}
    parts = reported_fractions(rows, m.get("scale"), mine, used)
    data = {
        "meta": {
            "year": year, "material": mat, "name": cfg["name"], "code": cfg["code"], "desc": cfg["desc"],
            "source": f"UN Comtrade API, HS as reported, downloaded {m.get('downloaded')}; "
                      "partner-2 World totals, otherwise partner-2 detail summed",
            "built": dt.date.today().isoformat(),
            "income": f"{income['source']}; GNI data year {min(year, income['years'][1])}",
            "hidden_source": f"UN Comtrade API, downloaded {m.get('downloaded')}; same selection and cleaning as HS 3915",
        },
        "countries": countries,
        "routes": [],
        "schemes": load(REF / "region_schemes.json"),
        "aliases": load(REF / "aliases.json"),
        "hidden": hidden,
        "reporting": reporting(rows, ref, income, year),
    }
    if any(r["fob"]["own"] + r["fob"]["ratio"] for r in rules.values()):
        data["meta"]["source"] += FOB_SOURCE
    sp = {r["price"][0]: r["price"][1:] for r in rules.values() if r.get("price")}
    if sp:
        data["meta"]["scrap_price"] = sp
        data["meta"]["source"] += ("; ships' missing or estimated weights from value at the year's scrap price per tonne, "
                                   "US$ per tonne over importers' own-weight records of at least 1,000 t")
    if cfg.get("shares"):
        data["meta"]["shares"] = cfg["shares"]
    if m.get("modelled"):
        data["meta"].update(modelled=True, months=m.get("months"), modelled_share=m.get("modelled_share", 1.0))
        data["meta"]["source"] += "; modelled: " + m["method"]
        data["meta"]["hidden_source"] += "; modelled: " + m["method"]
        data["meta"]["hidden_monthly_flows"] = {
            **{k: v for k, v in plastic["meta"].get("hidden_monthly_flows", {}).items() if k in borrowed},
            **unscaled_flows(m.get("filed"), mine, parts)}
        data["meta"]["hidden_annual_part"] = {
            **{k: v for k, v in plastic["meta"].get("hidden_annual_part", {}).items() if k in borrowed},
            **annual_parts(rows, m.get("filed"), mine, used)}
    hp = {**{k: v for k, v in plastic["meta"].get("hidden_reported_part", {}).items() if k in borrowed},
          **parts}
    if hp:
        data["meta"]["hidden_reported_part"] = hp
    names = {k: v[1] for k, v in countries.items()}
    lines = [f"# {cfg['name']}, {year}: data check", "",
             f"Downloaded {m.get('downloaded')} from the UN Comtrade API ({m.get('records', len(rows)):,} raw records). "
             f"Built {dt.date.today().isoformat()}.", ""]
    if warn:
        lines += ["## Warnings", ""] + [f"- {w}" for w in warn] + [""]
    lines += ["## Totals of this group's own streams", "", "| Reporter type | Tonnes | Change vs previous file |", "|---|---:|---:|"]
    for v, lab in ((0, "Exporters' reports"), (1, "Importers' reports")):
        ch = f"{own_t[v] / prev[v] - 1:+.1%}" if prev and prev[v] else ""
        lines.append(f"| {lab} | {own_t[v]:,.0f} | {ch} |")
    notes = source_notes(rows, names)
    if notes:
        lines += [""] + notes[:-1]
    if new:
        lines += ["", "## Countries not in the reference list", ""] + [f"- {c}: {countries[c][1]} ({countries[c][0]})" for c in new]
    for v, lab in ((0, "exporters' reports"), (1, "importers' reports")):
        top = sorted((r for k in cfg["streams"] for r in own.get(k, []) if r[0] == v), key=lambda r: -r[3])[:15]
        lines += ["", f"## Largest 15 routes, {lab}", "", "| Stream | From | To | Tonnes | US$ |", "|---|---|---|---:|---:|"]
        st = {tuple(r): k for k in cfg["streams"] for r in own.get(k, [])}
        for r in top:
            lines.append(f"| {st.get(tuple(r), '')} | {names.get(str(r[1]), r[1])} | {names.get(str(r[2]), r[2])} | {r[3]:,.0f} | {r[4]:,.0f} |")
    lead = "Whole stream tonnes, code by code." + (
        " Counted share applied: " + ", ".join(f"{k} {f:.0%}" for k, f in cfg["shares"].items()) + "."
        if cfg.get("shares") else "")
    rep = "\n".join(lines) + "\n" + mixed_report(year, own, rules, cfg["streams"], f"{cfg['name']}: streams",
                                                  lead, f"baci_{mat}")
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"{mat}_{year}.md").write_text(rep, encoding="utf-8")
    if warn:
        print("\n".join(warn), file=sys.stderr)
        raise SystemExit(f"Checks failed for {mat} {year}; the site data was not changed. See the report.")
    sitefiles.write(out_path, data)
    print(f"Wrote {out_path}: {sum(len(v) for v in hidden.values()):,} routes in {len(hidden)} streams, {len(new)} new countries.")


def build_borrowed(year, mat):
    """Build site/data/<mat>_<year>.json for a group made only of streams in plastic_<year>.json.

    The routes are copied as built (same selection and cleaning). Who reported is read from
    the routes: the reporter of an exporter-reported route is its exporter, of an
    importer-reported route its importer.
    """
    cfg = MATERIALS[mat]
    ppath = SITE_DATA / f"plastic_{year}.json"
    if not ppath.exists():
        raise SystemExit(f"No plastic_{year}.json: build the plastic file for {year} first.")
    plastic = sitefiles.read(ppath)
    hidden = {k: plastic["hidden"][k] for k in cfg["borrow"] if plastic["hidden"].get(k)}
    if not hidden:
        raise SystemExit(f"Checks failed for {mat} {year}: no routes in plastic_{year}.json.")
    used = {str(c) for rs in hidden.values() for r in rs for c in (r[1], r[2])}
    countries = {c: v for c, v in plastic["countries"].items() if c in used}
    rows = [{"flowCode": "X" if r[0] == 0 else "M", "reporterCode": r[1] if r[0] == 0 else r[2]}
            for rs in hidden.values() for r in rs]
    pm = plastic["meta"]
    meta = {"year": year, "material": mat, "name": cfg["name"], "code": cfg["code"], "desc": cfg["desc"],
            "source": pm.get("hidden_source", pm.get("source", "")), "built": dt.date.today().isoformat(),
            "income": pm.get("income", ""), "hidden_source": pm.get("hidden_source", "")}
    for k in ("modelled", "months", "modelled_share"):
        if k in pm:
            meta[k] = pm[k]
    hp = {k: v for k, v in pm.get("hidden_reported_part", {}).items() if k in hidden}
    if hp:
        meta["hidden_reported_part"] = hp
    for f in ("hidden_monthly_flows", "hidden_annual_part"):
        if f in pm:
            meta[f] = {k: v for k, v in pm[f].items() if k in hidden}
    data = {"meta": meta, "countries": countries, "routes": [],
            "schemes": plastic.get("schemes") or load(REF / "region_schemes.json"),
            "aliases": plastic.get("aliases") or load(REF / "aliases.json"), "hidden": hidden,
            "reporting": reporting(rows, load(REF / "countries.json"), load(REF / "income_history.json"), year)}
    out_path = SITE_DATA / f"{mat}_{year}.json"
    sitefiles.write(out_path, data)
    print(f"Wrote {out_path}: {sum(len(v) for v in hidden.values()):,} routes from plastic_{year}.json.")


def add_streams(year, mat, name, factor=10.0):
    """Add streams to an existing site/data/<mat>_<year>.json from pipeline/raw/comtrade_<name>_<year>.json.

    For codes that join a group after its years were built: only the group's streams found
    in that download are (re)built, with the same selection and cleaning; the others are kept
    as built. The next full build of the group fetches every code and replaces this.
    """
    cfg = MATERIALS[mat]
    out_path = SITE_DATA / f"{mat}_{year}.json"
    data = sitefiles.read(out_path)
    raw = load(RAW / f"comtrade_{name}_{year}.json")
    rows = raw["data"]
    got = {s(r.get("cmdCode")) for r in rows}
    keys = {k: cs for k, cs in cfg["streams"].items() if got & {code_window(c)[0] for c in cs}}
    if not keys:
        raise SystemExit(f"No {mat} codes in comtrade_{name}_{year}.json.")
    used = {}
    own, rules = mixed_streams(rows, factor, keys, year=year, used=used)
    apply_shares(own, {k: f for k, f in cfg.get("shares", {}).items() if k in keys})
    data["hidden"].update({k: v for k, v in own.items() if v})
    hp = {k: v for k, v in data["meta"].get("hidden_reported_part", {}).items() if k not in keys}
    mine = {k: v for k, v in keys.items() if k in data["hidden"]}
    parts = reported_fractions(rows, raw["meta"].get("scale"), mine, used)
    hp.update(parts)
    if raw["meta"].get("modelled"):
        data["meta"].setdefault("hidden_monthly_flows", {}).update(unscaled_flows(raw["meta"].get("filed"), mine, parts))
        ann = {k: v for k, v in data["meta"].get("hidden_annual_part", {}).items() if k not in keys}
        data["meta"]["hidden_annual_part"] = {**ann, **annual_parts(rows, raw["meta"].get("filed"), mine, used)}
    if hp:
        data["meta"]["hidden_reported_part"] = hp
    else:
        data["meta"].pop("hidden_reported_part", None)
    world = load(SITE_DATA / "world-110m.json")
    map_ids = {g.get("id") for g in world["objects"]["countries"]["geometries"]}
    countries, new = countries_for([r for rs in own.values() for r in rs], rows, data["countries"], map_ids)
    apply_income(countries, load(REF / "income_history.json"), year)
    data["countries"] = countries
    sitefiles.write(out_path, data)
    rep = REPORTS / f"{mat}_{year}.md"
    if rep.exists():
        with open(rep, "a", encoding="utf-8") as f:
            f.write(mixed_report(year, own, rules, keys, f"{cfg['name']}: streams added from {name}",
                                 "Whole stream tonnes, code by code.", f"baci_{mat}"))
    print(f"Added {', '.join(keys)} to {out_path.name}: {sum(len(v) for v in own.values()):,} routes, {len(new)} new countries.")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--year", type=int, required=True)
    ap.add_argument("--material", choices=sorted(MATERIALS),
                    help="build one of the other material groups from comtrade_<material>_<year>.json")
    ap.add_argument("--add-from", metavar="NAME",
                    help="with --material: add the group's streams found in comtrade_NAME_<year>.json "
                         "to its existing site file, keeping the rest")
    ap.add_argument("--polymers", action="store_true",
                    help="build polymers_<year>.json (HS 3915 by polymer) from comtrade_poly_<year>.json")
    ap.add_argument("--cmd", default="3915")
    ap.add_argument("--outlier-factor", type=float, default=10.0,
                    help="US$ per tonne this many times above or below the median counts as out of range")
    ap.add_argument("--min-ratio", type=float, default=0.6,
                    help="stop if a view's tonnes fall below this share of the previous file")
    a = ap.parse_args()
    if a.polymers:
        return build_polymers(a.year, a.outlier_factor)
    if a.material and a.add_from:
        return add_streams(a.year, a.material, a.add_from, a.outlier_factor)
    if a.material:
        return build_material(a.year, a.material, a.outlier_factor, a.min_ratio)

    raw = load(RAW / f"comtrade_hs{a.cmd}_{a.year}.json")
    rows = raw["data"]
    ref = load(REF / "countries.json")
    schemes = load(REF / "region_schemes.json")
    aliases = load(REF / "aliases.json")
    world = load(SITE_DATA / "world-110m.json")
    map_ids = {g.get("id") for g in world["objects"]["countries"]["geometries"]}

    selected = select(rows)
    changes, med = clean(selected, a.outlier_factor, replace_est=estimated_weights(a.year),
                         decisions=record_decisions(a.year))
    ratio, n_rep = fob_ratio(selected)
    fob_counts = to_fob(selected, ratio)
    routes = routes_from(selected)
    mixed_path = RAW / f"comtrade_mixed_{a.year}.json"
    mixed, mixed_rules, mixed_meta = {}, {}, None
    if mixed_path.exists():
        m = load(mixed_path)
        mixed_meta = m["meta"]
        mixed_used = {}
        mixed, mixed_rules = mixed_streams(m["data"], a.outlier_factor, used=mixed_used)
        rows_for_names = rows + m["data"]
    else:
        rows_for_names = rows
    all_routes = routes + [r for rs in mixed.values() for r in rs]
    countries, new = countries_for(all_routes, rows_for_names, ref, map_ids)
    income = load(REF / "income_history.json")
    apply_income(countries, income, a.year)

    out_path = SITE_DATA / f"plastic_{a.year}.json"
    prev = None
    warn = []
    if out_path.exists():
        old = load(out_path)
        pt = totals(old["routes"])
        prev = {v: pt[v][1] for v in (0, 1)}
    t = totals(routes)
    for v in (0, 1):
        if t[v][0] < 300:
            warn.append(f"Only {t[v][0]} routes in view {v}.")
        if prev and prev[v] and t[v][1] < a.min_ratio * prev[v]:
            warn.append(f"View {v} tonnes fell to {t[v][1] / prev[v]:.0%} of the previous file.")

    data = {
        "meta": {
            "year": a.year,
            "code": f"HS {a.cmd}",
            "desc": "Waste, parings and scrap, of plastics",
            "source": f"UN Comtrade API, HS as reported, downloaded {raw['meta'].get('downloaded')}; "
                      "partner-2 World totals, otherwise partner-2 detail summed" + (FOB_SOURCE if ratio else ""),
            "built": dt.date.today().isoformat(),
            "income": f"{income['source']}; GNI data year {min(a.year, income['years'][1])}",
        },
        "countries": countries,
        "routes": routes,
        "schemes": schemes,
        "aliases": aliases,
        "hidden": {},
        "reporting": reporting(rows, ref, income, a.year),
    }
    if raw["meta"].get("modelled"):
        data["meta"]["modelled"] = True
        data["meta"]["months"] = raw["meta"].get("months")
        data["meta"]["modelled_share"] = raw["meta"].get("modelled_share", 1.0)
        data["meta"]["source"] += "; modelled: " + raw["meta"]["method"]
        # Which reporter flows were modelled from monthly returns ("392X"), and the national
        # sources whose months filled in, for the Explorer's Reporting coverage tab.
        data["meta"]["modelled_flows"] = sorted(raw["meta"].get("filed") or {})
        # The part of each modelled reporter flow's tonnes from months filed ({"392X": 0.82}); the rest is modelled.
        rf = reported_fractions(rows, raw["meta"].get("scale"), {"scrap": [a.cmd]})
        data["meta"]["reported_part"] = rf.get("scrap", {})
        nat = raw["meta"].get("national") or {}
        if nat:
            data["meta"]["national"] = {k: {"months": v.get("months", []), "reporter_flows": v.get("reporter_flows", 0)}
                                        for k, v in sorted(nat.items())}
    if mixed_meta:
        data["meta"]["hidden_source"] = (f"UN Comtrade API, downloaded {mixed_meta.get('downloaded')}; "
                                         "same selection and cleaning as HS 3915")
        if mixed_meta.get("modelled"):
            data["meta"]["hidden_source"] += "; modelled: " + mixed_meta["method"]
        data["hidden"] = {k: v for k, v in mixed.items() if v}
        mine = {k: v for k, v in STREAMS.items() if k in data["hidden"]}
        hp = reported_fractions(m["data"], mixed_meta.get("scale"), mine, mixed_used)
        if hp:
            data["meta"]["hidden_reported_part"] = hp
        if mixed_meta.get("modelled"):
            data["meta"]["hidden_monthly_flows"] = unscaled_flows(mixed_meta.get("filed"), mine, hp)
            data["meta"]["hidden_annual_part"] = annual_parts(m["data"], mixed_meta.get("filed"), mine, mixed_used)
    elif a.year >= 2019 and not raw["meta"].get("modelled"):
        warn.append("No mixed-stream download (comtrade_mixed_<year>.json); run fetch_comtrade.py --name mixed.")

    REPORTS.mkdir(exist_ok=True)
    rep = report(a.year, raw["meta"], rows, selected, routes, countries, new, prev, warn, changes, med, a.outlier_factor)
    if fob_line(ratio, n_rep, fob_counts):
        rep = rep.replace("\n## Cleaning", "\n" + fob_line(ratio, n_rep, fob_counts) + "\n\n## Cleaning", 1)
    rep += mixed_report(a.year, mixed, mixed_rules)
    (REPORTS / f"hs{a.cmd}_{a.year}.md").write_text(rep, encoding="utf-8")
    if warn:
        print("\n".join(warn), file=sys.stderr)
        raise SystemExit("Checks failed; the site data was not changed. See the report.")

    sitefiles.write(out_path, data)
    years = sorted(int(p.stem.split("_")[1]) for p in SITE_DATA.glob("plastic_*.json"))
    with open(SITE_DATA / "manifest.json", "w", encoding="utf-8") as f:
        json.dump({"latest": max(years), "years": years}, f)
    print(f"Wrote {out_path}: {len(routes):,} routes, {len(countries)} countries, {len(new)} new.")


if __name__ == "__main__":
    main()
