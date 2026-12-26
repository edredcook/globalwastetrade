"""Write the country pages, site/country/<name>.html, and their list, site/country/index.html.

    python pipeline/build_country_pages.py

One page for each country in COUNTRIES (Ed agreed ten as a pilot, 24 December 2026): waste exports and imports by year,
by material and by partner. Exporters' reports, importers' reports and the resolved quantity stay in separate columns.
Numbers come from site/data through build_api.py, so they match the data API and, for the resolved quantity, the Data
Explorer's defaults: whole shipments, each stream in its own group, reliability-weighted mean, Hong Kong counted with
mainland China. Imputed routes are left out, as in the API; years built in part from monthly returns carry an asterisk, and years built mostly from them two.

The pages hold tables; site/country.js draws the chart from the numbers in the page. Run after
build_versions.py when site/data changes (the monthly refresh does), and after any change to the footer or header. The pages are listed in site/sitemap.xml by this script.
"""
import html
import json
import re
from collections import defaultdict

import build_api as api
import build_versions
import sitefiles

SITE = api.ROOT / "site"
OUT = SITE / "country"
URL = "https://globalwastetrade.org/"
# iso3: (page name, name on the page, short name searched for)
COUNTRIES = {"CHN": ("china", "China", ""), "DEU": ("germany", "Germany", ""), "IND": ("india", "India", ""),
             "JPN": ("japan", "Japan", ""), "MYS": ("malaysia", "Malaysia", ""), "NLD": ("netherlands", "Netherlands", ""),
             "TUR": ("turkey", "Turkey", "Türkiye"), "GBR": ("united-kingdom", "United Kingdom", "UK"),
             "USA": ("united-states", "United States", "US"), "VNM": ("vietnam", "Vietnam", "")}
INC = {"HIC": "High income", "UMC": "Upper-middle income", "LMC": "Lower-middle income", "LIC": "Low income"}
TOP = 10
VIEWS = ("Exporters' reports", "Importers' reports", "Resolved")
esc = lambda s: html.escape(str(s), quote=True)


def r10(v):
    return "%.1f" % v if abs(v) < 9.95 else "{:,.0f}".format(v)


def qty(v):
    """Site rounding: whole numbers from 10 up, one decimal place below 10."""
    if not v > 0:
        return "0 t"
    return r10(v / 1e6) + " Mt" if v >= 999.5e3 else r10(v / 1e3) + " kt" if v >= 1e3 else "{:,.0f} t".format(v) if v >= 0.5 else "under 1 t"


def pct(f):
    return ("%.1f" % (f * 100) if f * 100 < 9.95 else "%.0f" % (f * 100)) + "%"


def collect():
    """{iso3: {years, groups, partners}}: tonnes as [exporters' reports, importers' reports, resolved]."""
    man = json.loads((api.SITE_DATA / "manifest.json").read_text(encoding="utf-8"))
    status, rel, year = api.years_status(man), api.Scores(), man["default"]
    z = lambda: [0.0, 0.0, 0.0]
    D = {i: {"years": {d: {y: z() for y in man["years"]} for d in "xm"}, "groups": {d: defaultdict(z) for d in "xm"},
             "partners": {d: defaultdict(z) for d in "xm"}} for i in COUNTRIES}
    names = {}
    for g in api.GROUPS:
        for y in api.group_years(man, g):
            p = api.group_file(g, y)
            if not p.exists():
                continue
            data = sitefiles.read(p)
            cmap, sv = data["countries"], rel.of(y)
            iso = {c: (v[0] or "") for c, v in cmap.items()}
            want = {c for c, i in iso.items() if i in COUNTRIES}
            if y == year:
                wb = (data.get("schemes") or {}).get("wb", {})
                for c, v in cmap.items():
                    names[c] = v[1]
                for c in want:
                    D[iso[c]].update(code=c, income=INC.get(api.income(cmap, c), ""), region=wb.get(c, ""))
            for rows in api.own_streams(g, data).values():
                for (ex, rc), (rt, xt, mt, *_) in api.with_china(rows, sv).items():
                    if ex not in want and rc not in want:
                        continue
                    v = (xt or 0, mt or 0, rt)
                    for d, me, other in (("x", ex, rc), ("m", rc, ex)):
                        if me not in want:
                            continue
                        E = D[iso[me]]
                        for o in [E["years"][d][y]] + ([E["groups"][d][g], E["partners"][d][other]] if y == year else []):
                            for i in range(3):
                                o[i] += v[i]
    return D, names, man["years"], year, {y: s for y, s in status.items() if s != "reported"}


HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:site_name" content="Global Waste Trade Data Observatory">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:url" content="{url}">
{og}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script type="application/ld+json">{ld}</script>
<meta name="theme-color" content="#13212a">
<link rel="preload" href="vendor/fonts/IBMPlexSans-400-600-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="vendor/fonts/fonts.css">
<link rel="stylesheet" href="stories.css">
<link rel="stylesheet" href="share.css">
<link rel="stylesheet" href="chart.css">
<link rel="stylesheet" href="country.css">
<script src="usage.js" defer></script>
</head>
<body>
"""


def shell(terms):
    """The site's header and footer, taken from the Terms page so they are always the same."""
    head = re.search(r'<header class="mast">.*?</header>', terms, re.S).group(0).replace(' aria-current="page"', "").replace('href="./"', 'href="/"')
    foot = re.search(r'<footer class="gf".*?</footer>', terms, re.S).group(0)
    return head, foot


def three_cells(v):
    return "".join(f'<td class="{c}">{qty(x) if x > 0 else "None reported"}</td>' for c, x in zip(("x", "m", "r"), v))


def table(caption, first, rows, two=True, last=""):
    """Rows of (name html, exports triple, imports triple or None, last cell)."""
    sub = "".join(f'<th scope="col" class="{c}">{v}</th>' for c, v in zip(("x", "m", "r"), VIEWS))
    if two:
        head = (f'<tr><th scope="col" rowspan="2">{first}</th><th scope="colgroup" colspan="3" class="g">Exports</th>'
                f'<th scope="colgroup" colspan="3" class="g">Imports</th></tr><tr>{sub}{sub}</tr>')
    else:
        head = f'<tr><th scope="col">{first}</th>{sub}<th scope="col">{last}</th></tr>'
    body = "".join(f'<tr{" class=" + chr(34) + "tot" + chr(34) if n.startswith("All ") else ""}><th scope="row">{n}</th>{three_cells(a)}{three_cells(b) if two else f"<td>{z}</td>"}</tr>' for n, a, b, z in rows)
    return f'<div class="card"><h2>{caption}</h2><div class="ct-w"><table class="ct"><thead>{head}</thead><tbody>{body}</tbody></table></div></div>'


def big(label, v, year):
    cells = "".join(f'<div class="{c}"><b>{n}<small>{u}</small></b><span>{t}</span></div>'
                    for c, t, (n, u) in zip(("exp", "imp", "res"), VIEWS, (qty(x).rsplit(" ", 1) for x in v)))
    return f'<div class="ct-big"><h2 class="c-kicker">{label}, {year}</h2><div class="c-big">{cells}</div></div>'


