"""Score how well each country's trade reports agree with its partners' reports, for the
"Reliability-weighted mean" way of resolving the two sets of reports.

    python pipeline/build_reliability.py

Every route is reported twice, once by the exporter and once by the importer, and the two
rarely match. The usual causes are ordinary: partners named differently (goods sent on
through a hub), shipments that cross the year end, codes chosen differently at each border,
and weights estimated from value. A high score (reports that differ more from partners' reports) is not a judgement on any country.

Method (after Gaulier and Zignago 2010, the BACI database, adapted to weights):
  1. Take every route that both sides report, in every waste stream on the site (each once:
     recovered paper as its four grades, not its total as well), over a five-year window centred on the year (modelled years are excluded). Routes whose
     weight was rebuilt from the partner's report in cleaning are excluded too.
  2. The disagreement on a route is d = ln(exporter's tonnes / importer's tonnes), capped
     at a factor of 10 either way. Its square is divided by the stream's typical value,
     so streams that are hard to report do not count against the countries that trade them.
  3. Each country gets one score s, fitted so that, route by route, the disagreement is
     close to s(exporter) + s(importer). Larger routes count more (square root of tonnes),
     and scores cannot be negative.
  4. Countries with few routes are pulled towards the typical score; no score falls below
     a tenth of the typical score, so neither report is ever dropped entirely.

Where both sides report, the resolved value is
    w * exporter's report + (1 - w) * importer's report,  w = s(importer) / (s(exporter) + s(importer)),
so the report of the country whose reports usually agree with its partners' counts more.
A country with no score gets the typical score.

Writes site/data/reliability.json: {"years": [...], "median": {year: s}, "scores": {year: {code: s}}}
with numeric Comtrade codes, and pipeline/reports/reliability.csv (year, code, country, score, routes).
"""
import csv
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import sitefiles
SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
REPORTS = Path(__file__).resolve().parent / "reports"
# packaging_<year>.json holds packaging goods, not waste (the hidden Packaging page)
SKIP = {"imputed", "polymers", "trends", "flows", "highcase", "packaging"}
CAP = math.log(10)
HALF_WINDOW = 2       # five years: the year and two either side
SHRINK = 20           # a country with 20 routes is pulled half way to the typical score
FLOOR = 0.1           # lowest score, as a share of the typical score
ITERATIONS = 200


def group_files():
    """{group: {year: path}} for the per-year country files."""
    found = defaultdict(dict)
    for f in SITE_DATA.glob("*_*.json"):
        m = re.fullmatch(r"([a-z]+)_(\d{4})", f.stem)
        if m and m.group(1) not in SKIP:
            found[m.group(1)][int(m.group(2))] = f
    return found


def stream_rows(found):
    """{stream: {year: rows}}, each stream once (a stream shown in two groups is the same data)."""
    out = defaultdict(dict)
    for g, years in found.items():
        for y, f in years.items():
            d = sitefiles.read(f)
            if d.get("routes"):
                out[g + ":routes"][y] = d["routes"]
            for k, rows in (d.get("hidden") or {}).items():
                if k == "paper":
                    continue   # the total of recovered paper, already here as its four grades
                out.setdefault(k, {}).setdefault(y, rows)
    return out


def pairs(rows):
    """{(ex, rc): [exporter t, importer t, rebuilt in cleaning]} for routes both sides report."""
    p = defaultdict(lambda: [0.0, 0.0, 0])
    for v, ex, rc, t, _usd, est in rows:
        ex, rc = int(ex), int(rc)
        if ex == rc:
            continue
        q = p[(ex, rc)]
        q[v] += t
        if est == 2:
            q[2] = 1
    return {k: q for k, q in p.items() if q[0] > 0 and q[1] > 0 and not q[2]}


