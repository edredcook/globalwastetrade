"""Write site/data/map_scale.json: what the Explorer map's fixed scale is set by, the same for every year.

    python pipeline/build_map_scale.py

The map draws a quantity at the same size in every year and for every country (Ed, 2026-12-26). mapScale() in
site/explorer.html adds up the streams the reader has ticked and takes, across the years, the median of each year's
largest route, largest two-way trade and largest country total. A median, so that one odd year does not shrink the rest.

For each stream the file has the routes, two-way trades (both directions) and countries that were its largest in any year
(by tonnes or by value), each with its value in every year. With one stream ticked the medians are exact, but for the
rounding. With several they are close: a route that leads only when streams are added together is not in the file.

    streams.<stream>.routes  [[exporter, importer, [tonnes by year], [thousand US$ by year]], ...]
    streams.<stream>.totals  [[country, [tonnes by year], [thousand US$ by year]], ...]   exports plus imports

Resolved reports by the site's default method, Hong Kong counted with mainland China. Years still modelled from monthly
returns are left out. Three significant digits: this sets sizes on a map and is not a source of numbers.

Run after build_trends.py and build_reliability.py, and before build_versions.py.
"""
import json
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import build_stories

DATA = Path(__file__).resolve().parent.parent / "site" / "data"
OUT = DATA / "map_scale.json"


def by_year(d):
    """[{(exporter, importer): (t, thousand US$)}] for each year of a flows file that is not modelled."""
    out = []
    for i, y in enumerate(d["years"]):
        if y in d.get("modelled", []):
            continue
        sides = []
        for v in ("0", "1"):
            a = d["flows"][v][i]
            sides.append({(d["codes"][a[j]], d["codes"][a[j + 1]]): (a[j + 2], a[j + 3]) for j in range(0, len(a), 4)})
        out.append(build_stories.with_china(*sides, i))
    return out


def two_way(d):
    """Both directions of the pair of countries with the largest trade between them, by tonnes and by value."""
    pairs = defaultdict(lambda: [0, 0])
    for k, q in d.items():
        for j in (0, 1):
            pairs[tuple(sorted(k))][j] += q[j]
    top = {max(pairs, key=lambda k: (pairs[k][j], k)) for j in (0, 1)}
    return {k for a, b in top for k in ((a, b), (b, a)) if k in d}


def largest(per, more=lambda d: set()):
    """The keys with the largest tonnes or the largest value in any year, and those of more, with every year's values."""
    keys = {max(d, key=lambda k: (d[k][j], k)) for d in per if d for j in (0, 1)}
    keys |= {k for d in per if d for k in more(d)}
    keys = [k for k in sorted(keys) if any(any(d.get(k, (0, 0))) for d in per)]
    return [(k, *([short(d.get(k, (0, 0))[j]) for d in per] for j in (0, 1))) for k in keys]


def short(x):
    r = float(f"{x:.3g}")
    return int(r) if r == int(r) else r


def stream(path):
    d = json.loads(path.read_text(encoding="utf-8"))
    routes = by_year(d)
    totals = []
    for rs in routes:
        t = defaultdict(lambda: [0, 0])
        for ends, q in rs.items():
            for c in ends:
                t[c][0] += q[0]
                t[c][1] += q[1]
        totals.append(t)
    name = path.stem.removeprefix("flows").lstrip("_") or "scrap"
    years = [y for y in d["years"] if y not in d.get("modelled", [])]
    return name, years, {"routes": [[*k, t, u] for k, t, u in largest(routes, two_way)],
                         "totals": [[k, t, u] for k, t, u in largest(totals)]}


def main():
    files = sorted(DATA.glob("flows*.json"))
    with ProcessPoolExecutor() as pool:
        got = list(pool.map(stream, files))
    years = got[0][1]
    assert all(g[1] == years for g in got), "the flows files cover different years"
    OUT.write_text(json.dumps({"years": years, "streams": {n: s for n, _, s in got}}, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT.name}: {len(got)} streams, {OUT.stat().st_size // 1000} kB")


if __name__ == "__main__":
    main()
