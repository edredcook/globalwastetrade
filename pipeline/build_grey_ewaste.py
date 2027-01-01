"""Estimate e-waste shipped as used goods, every year, by copying the Global E-waste Monitor's screen.

    python pipeline/build_grey_ewaste.py

Baldé et al. (2022, pp. 22-23) took exports of electrical and electronic goods from
UN Comtrade, treated each record priced below 30% of its code's median US$ per kg
(10% for small IT) as used equipment or e-waste, dropped records going to OECD or Gulf
countries, then scaled the result up to 3.3 Mt for 2019 to match the Countering WEEE
Illegal Trade study. They describe these flows as going from high-income to middle- and
low-income countries, and checked the largest records by hand; here that check is a rule:
the sending country must be high-income (World Bank group for that year) and outside the
Gulf, which keeps out cheap new goods from China and Gulf re-export hubs. A record priced
under 1/100 of its code's median is a weight error, not used goods, and is left out (the
same 100-times test the site's cleaning uses; Korea's 2014 exports of static converters
to China, 473 kt at US$0.29 per kg, are one). So is a route whose tonnes of one code
jump to more than five times their usual level for a single year (Russia's 2013 exports of
refrigerators and washing machines to Belarus, 99 kt against about 6 kt in other years). This script runs the same screen on every year downloaded by
fetch_used_eee.py (pipeline/raw/comtrade_usedeee_<year>.json), applies the one factor
that makes 2019 equal 3.3 Mt, and takes 33% to 70% of the result as e-waste (Baldé et
al. 2024, p. 38); the rest is working second-hand equipment.

A sending country with no exports reported for a year (late or missing returns, and the
current year before it is filed) keeps its screened tonnes from its latest earlier year
for up to two years,
so every year up to the current one has an estimate; those tonnes are counted in
carried_t. Years before the first download keep their rows from the last build, and the factor
comes from the last build when the 2019 download is not present (the monthly refresh
downloads only recent years).

Writes site/data/grey_ewaste.json: world totals per year (screened tonnes, the scaled
total, the low, central and high e-waste estimates, and the part carried forward), and
the central estimate by receiving income group, sending country and receiving country.
"""
import json
import statistics
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_site_data as b  # noqa: E402

REF = b.REF / "used_eee_codes.json"
OUT = b.SITE_DATA / "grey_ewaste.json"
GROSS = 0.01  # records priced under this share of the median are taken as weight errors
SPIKE = 5  # a route's code more than this many times its usual tonnes in one year is a weight error
CARRY = 2  # years a sending country's last report is carried forward


def oecd_in(year):
    m = b.load(b.REF / "oecd_members.json")["members"]
    return {int(k) for k, v in m.items() if v["joined"] <= year}


def screen(year, ref, group, every=None):
    """Screened records for one year: [(exporter, importer, tonnes, code)]. If `every` is a
    dict, it also gets the tonnes of every record, screened or not, by (exporter, importer, code)."""
    raw = b.load(b.RAW / f"comtrade_usedeee_{year}.json")["data"]
    cat = {c: k["cat"] for k in ref["keys"].values() for c in k["hs"] + k.get("older", [])}
    by = defaultdict(list)
    for r in raw:
        kg, usd = r.get("netWgt") or 0, r.get("primaryValue") or 0
        if kg > 0 and usd > 0:
            by[str(r["cmdCode"])].append((int(r["reporterCode"]), int(r["partnerCode"]), kg, usd))
    gulf = {int(c) for c in ref["gulf"]}
    skip = oecd_in(year) | gulf
    out = []
    for code, rs in by.items():
        if code not in cat:
            continue
        med = statistics.median(u / k for _, _, k, u in rs)
        cut = ref["threshold"][cat[code]] * med
        for ex, im, kg, usd in rs:
            if every is not None:
                every[(ex, im, code)] = every.get((ex, im, code), 0) + kg / 1000
            # under 1/100 of the median is a weight error, not used goods (the site's rule D)
            if GROSS * med <= usd / kg < cut and im not in skip and ex not in gulf and group(ex, year) == "HIC":
                out.append((ex, im, kg / 1000, code))
    return out


def drop_spikes(per, every, k=SPIKE, floor=1000):
    """Leave out a screened record when its tonnes are more than k times the median tonnes of
    the same route and code over the downloaded years (screened or not, years with no record
    counting as zero; at least three years) and above `floor` tonnes: a one-year jump like
    that is a weight error, not used goods."""
    years = sorted(every)
    if len(years) < 3:
        return per
    keys = {key for d in every.values() for key in d}
    med = {key: statistics.median(every[y].get(key, 0) for y in years) for key in keys}
    return {y: [r for r in rs if not (r[2] > floor and r[2] > k * max(med.get((r[0], r[1], r[3]), 0), 1))]
            for y, rs in per.items()}


