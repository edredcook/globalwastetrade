"""Work out the "high case" for resolving the two sets of reports, from the site data.

    python pipeline/build_high_case.py

The high case is the mean of the exporter's and the importer's reports, plus the part
of the gap between them that points the same way year after year. Larger report takes
the higher of the two reports on every route, so it also counts gaps that cancel out:
goods sent on through Hong Kong and booked on three routes, trade inside the EU booked
to a different partner on each side, and shipments that fall in different years. The
high case keeps only the persistent part, which is where trade may really be missing.

For each route that both sides report, the gap d = importer's report - exporter's
report. Over every year, the route's persistence is |sum of d| / sum of |d|: 1 when
the same side always reports more, near 0 when the gaps swing both ways. In a year,
the high case is mean + persistence x (larger report - mean). Persistence is 0 (so the
high case equals the mean) for:
  - routes to or from mainland China or Hong Kong (re-exports booked on several routes),
  - routes between two EU members in that year (the United Kingdom to 2020),
  - years where the larger report's weight was estimated, by the reporter or by cleaning.

Writes site/data/highcase_<year>.json: {group: {"routes": {"ex>rc": persistence},
"hidden": {stream: {"ex>rc": persistence}}}}, routes with persistence 0 excluded, and
pipeline/reports/high_case.csv: world and high-income to middle- and low-income totals
per group, stream and year for exporters' reports, importers' reports, the mean,
Larger report and the high case (tonnes).
"""
import csv
import json
import re
from collections import defaultdict
from pathlib import Path

import sitefiles
SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
REPORTS = Path(__file__).resolve().parent / "reports"
SKIP = {"imputed", "polymers", "trends", "flows", "highcase", "packaging"}   # packaging goods are not waste
CHINA_HK = {156, 344}
EU27 = {40, 56, 100, 196, 203, 208, 233, 246, 251, 276, 300, 348, 372, 380, 428, 440,
        442, 470, 528, 616, 620, 642, 703, 705, 724, 752}


def in_eu(code, year):
    if code == 191:  # Croatia joined in July 2013
        return year >= 2013
    if code == 826:  # United Kingdom, to the end of the transition period
        return year <= 2020
    return code in EU27


def pairs(rows):
    """{(ex, rc): [exporter t, importer t, exporter reported, importer reported, exporter est, importer est]}"""
    p = defaultdict(lambda: [0.0, 0.0, 0, 0, 0, 0])
    for v, ex, rc, t, _usd, est in rows:
        ex, rc = int(ex), int(rc)
        if ex == rc:
            continue
        q = p[(ex, rc)]
        q[v] += t
        q[2 + v] = 1
        q[4 + v] = max(q[4 + v], est)
    return p


def persistence(by_year):
    """by_year: {year: pairs}. Returns {(ex, rc): persistence over all years}."""
    acc = defaultdict(lambda: [0.0, 0.0])
    for p in by_year.values():
        for k, q in p.items():
            if q[2] and q[3]:
                d = q[1] - q[0]
                acc[k][0] += d
                acc[k][1] += abs(d)
    return {k: abs(s) / a for k, (s, a) in acc.items() if a > 0}


def factor(key, q, year, pers):
    """Persistence used for one route in one year (0 = mean)."""
    if not (q[2] and q[3]) or q[0] == q[1]:
        return 0.0
    ex, rc = key
    if ex in CHINA_HK or rc in CHINA_HK:
        return 0.0
    if in_eu(ex, year) and in_eu(rc, year):
        return 0.0
    if q[4] if q[0] >= q[1] else q[5]:
        return 0.0
    return pers.get(key, 0.0)


def totals(p, year, pers, keep=lambda ex, rc: True):
    x = m = mean = larger = high = 0.0
    for key, q in p.items():
        if not keep(*key):
            continue
        a, b = q[0], q[1]
        x += a
        m += b
        if q[2] and q[3]:
            mu, hi = (a + b) / 2, max(a, b)
            mean += mu
            larger += hi
            high += mu + factor(key, q, year, pers) * (hi - mu)
        else:
            mean += max(a, b)
            larger += max(a, b)
            high += max(a, b)
    return x, m, mean, larger, high


def groups():
    found = defaultdict(list)
    for f in SITE_DATA.glob("*_*.json"):
        m = re.fullmatch(r"([a-z]+)_(\d{4})", f.stem)
        if m and m.group(1) not in SKIP:
            found[m.group(1)].append(int(m.group(2)))
    return {g: sorted(ys) for g, ys in found.items()}


def main():
    G = groups()
    out = defaultdict(dict)
    rows = []
    for g, years in sorted(G.items()):
        data = {y: sitefiles.read(SITE_DATA / f"{g}_{y}.json") for y in years}
        streams = {"": {y: d.get("routes", []) for y, d in data.items()}}
        for y, d in data.items():
            for k, r in (d.get("hidden") or {}).items():
                streams.setdefault(k, {})[y] = r
        for s, by_year_rows in streams.items():
            P = {y: pairs(r) for y, r in by_year_rows.items()}
            pers = persistence(P)
            for y, p in P.items():
                fac = {f"{ex}>{rc}": round(f, 2) for (ex, rc), q in p.items()
                       if (f := factor((ex, rc), q, y, pers)) >= 0.005}
                if fac:
                    slot = out[y].setdefault(g, {"routes": {}, "hidden": {}})
                    if s:
                        slot["hidden"][s] = fac
                    else:
                        slot["routes"] = fac
                inc = {int(c): v[2] for c, v in data[y]["countries"].items()}
                hl = lambda ex, rc: inc.get(ex) == "HIC" and inc.get(rc) in {"UMC", "LMC", "LIC"}
                for scope, keep in (("world", lambda ex, rc: True), ("hic_to_mlic", hl)):
                    t = totals(p, y, pers, keep)
                    if any(t):
                        rows.append([y, g, s or "main", scope] + [round(v, 1) for v in t])
    for y, o in out.items():
        (SITE_DATA / f"highcase_{y}.json").write_text(json.dumps(o, separators=(",", ":")))
    REPORTS.mkdir(exist_ok=True)
    with open(REPORTS / "high_case.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["year", "group", "stream", "scope", "exporters_t", "importers_t", "mean_t", "larger_t", "high_case_t"])
        w.writerows(sorted(rows))
    print(f"Wrote highcase files for {len(out)} years and {len(rows)} totals.")


if __name__ == "__main__":
    main()
