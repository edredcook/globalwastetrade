"""Check every HS code the site uses against each HS edition.

Comtrade's "HS" data are as reported: each reporter files a year in its own HS edition,
so one year mixes editions (in 2008 some importers were still on HS 1996 or HS 2002; in
2022 about 40 were still on HS 2017). A stream therefore lists, for each product, the code
of every edition in use since 2008. This script shows which codes exist in which edition and
flags three problems:

- a code that exists in no edition (a typo);
- a stream with no code in an edition reporters still used (its trade is missed for them);
- two codes of one stream that overlap within one edition (a heading and its own
  subheading), which would count the same trade twice.

    python pipeline/check_hs_editions.py      # writes pipeline/reports/hs_editions.md

Code lists: https://comtradeapi.un.org/files/v1/app/reference/H0.json to H6.json, cached in
pipeline/raw/.
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import build_site_data as b  # noqa: E402
from polymers import CODES as POLY  # noqa: E402

EDITIONS = {"H0": "HS 1992", "H1": "HS 1996", "H2": "HS 2002", "H3": "HS 2007",
            "H4": "HS 2012", "H5": "HS 2017", "H6": "HS 2022", "H7": "HS 2028"}
URL = "https://comtradeapi.un.org/files/v1/app/reference/{}.json"
# Streams with no clean code before a given edition. Before it, the trade sits inside a
# wider code that also holds products, so it is left out rather than over-counted.
FROM = {"weee": "H6", "weeeo": "H6", "eprec": "H6", "zrad": "H6",       # inside 8548, 2844.40 etc.
        "wagglo": "H4", "wpellet": "H4",
        "rdf": "H2", "zsludge": "H2", "zclin": "H2", "zsolv": "H2",       # 3825 starts in HS 2002;
        "zfluid": "H2", "zchem": "H2", "zpharm": "H2", "sinc": "H2",      # 2621.00 is counted in sother
        "bpba": "H6", "bpbo": "H6", "bsort": "H6", "bunsort": "H6", "both": "H6"}  # inside 8548.10
# Known gaps, with the reason (shown in the report, not counted as problems).
KNOWN = {("wood:wsaw", "H4"): "HS 2012 has no code for loose sawdust and wood waste alone: it sits in "
                              "4401.39 with agglomerated wood other than pellets, counted in wagglo",
         ("batteries:ball", "H6"): "HS 2022 splits waste batteries by type (8549.11-.19), counted in the "
                                   "battery type streams",
         ("ewaste:epcb", "H1"): "HS 1996 has only 7112.90 for all precious-metal scrap, counted in Metals"}
# Editions still used by some reporters since 2008 (see the check reports).
IN_USE = ["H1", "H2", "H3", "H4", "H5", "H6"]
# HS 2028, in force from 1 January 2028. Once Comtrade publishes its list this check
# covers it: add its codes to the streams (3915 splits into Basel-aligned subheadings,
# 3915.40 to 3915.99, so polymers.py needs a new mapping), then add "H7" to IN_USE.
FUTURE = "H7"


def code_lists():
    """{edition: {code: text}}. An edition Comtrade has not published yet (HS 2028 until
    its list appears) is left out."""
    out = {}
    for ed in EDITIONS:
        p = b.RAW / f"hs_{ed}.json"
        if not p.exists():
            b.RAW.mkdir(exist_ok=True)
            try:
                with urllib.request.urlopen(URL.format(ed), timeout=120) as r:
                    p.write_bytes(r.read())
            except urllib.error.HTTPError as e:
                if e.code == 404 and ed == FUTURE:
                    continue
                raise
        out[ed] = {row["id"]: row["text"] for row in json.loads(p.read_text(encoding="utf-8"))["results"]}
    return out


def streams():
    out = {"hs3915": ["3915"], "polymers": sorted(POLY.values())}
    out.update(b.STREAMS)
    for m, cfg in b.MATERIALS.items():
        out.update({f"{m}:{k}": [b.code_window(c)[0] for c in v] for k, v in cfg["streams"].items()})
    return out


def check(lists, st):
    problems = []
    if FUTURE in lists and FUTURE not in IN_USE:
        problems.append(f"Comtrade now lists {EDITIONS[FUTURE]} codes: add them to the streams and "
                        f"polymers.py, then add {FUTURE} to IN_USE")
    for name, codes in st.items():
        key = name.split(":")[-1]
        for c in codes:
            if not any(c in lists[ed] for ed in lists):
                problems.append(f"{name}: {c} is in no HS edition")
        for ed in IN_USE:
            have = [c for c in codes if c in lists[ed]]
            first = FROM.get(key)
            if not have and not (first and ed < first) and (name, ed) not in KNOWN:
                problems.append(f"{name}: no code in {EDITIONS[ed]}")
            for c in have:
                for d in have:
                    if c != d and d.startswith(c):
                        problems.append(f"{name}: {c} and {d} overlap in {EDITIONS[ed]}")
    return problems


def main():
    lists = code_lists()
    st = streams()
    problems = check(lists, st)
    lines = ["# HS codes by edition", "",
             "Each stream lists the code of every HS edition reporters used since 2008 "
             "(Comtrade data are as reported, so one year mixes editions). "
             "A mark means the code exists in that edition.", "",
             "| Stream | Code | " + " | ".join(EDITIONS[ed] for ed in lists) + " |",
             "|---|---|" + "---|" * len(lists)]
    for name, codes in st.items():
        for c in codes:
            lines.append(f"| {name} | {c} | " + " | ".join("x" if c in lists[ed] else "" for ed in lists) + " |")
    lines += ["", "## Known gaps", ""] + [f"- {n}, {EDITIONS[ed]}: {why}" for (n, ed), why in KNOWN.items()]
    lines += ["", "Streams with no code before an edition: " +
              ", ".join(f"{k} (from {EDITIONS[ed]})" for k, ed in FROM.items()) + "."]
    lines += ["", "## Problems", ""] + ([f"- {p}" for p in problems] or ["None."])
    b.REPORTS.mkdir(exist_ok=True)
    (b.REPORTS / "hs_editions.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {b.REPORTS / 'hs_editions.md'}: {len(problems)} problems")
    for p in problems:
        print("  " + p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