def newest_year(years):
    """The newest year on the site or downloaded: reports are carried forward no further. Not the calendar
    year, since a new year joins the site only when its first months are out."""
    return max([int(p.stem.split("_")[1]) for p in b.SITE_DATA.glob("plastic_20[0-9][0-9].json")] + list(years))


def only_carried(row):
    """Whether an earlier build has nothing for a year but reports carried forward (or no row at all), so that
    a refresh of earlier years never replaces a year's own reports with older ones."""
    return row is None or abs(row["carried_t"] - row["scaled_t"]) <= 1


def main():
    ref = b.load(REF)
    cal = ref["calibration"]
    years = sorted(int(p.stem.split("_")[-1]) for p in b.RAW.glob("comtrade_usedeee_*.json"))
    old = b.load(OUT) if OUT.exists() else {"meta": {}, "years": []}
    if not years:
        raise SystemExit("No used-equipment downloads in pipeline/raw.")
    if cal["year"] not in years and not old["meta"].get("factor"):
        raise SystemExit(f"No used-equipment download for {cal['year']}, the calibration year, and no earlier build.")
    income = b.load(b.REF / "income_history.json")
    countries = b.load(b.REF / "countries.json")
    def group(c, y):
        iso = (countries.get(str(c)) or [""])[0]
        g = income["groups"].get(b.WB_ISO.get(iso, iso))
        return (g or {}).get(str(min(y, income["years"][1])), "NS") if g else "NS"

    lo, hi = cal["ewaste_share"]
    every = {y: {} for y in years}
    per = drop_spikes({y: screen(y, ref, group, every[y]) for y in years}, every)
    rows = {r["year"]: r for r in old["years"]}
    # The first downloaded year only seeds the carry-forward when an earlier build has
    # the year before it (the refresh downloads one year more than it rebuilds).
    seed = min(years) if min(years) - 1 in rows and min(years) in rows else None
    built, last = {}, {}  # year -> (records, carried tonnes); sender -> (year, its records)
    for y in range(min(years), newest_year(years) + 1):
        recs = list(per.get(y, []))
        sent = {ex for ex, _, _, _ in recs}
        carried = 0.0
        for ex, (ly, rs) in last.items():
            if ex not in sent and y - ly <= CARRY:
                recs += rs
                carried += sum(t for _, _, t, _ in rs)
        for ex in sent:
            last[ex] = (y, [r for r in per[y] if r[0] == ex])
        if y != seed and recs and (y in per or only_carried(rows.get(y))):
            built[y] = (recs, carried)
    if cal["year"] in built:
        factor = cal["total_t"] / sum(t for _, _, t, _ in built[cal["year"]][0])
    else:
        factor = old["meta"]["factor"]
    mid = (lo + hi) / 2
    for y, (recs, carried) in built.items():
        tot = sum(t for _, _, t, _ in recs)
        s_t = tot * factor
        inc, frm, to = defaultdict(float), defaultdict(float), defaultdict(float)
        for ex, im, t, _ in recs:
            inc[group(im, y)] += t * factor * mid
            frm[str(ex)] += t * factor * mid
            to[str(im)] += t * factor * mid
        rows[y] = {"year": y, "screened_t": round(tot), "scaled_t": round(s_t), "carried_t": round(carried * factor),
                   "low_t": round(s_t * lo), "central_t": round(s_t * mid), "high_t": round(s_t * hi),
                   "to_income": {g: round(v) for g, v in sorted(inc.items())},
                   "from": {k: round(v) for k, v in sorted(frm.items(), key=lambda kv: -kv[1]) if v >= 500},
                   "to": {k: round(v) for k, v in sorted(to.items(), key=lambda kv: -kv[1]) if v >= 500}}
    rows = [rows[y] for y in sorted(rows)]
    names = {c: (countries.get(c) or [c, c])[1] for r in rows for c in list(r.get("from", {})) + list(r.get("to", {}))}
    data = {"meta": {"source": "UN Comtrade API, exporters' reports of " + str(len([c for k in ref["keys"].values() for c in k["hs"]])) +
                     " HS codes for electrical and electronic goods; method of Baldé et al. (2022), pp. 22-23",
                     "factor": round(factor, 2), "calibration": cal, "built": b.dt.date.today().isoformat()},
            "years": rows, "names": names}
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    for r in rows:
        print(f"{r['year']}: screened {r['screened_t'] / 1e3:,.0f} kt, e-waste {r['low_t'] / 1e6:.2f} to {r['high_t'] / 1e6:.2f} Mt")
    print(f"Factor {factor:.2f}. Wrote {OUT}")


if __name__ == "__main__":
    main()