def country_page(i, E, names, years, year, part, glab, chrome, og):
    slug, name, short = COUNTRIES[i]
    head, foot = chrome
    url = f"{URL}country/{slug}.html"
    star = lambda y: f"{y}**" if part.get(y) == "modelled" else f"{y}*" if y in part else str(y)
    link = {E2["code"]: COUNTRIES[k][0] for k, E2 in ALL.items()}
    pname = lambda c: f'<a href="country/{link[c]}.html">{esc(names[c])}</a>' if c in link else esc("China incl. Hong Kong" if c == api.CN else names.get(c, c))
    tot = {d: E["years"][d][year] for d in "xm"}
    groups = sorted(set(E["groups"]["x"]) | set(E["groups"]["m"]), key=lambda g: -max(E["groups"]["x"][g][2], E["groups"]["m"][g][2]))
    groups = [g for g in groups if max(E["groups"]["x"][g] + E["groups"]["m"][g]) > 0]
    mats = [(esc(glab[g]), E["groups"]["x"][g], E["groups"]["m"][g], "") for g in groups] + [("All materials", tot["x"], tot["m"], "")]

    def partners(d):
        rows = sorted(E["partners"][d].items(), key=lambda kv: -kv[1][2])
        out = [(pname(c), v, None, pct(v[2] / tot[d][2])) for c, v in rows[:TOP]]
        rest = rows[TOP:]
        if rest:
            v = [sum(r[1][k] for r in rest) for k in range(3)]
            out.append((f"{len(rest)} others", v, None, pct(v[2] / tot[d][2])))
        return out

    trend = [(star(y), E["years"]["x"][y], E["years"]["m"][y], "") for y in reversed(years)]
    top = ", ".join(glab[g].lower() if g != "ewaste" else "e-waste" for g in groups[:3])
    who = ("the " if i in ("GBR", "USA", "NLD") else "") + (f"{name} ({short})" if short else name)
    title = f"{name} waste trade: exports, imports and main partners"
    desc = f"Waste exports and imports of {who} by year since {years[0]}, by material (largest: {top}) and by partner country. Exporters' and importers' reports side by side, from UN Comtrade."
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Countries", "item": URL + "country/"},
        {"@type": "ListItem", "position": 2, "name": name, "item": url}]}
    data = {"name": name, "slug": slug, "years": years, "part": sorted(part), "mod": sorted(y for y in part if part[y] == "modelled"), "x": [[round(v) for v in E["years"]["x"][y]] for y in years],
            "m": [[round(v) for v in E["years"]["m"][y]] for y in years]}
    sub = " · ".join(esc(t) for t in ((f'{E["income"]} ({year})' if E["income"] else ""), E["region"], "Includes Hong Kong" if i == "CHN" else "") if t)
    others = "".join(f'<li><a href="country/{s}.html">{esc(n)}</a></li>' for k, (s, n, _) in COUNTRIES.items() if k != i)
    return HEAD.format(title=esc(title), desc=esc(desc), url=url, og=og, ld=json.dumps(ld, separators=(",", ":"), ensure_ascii=False)) + f"""{head}
<main class="page dk ct-page">
  <section class="wrap ct-hero">
    <div class="ct-top"><div><h1>{esc(name)}: waste exports and imports</h1><p class="ct-sub">{sub}</p></div>
    <a class="btn p" href="explorer.html?mat=all&amp;year={year}&amp;c={E['code']}&amp;xs=none#country-profile">{esc(name)} in the Data Explorer</a></div>
    {big("Exports", tot["x"], year)}
    {big("Imports", tot["m"], year)}
  </section>
  <section class="wrap ct-secs">
    <div class="card" id="trend"><header><h2 id="trend-t">{esc(name)}: quantity of waste exported and imported, {years[0]} to {years[-1]}, resolved reports</h2>
      <div class="ctls"><div class="ctl"><span>Reporter type</span><div class="seg" id="trend-v"><button type="button" aria-pressed="false" data-v="0">Exporters'</button><button type="button" aria-pressed="false" data-v="1">Importers'</button><button type="button" aria-pressed="true" data-v="2" data-def="res">Resolved</button></div></div></div></header>
      <svg class="chart" id="trend-c" role="img" aria-label="{esc(name)}: quantity of waste exported and imported each year"></svg>
      <ul class="legend below" id="trend-k"></ul>
    </div>
    {table(f"{esc(name)}: waste exports and imports by material, {year}", "Material", mats)}
    <div class="ct-two">
    {table(f"{esc(name)}: waste exports by destination, {year}", "Importer", partners("x"), False, "Percentage of exports, resolved")}
    {table(f"{esc(name)}: waste imports by origin, {year}", "Exporter", partners("m"), False, "Percentage of imports, resolved")}
    </div>
    {table(f"{esc(name)}: waste exports and imports by year", "Year", trend)}
    <p class="ct-star">* Partly imputed year, mostly annual returns<br>** Partly imputed year, mostly monthly returns</p>
    <nav class="ct-more" aria-label="Other countries"><h2>Other countries</h2><ul>{others}</ul></nav>
  </section>
</main>
{foot.replace('<footer class="gf"', f'<footer class="gf" data-name="{esc(name)}: waste exports and imports"', 1) if 'data-name=' not in foot else re.sub(r'data-name="[^"]*"', f'data-name="{esc(name)}: waste exports and imports"', foot)}
<script type="application/json" id="ct-data">{json.dumps(data, separators=(",", ":"), ensure_ascii=False)}</script>
<script src="footer.js"></script>
<div class="tip" id="tip" hidden></div>
<script src="vendor/d3-7.8.5.min.js"></script>
<script src="chart.js"></script>
<script src="share.js"></script>
<script src="download.js"></script>
<script src="glossary.js"></script>
<script src="country.js"></script>
</body>
</html>
"""


