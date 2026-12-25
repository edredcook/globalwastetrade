"""Summarise every year's site data into trend files for the trend charts.

    python pipeline/build_trends.py

Writes site/data/trends.json for plastic waste (HS 3915) and
site/data/trends_<stream>.json for each waste that carries plastic amongst other
materials (whole-stream tonnes). For each figures view (0 = exporters' reports,
1 = importers' reports) and each year it stores world totals; per country, what it
sent abroad and received, in tonnes and US$; and tonnes between World Bank income
groups (exporter's group by recipient's group, using each year's classification).
The two views are kept apart and never added together. "hkcn" holds the trade between
Hong Kong and mainland China (both directions), which the pages take out when they
count Hong Kong as part of China.

It also writes site/data/completeness.json and completeness.csv: for HS 3915, who
reported exports and imports each year, and what partners recorded with those who did not;
and how each year's tonnes were built (annual returns, monthly returns scaled to a year,
imputed by method) with the national sources used; and "size", which weighs each economy by
its exports plus its imports (tonnes and US$: own reports, or imputed where it filed none)
or by its population (reference/population.json). completeness_hs_<stream>.json and .csv
do the same for every other stream (its HS codes, at whole tonnes); completeness_hs.json lists them.

It also writes site/data/flows.json and flows_<stream>.json: every route for every
year, per view, so the Trends page can filter by country, region and income group,
with the imputed routes for economies that did not report (see impute.py) kept apart
under "imputed". HS 3915 is also split by polymer (see polymers.py) into
trends_<polymer>.json and flows_<polymer>.json, reported and imputed routes alike.
site/data/imputed_<year>.json holds the same imputed routes for the
explorer, and manifest.json gets "default": the most recent year with normal coverage.
"""
import csv
import json
from collections import defaultdict
from pathlib import Path

from build_site_data import COVERED, MATERIALS, WB_ISO
from impute import impute
import polymers

import sitefiles
GROUPS = ["HIC", "UMC", "LMC", "LIC", "NS"]
HK_CN = {"344", "156"}  # Hong Kong and mainland China
SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
REF = Path(__file__).resolve().parent / "reference"


def oecd_members():
    """OECD membership by year for the site: Comtrade code -> accession year."""
    ref = json.loads((REF / "oecd_members.json").read_text(encoding="utf-8"))
    return {"members": {c: m["joined"] for c, m in sorted(ref["members"].items(), key=lambda kv: int(kv[0]))}}


def is_oecd(members, code, year):
    joined = members.get(str(code))
    return joined is not None and joined <= year


def summarise(years, per_year):
    """per_year: list of (routes, countries) for each year, routes in site format."""
    n = len(years)
    world = {v: {"t": [0] * n, "usd": [0] * n} for v in (0, 1)}
    countries = defaultdict(lambda: {v: defaultdict(lambda: [0] * n) for v in (0, 1)})
    groups = {v: [[[0] * len(GROUPS) for _ in GROUPS] for _ in range(n)] for v in (0, 1)}
    hkcn = {v: {"t": [0] * n, "usd": [0] * n} for v in (0, 1)}
    names = {}
    for i, (routes, cs) in enumerate(per_year):
        inc = {c: (v[2] if v[2] in GROUPS else "NS") for c, v in cs.items()}
        for v, ex, rc, t, usd, est in routes:
            if ex == rc:
                continue
            ex, rc = str(ex), str(rc)
            for c in (ex, rc):
                if c in cs:
                    names[c] = cs[c][:2]
            world[v]["t"][i] += t
            world[v]["usd"][i] += usd
            if {ex, rc} == HK_CN:
                hkcn[v]["t"][i] += t
                hkcn[v]["usd"][i] += usd
            countries[ex][v]["out_t"][i] += t
            countries[ex][v]["out_usd"][i] += usd
            countries[rc][v]["in_t"][i] += t
            countries[rc][v]["in_usd"][i] += usd
            groups[v][i][GROUPS.index(inc.get(ex, "NS"))][GROUPS.index(inc.get(rc, "NS"))] += t
    rnd = lambda xs: [round(x) for x in xs]
    return {
        "years": years,
        "world": {str(v): {k: rnd(s) for k, s in w.items()} for v, w in world.items()},
        "groups": GROUPS,
        "income_flows": {str(v): [[rnd(row) for row in m] for m in groups[v]] for v in (0, 1)},
        "hkcn": {str(v): {k: rnd(s) for k, s in w.items()} for v, w in hkcn.items()},
        "names": {c: names[c] for c in sorted(names, key=int)},
        "countries": {c: {str(v): {k: rnd(s) for k, s in ser.items()} for v, ser in vs.items()}
                      for c, vs in sorted(countries.items(), key=lambda kv: int(kv[0]))},
    }