def observations(streams, years):
    """Disagreement per route, scaled by its stream's typical disagreement, pooled by country pair.
    Returns {(ex, rc): [sum of weights, weighted sum of scaled squared disagreement, routes]}."""
    obs = defaultdict(lambda: [0.0, 0.0, 0])
    for by_year in streams.values():
        rows = []
        for y in years:
            for (ex, rc), (a, b, _) in pairs(by_year.get(y, [])).items():
                d = max(-CAP, min(CAP, math.log(a / b)))
                rows.append((ex, rc, d * d, math.sqrt((a + b) / 2)))
        sw = sum(r[3] for r in rows)
        typical = sum(r[2] * r[3] for r in rows) / sw if sw else 0
        if typical <= 0:
            continue
        for ex, rc, d2, w in rows:
            o = obs[(ex, rc)]
            o[0] += w
            o[1] += w * d2 / typical
            o[2] += 1
    return obs


def fit(obs):
    """Scores s >= 0 with disagreement ~ s(exporter) + s(importer), by weighted least squares
    (coordinate descent, which converges for this problem). Returns ({code: s}, {code: routes})."""
    by_c = defaultdict(list)
    n = defaultdict(int)
    for (ex, rc), (w, wy, k) in obs.items():
        y = wy / w
        by_c[ex].append((rc, w, y))
        by_c[rc].append((ex, w, y))
        n[ex] += k
        n[rc] += k
    s = {c: 0.5 for c in by_c}
    for _ in range(ITERATIONS):
        change = 0.0
        for c, lst in by_c.items():
            sw = sum(w for _, w, _ in lst)
            new = max(0.0, sum(w * (y - s[o]) for o, w, y in lst) / sw)
            change = max(change, abs(new - s[c]))
            s[c] = new
        if change < 1e-6:
            break
    return s, dict(n)


def median(xs):
    xs = sorted(xs)
    if not xs:
        return 0.5
    m = len(xs) // 2
    return xs[m] if len(xs) % 2 else (xs[m - 1] + xs[m]) / 2


def finish(s, n):
    """Pull countries with few routes towards the typical score and apply the floor."""
    med = median([v for c, v in s.items() if n.get(c, 0) >= SHRINK]) or median(list(s.values()))
    out = {}
    for c, v in s.items():
        k = n.get(c, 0)
        v = (k * v + SHRINK * med) / (k + SHRINK)
        out[c] = max(v, FLOOR * med)
    return out, med


def weight_on_exporter(scores, med, ex, rc):
    """Share of the resolved value taken from the exporter's report where both sides report."""
    se = scores.get(ex, med)
    si = scores.get(rc, med)
    return si / (se + si) if se + si > 0 else 0.5


def main():
    found = group_files()
    streams = stream_rows(found)
    flows = json.loads((SITE_DATA / "flows.json").read_text())
    years = flows["years"]
    modelled = set(flows.get("modelled", []))
    names = {}
    for f in found.get("plastic", {}).values():
        for c, v in json.loads(f.read_text())["countries"].items():
            names.setdefault(int(c), v[1] if len(v) > 1 else str(c))
    real = [y for y in years if y not in modelled]
    out = {"years": years, "median": {}, "scores": {}}
    rows = []
    for y in years:
        # Centre the window on the year; at the ends, take the nearest five observed years.
        win = sorted(real, key=lambda z: (abs(z - y), z))[:2 * HALF_WINDOW + 1]
        s, n = fit(observations(streams, win))
        sc, med = finish(s, n)
        out["median"][str(y)] = round(med, 4)
        out["scores"][str(y)] = {str(c): round(v, 4) for c, v in sorted(sc.items())}
        rows += [[y, c, names.get(c, ""), round(v, 4), n.get(c, 0)] for c, v in sorted(sc.items())]
    (SITE_DATA / "reliability.json").write_text(json.dumps(out, separators=(",", ":")))
    REPORTS.mkdir(exist_ok=True)
    with open(REPORTS / "reliability.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["year", "code", "country", "score", "routes"])
        w.writerows(rows)
    print(f"Wrote disagreement scores for {len(years)} years.")


if __name__ == "__main__":
    main()