def index_page(years, year, chrome, og):
    head, foot = chrome
    url = URL + "country/"
    rows = [(f'<a href="country/{COUNTRIES[k][0]}.html">{esc(COUNTRIES[k][1])}</a>', E["years"]["x"][year], E["years"]["m"][year], "") for k, E in ALL.items()]
    title, names = "Waste exports and imports by country", ", ".join(v[1] for v in COUNTRIES.values())
    desc = f"Waste exports and imports by country: {names}. By year, material and partner."
    ld = {"@context": "https://schema.org", "@type": "ItemList", "itemListElement": [
        {"@type": "ListItem", "position": n + 1, "name": v[1], "url": f"{url}{v[0]}.html"} for n, v in enumerate(COUNTRIES.values())]}
    return HEAD.format(title=title, desc=esc(desc), url=url, og=og, ld=json.dumps(ld, separators=(",", ":"), ensure_ascii=False)) + f"""{head}
<main class="page dk ct-page">
  <section class="wrap ct-hero"><div class="ct-top"><h1>{title}</h1><a class="btn p" href="explorer.html?mat=all&amp;xs=none#country-profile">All countries in the Data Explorer</a></div></section>
  <section class="wrap ct-secs">
    {table(f"Waste exports and imports, {year}", "Country", rows)}
  </section>
</main>
{re.sub(r'data-name="[^"]*"', 'data-name="Waste exports and imports by country"', foot) if 'data-name=' in foot else foot}
<script src="footer.js"></script>
<script src="share.js"></script>
</body>
</html>
"""


def sitemap():
    p = SITE / "sitemap.xml"
    x = re.sub(r"  <url><loc>[^<]*/country/[^<]*</loc>.*?</url>\n", "", p.read_text(encoding="utf-8"))
    urls = ["country/"] + [f"country/{v[0]}.html" for v in COUNTRIES.values()]
    p.write_text(x.replace("</urlset>", "".join(f"  <url><loc>{URL}{u}</loc><changefreq>monthly</changefreq></url>\n" for u in urls) + "</urlset>"), encoding="utf-8")


def pages():
    """{file name: html} for every country page."""
    global ALL
    ALL, names, years, year, part = collect()
    glab = {r["group"]: r["group_name"] for r in api.read_csv(SITE / "api" / "v1" / "streams.csv")}
    chrome = shell((SITE / "terms.html").read_text(encoding="utf-8"))
    # the Data Explorer's preview picture (pipeline/page_previews.js renames it when it is redrawn)
    og = "\n".join(re.findall(r'<meta (?:property="og:image[^>]*|name="twitter:[^>]*)>', (SITE / "explorer.html").read_text(encoding="utf-8")))
    out = {f"{COUNTRIES[i][0]}.html": country_page(i, E, names, years, year, part, glab, chrome, og) for i, E in ALL.items()}
    out["index.html"] = index_page(years, year, chrome, og)
    return {f: build_versions.stamp(OUT / f, h) for f, h in out.items()}


ALL = {}


def main():
    OUT.mkdir(exist_ok=True)
    made = pages()
    for f, h in made.items():
        (OUT / f).write_text(h, encoding="utf-8")
    sitemap()
    print(f"Wrote {len(made)} pages to {OUT}")


if __name__ == "__main__":
    main()