INC_CODE = {"HIC": "H", "UMC": "U", "LMC": "M", "LIC": "L", "NS": "N"}


def packed(x):
    """A whole number from 10 up, two significant digits below. A small report has to survive the
    rounding: a report rounded to nothing would leave the other side's report to stand for the
    route alone, and the resolved total would differ from the Explorer map's and the data API's."""
    if x >= 10:
        return round(x)
    r = float(f"{x:.2g}") if x >= 0.0005 else 0
    return int(r) if r == int(r) else r


def flows(years, per_year, schemes, imputed=None, modelled=(), parts=None):
    """Compact route table. flows[view][i] is a flat list [ex, rc, tonnes, kUS$, ...] for
    year i, with ex and rc as indexes into codes. inc[k] holds one letter per year
    (H, U, M, L, N) for that year's World Bank group. parts[i] is that year's
    {"392X": part} (reported_part): reported_part[view][i] lists [reporter, part, ...] for
    the reporters whose routes are partly modelled; the rest of each such route was modelled."""
    codes = sorted({str(c) for routes in [r for r, _ in per_year] + list(imputed or []) for r in routes
                    for c in (r[1], r[2])}, key=int)
    idx = {c: k for k, c in enumerate(codes)}
    names, inc = {}, {c: ["N"] * len(years) for c in codes}
    for i, (_, cs) in enumerate(per_year):
        for c, v in cs.items():
            if c in idx:
                names[c] = v[:2]
                inc[c][i] = INC_CODE.get(v[2], "N")
    def pack(all_routes):
        out = {str(v): [[] for _ in years] for v in (0, 1)}
        for i, routes in enumerate(all_routes):
            # Reports that round to nothing are left out, unless the other side reports the route
            seen = {(str(r[1]), str(r[2])) for r in routes if round(r[3]) or round(r[4] / 1000)}
            for v, ex, rc, t, usd, *_ in routes:
                ex, rc = str(ex), str(rc)
                a, b = packed(t), packed(usd / 1000)
                if ex == rc or (a == 0 and b == 0) or (ex, rc) not in seen:
                    continue
                out[str(v)][i] += [idx[ex], idx[rc], a, b]
        return out
    res = {
        "years": years,
        "groups": GROUPS,
        "codes": codes,
        "names": [names.get(c, [c, "Code " + c]) for c in codes],
        "inc": ["".join(inc[c]) for c in codes],
        "regions": {k: [m.get(c, "") for c in codes] for k, m in schemes.items()},
        "modelled": list(modelled),
        "flows": pack([r for r, _ in per_year]),
    }
    if imputed is not None:
        res["imputed"] = pack(imputed)
    if parts and any(parts):
        rp = {str(v): [[] for _ in years] for v in (0, 1)}
        for i, pt in enumerate(parts):
            for key, p in sorted((pt or {}).items()):
                c, fl = key[:-1], key[-1]
                if c in idx and fl in "XM":
                    rp["0" if fl == "X" else "1"][i] += [idx[c], p]
        res["reported_part"] = rp
    return res


def rparts(files, key=None):
    """Each year's {"392X": part} for HS 3915 (key None) or for stream key, from the site files."""
    out = []
    for d in files:
        m = (d or {}).get("meta", {})
        out.append(m.get("reported_part") if key is None else (m.get("hidden_reported_part") or {}).get(key))
    return out


def default_year(comp):
    """The most recent year with normal coverage: no more economies without any
    report than 1.2 times the median of the five years before, and partner-only
    tonnes under 5% of world trade in both views."""
    best = None
    for i, y in enumerate(comp["years"]):
        none = comp["none"][i]
        if none is None:
            continue
        prev = sorted(x for x in comp["none"][max(0, i - 5):i] if x is not None)
        ok_n = not prev or none <= 1.2 * prev[len(prev) // 2]
        ok_t = all(comp["total_t"][v][i] and comp["partner_only_t"][v][i] <= 0.05 * comp["total_t"][v][i]
                   for v in ("0", "1"))
        if ok_n and ok_t:
            best = y
    return best or comp["years"][-1]


def population():
    """UN World Population Prospects, people on 1 July by ISO3 code and year (fetch_population.py)."""
    ref = json.loads((REF / "population.json").read_text(encoding="utf-8"))
    out = {iso: dict(zip(ref["years"], ps)) for iso, ps in ref["population"].items()}
    out["S19"] = out["TWN"]   # Comtrade's code for Taiwan
    out["ANT"] = {y: sum(out[c][y] for c in ("CUW", "SXM", "BES")) for y in ref["years"]}   # Netherlands Antilles, to 2010
    return out


def unclassified(years):
    """Economies missing from a year's reporting universe only because the World Bank left them
    unclassified: classified in an earlier and a later year, not in this one (Venezuela 2020 to 2024,
    Ethiopia 2024, Gibraltar 2008 and 2011 to 2014). Reporting coverage counts them. Places inside another
    country's returns, and economies the World Bank had not yet classified, stay out.
    One {code: [iso, name, map id]} per year."""
    hist = json.loads((REF / "income_history.json").read_text(encoding="utf-8"))
    ref = json.loads((REF / "countries.json").read_text(encoding="utf-8"))
    out = [{} for _ in years]
    for c, v in ref.items():
        g = hist["groups"].get(WB_ISO.get(v[0], v[0]))
        if not g or c in COVERED:
            continue
        first, last = int(min(g)), int(max(g))
        for i, y in enumerate(years):
            if first < y < last and str(y) not in g:
                out[i][c] = [v[0], v[1], v[3]]
    return out


def with_gaps(rep, gap):
    """A site file's "reporting" with that year's unclassified economies in its universe."""
    return rep and {**rep, "universe": {**gap, **rep["universe"]}}


STATUS = ("none", "x_only", "m_only")   # codes 0, 1, 2 in completeness "partial"


def completeness(years, data, imp, people):
    """Per year: counts of economies by reporting status, the tonnes only partners
    record, and one CSV row per economy.

    "size" sums the economies of each status by three sizes: t and usd are an economy's
    exports plus its imports, from its own reports where it filed them and from the imputed
    routes where it did not (never the two reports of one flow), and pop is its population.
    A shipment therefore counts at both ends, so the sums are weights, not world trade.
    "size_imputed" is the imputed part of t and usd, "unsized" the economies that reported
    neither and have nothing to impute, and "partial" lists each economy that did not report
    both directions: [code, status, t, usd, people]."""
    out = {"years": years, "universe": [], "both": [], "x_only": [], "m_only": [], "none": [],
           "partner_only_t": {"0": [], "1": []}, "total_t": {"0": [], "1": []}, "nonreporters": {"0": [], "1": []},
           "nonrep": {"0": [], "1": []}, "names": {},
           "size": {m: {"both": [], "one": [], "none": []} for m in ("t", "usd", "pop")},
           "size_imputed": {"t": [], "usd": []}, "unsized": [], "partial": [], "groups": {}}
    rows = []
    for i, (y, d, ir) in enumerate(zip(years, data, imp)):
        rp = d.get("reporting")
        if not rp:
            for k in ("universe", "both", "x_only", "m_only", "none"):
                out[k].append(None)
            for v in ("0", "1"):
                out["partner_only_t"][v].append(None)
                out["total_t"][v].append(None)
                out["nonreporters"][v].append([])
                out["nonrep"][v].append([])
            for by in out["size"].values():
                for a in by.values():
                    a.append(None)
            for a in out["size_imputed"].values():
                a.append(None)
            out["unsized"].append(None)
            out["partial"].append([])
            continue
        U, X, M = rp["universe"], set(rp["X"]), set(rp["M"])
        out["universe"].append(len(U))
        out["both"].append(len(X & M))
        out["x_only"].append(len(X - M))
        out["m_only"].append(len(M - X))
        out["none"].append(len(set(U) - X - M))
        sent, recv = defaultdict(float), defaultdict(float)   # partners' records: imports from c, exports to c
        own_x, own_m = defaultdict(float), defaultdict(float)
        usd_x, usd_m = defaultdict(float), defaultdict(float)
        imp_x, imp_m = defaultdict(float), defaultdict(float)
        iusd_x, iusd_m = defaultdict(float), defaultdict(float)
        tot = {0: 0.0, 1: 0.0}
        for v, ex, rc, t, usd, est in d["routes"]:
            ex, rc = str(ex), str(rc)
            if ex == rc:
                continue
            tot[v] += t
            if v == 1:
                sent[ex] += t
                own_m[rc] += t
                usd_m[rc] += usd
            else:
                recv[rc] += t
                own_x[ex] += t
                usd_x[ex] += usd
        for v, ex, rc, t, usd, *_ in ir:
            c = str(rc if v == 1 else ex)
            (imp_m if v == 1 else imp_x)[c] += t
            (iusd_m if v == 1 else iusd_x)[c] += usd
        # Exporters' view misses what importers record from countries with no export report;
        # importers' view misses what exporters record to countries with no import report.
        po0 = sum(t for c, t in sent.items() if c not in X)
        po1 = sum(t for c, t in recv.items() if c not in M)
        out["partner_only_t"]["0"].append(round(po0))
        out["partner_only_t"]["1"].append(round(po1))
        out["total_t"]["0"].append(round(tot[0]))
        out["total_t"]["1"].append(round(tot[1]))
        out["nonreporters"]["0"].append(sorted((c for c in U if c not in X), key=int))
        out["nonreporters"]["1"].append(sorted((c for c in U if c not in M), key=int))
        inc = d["countries"]
        wb = d.get("schemes", {}).get("wb", {})
        letter = lambda c: INC_CODE.get((inc.get(c) or [None, None, "NS"])[2], "N")
        # Per view, each non-reporter with its World Bank group and what partners recorded with it.
        for v, seen, rep in (("0", sent, X), ("1", recv, M)):
            out["nonrep"][v].append(sorted(([c, round(seen[c]), letter(c)] for c in U if c not in rep),
                                           key=lambda e: (-e[1], U[e[0]][1])))
        size = {m: dict.fromkeys(("both", "one", "none"), 0.0) for m in ("t", "usd", "pop")}
        part, unsized = [], 0
        # Sudan filed under an old code to 2011: its people count once, with the code that filed (listed last in U)
        holder = {iso: c for c, (iso, _, _) in U.items()}
        pop = {c: people[iso][y] if holder[iso] == c else 0 for c, (iso, _, _) in U.items()}
        for c, (iso, _, _) in U.items():
            t = own_x[c] + own_m[c] + imp_x[c] + imp_m[c]
            usd = usd_x[c] + usd_m[c] + iusd_x[c] + iusd_m[c]
            st = "both" if c in X and c in M else "one" if c in X or c in M else "none"
            for m, a in (("t", t), ("usd", usd), ("pop", pop[c])):
                size[m][st] += a
            if st != "both":
                out["groups"].setdefault(c, ["N"] * len(years))[i] = letter(c)
                part.append([c, 1 if c in X else 2 if c in M else 0, round(t), round(usd), pop[c]])
            unsized += st == "none" and not t and not usd
        for m, by in size.items():
            for st, a in by.items():
                out["size"][m][st].append(round(a))
        for m, a, b in (("t", imp_x, imp_m), ("usd", iusd_x, iusd_m)):
            out["size_imputed"][m].append(round(sum(a[c] + b[c] for c in U)))
        out["unsized"].append(unsized)
        out["partial"].append(sorted(part, key=lambda e: (-e[2], U[e[0]][1])))
        for c, (iso, name, _) in U.items():
            out["names"][c] = [iso, name, wb.get(c, "")]
            rows.append([y, c, iso, name, (inc.get(c) or [None, None, ""])[2],
                         "yes" if c in X else "no", "yes" if c in M else "no",
                         round(own_x[c]), round(own_m[c]), round(sent[c]), round(recv[c]),
                         round(imp_x[c]), round(imp_m[c]), round(usd_x[c]), round(usd_m[c]),
                         round(iusd_x[c]), round(iusd_m[c]), pop[c]])
    out["groups"] = {c: "".join(g) for c, g in sorted(out["groups"].items(), key=lambda kv: int(kv[0]))}
    out["names"] = dict(sorted(out["names"].items(), key=lambda kv: int(kv[0])))
    return out, rows


IMP_KEYS = {1: "partner", 2: "line", 3: "trend"}   # impute.py's methods


def built(years, data, imp):
    """How each year's HS 3915 tonnes were put together, per view: routes from annual returns,
    routes from monthly returns scaled to a full year (model_part_year.py, with national
    months where Comtrade had none yet) and imputed routes by method. Also, per year, the
    months modelled and the national sources used."""
    from model_part_year import SOURCE_NAMES
    out = {v: {k: [] for k in ("annual", "monthly", "scaled", "partner", "line", "trend")} for v in ("0", "1")}
    src = []
    for d, ir in zip(data, imp):
        m = d.get("meta", {})
        flows = m.get("modelled_flows")
        known = flows is not None or not m.get("modelled")
        mod = {f.split(":")[-1] for f in flows or []}
        # Older site files only say what share of reporter flows was modelled.
        allm = m.get("modelled") and flows is None and m.get("modelled_share", 1) >= 0.5
        # The part of each modelled reporter flow from months filed; files built before it was kept count
        # every modelled tonne as scaled.
        part = m.get("reported_part")
        # The part of a reporter flow with monthly returns that comes from codes with an annual return.
        ann = m.get("annual_part") or {}
        # Files built before the flows were kept: with every reporter flow modelled, none is an annual return.
        every = m.get("modelled") and flows is None and m.get("modelled_share") == 1
        acc = {"0": [0.0, 0.0, 0.0], "1": [0.0, 0.0, 0.0]}
        for v, ex, rc, t, *_ in d["routes"]:
            if str(ex) == str(rc):
                continue
            rep, fl = (ex, "X") if v == 0 else (rc, "M")
            key = f"{rep}{fl}"
            if part is not None and m.get("modelled"):
                # a reporter flow with no part had nothing scaled: an annual return, or months filed that needed no scaling
                p = part.get(key, 1)
                a = min(ann.get(key, 0), p) if key in part or key in mod or every else 1
                acc[str(v)][0] += t * a
                acc[str(v)][1] += t * (p - a)
                acc[str(v)][2] += t * (1 - p)
            elif allm or key in mod:
                acc[str(v)][2] += t
            else:
                acc[str(v)][0] += t
        for v in ("0", "1"):
            out[v]["annual"].append(round(acc[v][0]))
            out[v]["monthly"].append(round(acc[v][1]))
            out[v]["scaled"].append(round(acc[v][2]))
            by = defaultdict(float)
            for r in ir:
                if str(r[0]) == v:
                    by[IMP_KEYS.get(r[5], "trend")] += r[3]
            for k in IMP_KEYS.values():
                out[v][k].append(round(by[k]))
        nat = m.get("national")
        if nat is None:   # older site files name the national sources only in the source note
            nat = {k: {} for k, n in SOURCE_NAMES.items() if m.get("modelled") and n in m.get("source", "")}
        src.append({"modelled": bool(m.get("modelled")), "months": m.get("months") or [],
                    "modelled_share": m.get("modelled_share", 0) if m.get("modelled") else 0,
                    "flows_known": known, "national": {k: v.get("months", []) for k, v in nat.items()}})
    return out, src, SOURCE_NAMES


def code_coverage(key, years, srcs, routes, imp, people, gaps, own_meta=True, scale=1.0):
    """completeness_hs_<key>.json and .csv for one stream (a set of HS codes), like
    completeness.json for HS 3915. Reporting is about the codes as traded, so a stream
    the site counts at a share is put back to whole tonnes (scale = 1 / share).
    srcs[i] is the site file the stream sits in that year (or None): it gives the
    reporting universe, names and income groups. own_meta: that file's modelling notes
    belong to this stream's download. gaps: unclassified(years)."""
    data, ims = [], []
    up = lambda rs: [[r[0], r[1], r[2], r[3] * scale, r[4] * scale, r[5]] for r in rs] if scale != 1 else rs
    for d, rs, ir, gap in zip(srcs, routes, imp, gaps):
        if not d or not rs:
            data.append({"routes": [], "reporting": None, "countries": {}, "meta": {}})
            ims.append([])
            continue
        rs = up(rs)
        X = sorted({str(r[1]) for r in rs if r[0] == 0 and str(r[1]) != str(r[2])})
        M = sorted({str(r[2]) for r in rs if r[0] == 1 and str(r[1]) != str(r[2])})
        U = {**gap, **(d.get("reporting") or {}).get("universe", {})}
        for c in X + M:                       # a reporter outside the universe still counts
            if c not in U and c in d["countries"]:
                U[c] = list(d["countries"][c][:2]) + [c]
        meta = d.get("meta", {})
        hp = meta.get("hidden_reported_part") or {}
        part = hp.get(key) or {}
        if not own_meta:   # a stream from another download: only what the year as a whole says
            meta = {k: meta[k] for k in ("modelled", "months", "modelled_share") if k in meta}
        if "hidden_reported_part" in d.get("meta", {}):
            meta = {**meta, "reported_part": part}
        hm = d.get("meta", {}).get("hidden_monthly_flows")
        if hm is not None and key in hm:
            meta = {**meta, "reported_part": part, "modelled_flows": sorted(set(hm[key]) | set(part)),
                    "annual_part": (d["meta"].get("hidden_annual_part") or {}).get(key) or {}}
        data.append({"routes": rs, "reporting": {"universe": U, "X": [c for c in X if c in U], "M": [c for c in M if c in U]},
                     "countries": d["countries"], "schemes": d.get("schemes", {}), "meta": meta})
        ims.append(up(ir or []))
    # Imputed for the coverage chart only: the routes of the unclassified economies are not in the site's totals.
    own = in_use([(rs, None) for rs in (d["routes"] for d in data)],
                 impute(years, [d["routes"] for d in data], [set(g) for g in gaps]))
    comp, rows = completeness(years, data, [a + b for a, b in zip(ims, own)], people)
    del comp["nonreporters"]
    comp["imputed_t"] = {str(v): [round(sum(r[3] for r in rs if r[0] == v)) for rs in ims] for v in (0, 1)}
    comp["built_t"], comp["sources"], comp["source_names"] = built(years, data, ims)
    write(f"completeness_hs_{key}.json", comp)
    with open(SITE_DATA / f"completeness_hs_{key}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEAD)
        # economies with no trade of these codes at all that year are left out
        w.writerows(r for r in rows if r[5] == "yes" or r[6] == "yes" or any(r[7:-1]))
    return key


def joined(key, files, routes):
    """One year's site file for streams shown together as `key` (HS 7112.99 is split by price): the first
    file there is, with the part of each reporter flow that came from months filed taken over the streams'
    tonnes, each stream at its own part. files, routes: {stream: site file or None}, {stream: routes}."""
    d = next((f for f in files.values() if f), None)
    if not d:
        return d
    metas = {k: (f or {}).get("meta", {}) for k, f in files.items()}
    meta = {k: v for k, v in d["meta"].items() if k not in ("hidden_reported_part", "hidden_monthly_flows", "hidden_annual_part")}
    if any(f in m for m in metas.values() for f in ("hidden_reported_part", "hidden_annual_part")):   # a file with nothing scaled has no reported part
        acc = defaultdict(lambda: [0.0, 0.0, 0.0])
        for k, rs in routes.items():
            part, ann = ((metas[k].get(f) or {}).get(k) or {} for f in ("hidden_reported_part", "hidden_annual_part"))
            monthly = set((metas[k].get("hidden_monthly_flows") or {}).get(k, [])) | set(part)
            for v, ex, rc, t, *_ in rs:
                if str(ex) == str(rc):
                    continue
                f = f"{ex}X" if v == 0 else f"{rc}M"
                acc[f][0] += t
                acc[f][1] += t * part.get(f, 1)
                acc[f][2] += t * (ann.get(f, 0) if f in monthly else 1)
        meta["hidden_reported_part"] = {key: {f: b / a for f, (a, b, _) in sorted(acc.items()) if a > 0 and b < a * 0.99995}}
        meta["hidden_annual_part"] = {key: {f: c / a for f, (a, _, c) in sorted(acc.items()) if a > 0 and c > 0}}
    if any(k in (m.get("hidden_monthly_flows") or {}) for k, m in metas.items()):
        meta["hidden_monthly_flows"] = {key: sorted({f for k, m in metas.items()
                                                     for f in (m.get("hidden_monthly_flows") or {}).get(k, [])})}
    return {**d, "meta": meta}


CSV_HEAD = ["year", "comtrade_code", "iso3", "country", "income_group", "reported_exports", "reported_imports",
            "own_reported_exports_t", "own_reported_imports_t", "partners_report_imports_from_t",
            "partners_report_exports_to_t", "imputed_exports_t", "imputed_imports_t",
            "own_reported_exports_usd", "own_reported_imports_usd", "imputed_exports_usd", "imputed_imports_usd",
            "population"]


def write(name, out):
    with open(SITE_DATA / name, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)



def in_use(per, imk, share=0.05):
    """No imputed routes before a stream's codes came into use or after they were replaced
    (HS 8549 before 2022, HS 8548.10 after 2021): the years at either end in which the stream
    was reported at under `share` of its largest year. The same for years in between when the
    codes were out of use (sawdust, 2012 to 2016, when HS 4401.39 held it): under `share` of the
    largest year and under half the usual number of reporters."""
    tot = [sum(r[3] for r in rs if r[1] != r[2]) for rs, _ in per]
    top = max(tot) if tot else 0
    used = [i for i, t in enumerate(tot) if top and t >= share * top]
    if not used:
        return [[] for _ in imk]
    n = [len({(r[0], r[1 + r[0]]) for r in rs}) for rs, _ in per]
    usual = sorted(n[i] for i in used)[len(used) // 2]
    return [rs if used[0] <= i <= used[-1] and (i in used or n[i] >= usual / 2) else [] for i, rs in enumerate(imk)]


def filers(years):
    """For each year, (exporters, importers) that reported waste of any kind: every stream of every group."""
    out = []
    for y in years:
        got = (set(), set())
        for m in ("plastic", *MATERIALS):
            p = SITE_DATA / f"{m}_{y}.json"
            if not p.exists():
                continue
            d = sitefiles.read(p)
            for rs in (d["routes"], *d.get("hidden", {}).values()):
                for r in rs:
                    got[r[0]].add(str(r[1 + r[0]]))
        out.append(got)
    return out


def main():
    files = sorted(SITE_DATA.glob("plastic_*.json"), key=lambda p: int(p.stem.split("_")[1]))
    years = [int(p.stem.split("_")[1]) for p in files]
    data = [sitefiles.read(p) for p in files]
    schemes = data[-1]["schemes"]
    per = [(d["routes"], d["countries"]) for d in data]
    write("trends.json", summarise(years, per))
    universes = [set((d.get("reporting") or {}).get("universe", {})) for d in data]
    filed = filers(years)
    mostly = {y for y, d in zip(years, data) if d["meta"].get("modelled") and d["meta"].get("modelled_share", 1) >= 0.5}
    imp = impute(years, [d["routes"] for d in data], universes, filed, mostly)
    people = population()
    # Reporting coverage also counts the economies the World Bank left unclassified. What they traded is
    # imputed for that chart only: these routes are not in the site's imputed totals.
    gaps = unclassified(years)
    gimp = impute(years, [d["routes"] for d in data], [set(g) for g in gaps], filed, mostly)
    comp, rows = completeness(years, [{**d, "reporting": with_gaps(d.get("reporting"), g)} for d, g in zip(data, gaps)],
                              [a + b for a, b in zip(imp, gimp)], people)
    comp["imputed_t"] = {str(v): [round(sum(r[3] for r in rs if r[0] == v)) for rs in imp] for v in (0, 1)}
    comp["built_t"], comp["sources"], comp["source_names"] = built(years, data, imp)
    comp["default"] = default_year(comp)
    write("completeness.json", comp)
    # "modelled": mostly modelled from monthly returns; "part_modelled": some reporters modelled.
    modelled = [y for y in years if y in mostly]
    part = [y for y, d in zip(years, data) if d["meta"].get("modelled") and y not in modelled]
    mat_years = {m: [y for y in years if (SITE_DATA / f"{m}_{y}.json").exists()] for m in MATERIALS}
    write("manifest.json", {"latest": years[-1], "default": comp["default"], "years": years,
                            "modelled": modelled, "part_modelled": part,
                            "materials": {m: ys for m, ys in mat_years.items() if ys}})
    with open(SITE_DATA / "completeness.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(CSV_HEAD)
        w.writerows(rows)
    write("flows.json", flows(years, per, schemes, imp, modelled, rparts(data)))
    write("oecd.json", oecd_members())
    by_year = [{"plastic": rs} for rs in imp]
    # HS 3915 by polymer: every route, reported and imputed, split in its polymer shares.
    pidx = []
    for y in years:
        p = SITE_DATA / f"polymers_{y}.json"
        pidx.append(polymers.index(json.loads(p.read_text(encoding="utf-8"))["routes"]) if p.exists() else None)
    if any(pidx):
        rep = [polymers.split(d["routes"], ix) for d, ix in zip(data, pidx)]
        pim = [polymers.split(rs, ix) for rs, ix in zip(imp, pidx)]
        for k in polymers.KEYS:
            per = [(r[k], d["countries"]) for r, d in zip(rep, data)]
            write(f"trends_{k}.json", summarise(years, per))
            write(f"flows_{k}.json", flows(years, per, schemes, [m[k] for m in pim], modelled, rparts(data)))
    cov = {}   # stream -> (site files, routes, imputed routes, own download) for its reporting coverage
    streams = sorted({k for d in data for k in d.get("hidden", {})})
    for k in streams:
        per = [(d.get("hidden", {}).get(k, []), d["countries"]) for d in data]
        imk = in_use(per, impute(years, [r for r, _ in per], universes, filed, mostly))
        cov[k] = (data, [r for r, _ in per], imk, False)
        write(f"trends_{k}.json", summarise(years, per))
        write(f"flows_{k}.json", flows(years, per, schemes, imk, modelled, rparts(data, k)))
        for i, rs in enumerate(imk):
            if rs:
                by_year[i][k] = rs
    # The other material groups: <mat>_<year>.json, for the same years as plastic.
    done = set(streams)
    mats = []
    for mat, cfg in MATERIALS.items():
        mdata = []
        for i, y in enumerate(years):
            p = SITE_DATA / f"{mat}_{y}.json"
            mdata.append(sitefiles.read(p) if p.exists() else None)
        if not any(mdata):
            continue
        mats.append(mat)
        munis = [set((d.get("reporting") or {}).get("universe", {})) if d else set() for d in mdata]
        mimp = [{} for _ in years]
        for k in sorted({k for d in mdata if d for k in d["hidden"]}):
            if k in done:                       # borrowed from the plastic files: already built
                for i in range(len(years)):
                    if k in by_year[i]:
                        mimp[i][k] = by_year[i][k]
                continue
            per = [((d or {}).get("hidden", {}).get(k, []), (d or data[i])["countries"]) for i, d in enumerate(mdata)]
            imk = in_use(per, impute(years, [r for r, _ in per], munis, filed, mostly))
            cov[k] = (mdata, [r for r, _ in per], imk, True)
            write(f"trends_{k}.json", summarise(years, per))
            write(f"flows_{k}.json", flows(years, per, schemes, imk, modelled, rparts(mdata, k)))
            done.add(k)
            for i, rs in enumerate(imk):
                if rs:
                    mimp[i][k] = rs
        for y, d, mi in zip(years, mdata, mimp):
            if d:
                write(f"imputed_{mat}_{y}.json", mi)
    for y, d in zip(years, by_year):
        write(f"imputed_{y}.json", d)
    # Reporting coverage by HS code: every stream in its home group, at whole tonnes. HS 7112.99 is
    # split between precious metals and circuit boards by price, so the two are shown together.
    shares = {k: f for cfg in MATERIALS.values() for k, f in cfg.get("shares", {}).items()}
    if "pm" in cov and "epcb" in cov:
        a, b = cov.pop("pm"), cov.pop("epcb")
        cov["prec"] = ([joined("prec", {"pm": x, "epcb": y}, {"pm": p, "epcb": q})
                        for x, y, p, q in zip(a[0], b[0], a[1], b[1])], [x + y for x, y in zip(a[1], b[1])],
                       [x + y for x, y in zip(a[2], b[2])], False)
    keys = [code_coverage(k, years, *v[:3], people, gaps, own_meta=v[3], scale=1 / shares.get(k, 1))
            for k, v in sorted(cov.items()) if k != "paper"]   # paper: HS 4707 whole, shown by grade in the paper group
    write("completeness_hs.json", {"keys": keys})
    print(f"Wrote trends for {len(years)} years: plastic ({sum(1 for x in pidx if x)} years by polymer) and "
          f"{len(streams)} mixed streams ({', '.join(streams)}); "
          f"other groups: {', '.join(mats) or 'none'}.")


if __name__ == "__main__":
    main()
