"""Download recent monthly waste trade from national statistics offices.

These sources publish a month's trade weeks before it reaches UN Comtrade. Each
source is reported by one country (or the EU), so its export rows belong only to
the exporters' view and its import rows only to the importers' view.

Writes pipeline/raw/national/<source>_<YYYYMM>.json, one row per
reporter, partner, flow and HS6 code:
    {"source", "reporterISO", "partnerISO", "partnerName", "flow" ("X" or "M"),
     "cmd" (HS6), "period" (YYYYMM), "kg", "value", "currency"}

    python pipeline/fetch_national.py --source comext --month 2026-09
    python pipeline/fetch_national.py --source all --latest 3

Sources and what they need:
    comext  Eurostat Comext, EU-27 by partner, CN8. No key.
    hmrc    UK HMRC overseas trade statistics, CN8. No key.
    census  US Census international trade API, HS6. Needs CENSUS_API_KEY (free).
    estat   Japan Customs via e-Stat. Needs ESTAT_APP_ID (free registration).
    kcs     Korea Customs Service trade statistics (tradedata.go.kr), HS6 by country. No key:
            the same query the public 'import and export results' page sends.
    hkcsd   Hong Kong Census and Statistics Department trade data API, HS6 by country. No key.
    moc     Thailand Ministry of Commerce trade report open data API, HS6 by country. No key.
    psa     Philippine Statistics Authority OpenSTAT (PXWeb), tariff line by country. No key.
    sunat   Peru (SUNAT customs statistics on aduanet.gob.pe), imports by 10-digit subpartida and country.
            The public form gives only the year so far, so the year so far is spread evenly over
            the complete months it covers (the part-year model uses only their sum). No key; http only.
    sars    South African Revenue Service trade statistics data download, tariff line by country,
            kg and rand. No key: the same form the public download page posts.
    singstat  Singapore (Enterprise Singapore data via SingStat Table Builder API), AHTN 8-digit
            by country, value in S$ thousand and quantity in tonnes. No key.
    tuik    Türkiye (TurkStat), special trade system, by HS 12-digit and country. No key:
            read from the public Qlik Sense app behind TurkStat's foreign trade query pages.
"""
import argparse
import base64
import datetime as dt
import html
import http.client
import http.cookiejar
import json
import os
import re
import socket
import ssl
import struct
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_site_data import raw_codes, raw_names  # noqa: E402

RAW = HERE / "raw" / "national"
CODES = json.loads((HERE / "reference" / "national_codes.json").read_text(encoding="utf-8"))
# TurkStat partner names (Turkish) to ISO3. Turkish free zones, "Gizli Ülke" (confidential)
# and unknown destinations have no ISO3 and are kept by name only.
TUIK_ISO = CODES.get("tuik_iso", {})
# Plastic waste plus every waste stream the site shows, and tyres, then the main codes
# of the other material groups (metals, textiles, e-waste; paper is HS 4707). HS4 or HS6 prefixes.
WASTE_CODES = ["3915", "550510", "6309", "6310", "854931", "854939", "854991", "854999",
               "382510", "4707", "401220", "400400",
               "7204", "7404", "7602", "7503", "7802", "7902", "8002", "7112",
               "550520", "5202", "5103", "5104", "5003", "530130",
               "854911", "854912", "854913", "854914", "854919", "854921", "854929"]
# Codes of earlier HS editions, which the offices no longer use.
OLD_CODES = {"262020", "262050", "262090", "262100", "300680", "411000", "440130", "440140", "711210", "711220",
             "711290", "810600", "810730", "810930", "811291", "854810"}
# Every other code the site counts, so that a group added to build_site_data is downloaded from here on.
# Until December 2026 slag, wood, glass, hazardous, organic, ships and some minor metals were missing.
WASTE_CODES += sorted({c for n in raw_names() for c in raw_codes(n)
                       if c not in OLD_CODES and not c.startswith(tuple(WASTE_CODES))})
HS4 = os.environ.get("NATIONAL_CODES", ",".join(WASTE_CODES)).split(",")
# Comext is asked for HS6 subheadings; these expand the four-digit codes.
HS6_OF = {"3915": ["391510", "391520", "391530", "391590"], "6309": ["630900"],
          "6310": ["631010", "631090"], "4707": ["470710", "470720", "470730", "470790"],
          "7204": ["720410", "720421", "720429", "720430", "720441", "720449", "720450"],
          "7404": ["740400"], "7602": ["760200"], "7503": ["750300"], "7802": ["780200"],
          "7902": ["790200"], "8002": ["800200"], "7112": ["711230", "711291", "711292", "711299"],
          "5202": ["520210", "520291", "520299"], "5103": ["510310", "510320", "510330"],
          "5104": ["510400"], "5003": ["500300"]}
EU27 = ("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE").split()


UNANSWERED = defaultdict(set)   # source -> codes it gave no report for


def codes_file(path):
    """Beside each month's rows, the codes the office was asked for and answered. A code asked for with
    no rows had no trade; a code not on the list says nothing (model_part_year.months_filed)."""
    return path.with_suffix(".codes")


def prefixes():
    """HS4 with three or more codes under one heading asked for as that heading, to save requests;
    the answers must then be filtered with wanted()."""
    heads = defaultdict(list)
    for h in HS4:
        heads[h[:4]].append(h)
    return [p for k, hs in heads.items() for p in ([k] if len(hs) > 2 else hs)]


def wanted(code):
    return str(code).startswith(tuple(HS4))


# 520 to 524: Cloudflare, in front of the US Census API, had no answer from it in time
def get(url, headers=None, tries=4, raw=False, wait=10, retry=(429, 500, 502, 503, 504, 520, 521, 522, 523, 524)):
    h = {"User-Agent": "globalwastetrade-pipeline", "Accept": "application/json"}
    h.update(headers or {})
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=180) as r:
                body = r.read()
                return body if raw else json.loads(body)
        except urllib.error.HTTPError as e:
            if e.code in retry and i < tries - 1:
                time.sleep(wait * (i + 1))
                continue
            msg = e.read()[:400].decode("utf-8", "replace")
            raise RuntimeError(f"HTTP {e.code} from {url.split('?')[0]}: {msg}")
        except (urllib.error.URLError, ConnectionError, http.client.HTTPException, socket.timeout):
            # e.g. "Remote end closed connection without response" (http.client.RemoteDisconnected)
            if i < tries - 1:
                time.sleep(10 * (i + 1))
                continue
            raise


def iso3_from_iso2(code):
    return CODES["iso2"].get(code)


def iso3_from_name(name):
    return CODES["names"].get(name.strip().upper())


def add(acc, source, rep, par, par_name, flow, cmd, period, kg, value, currency):
    """Sum into HS6 rows; partners with no ISO3 are kept under their name."""
    key = (rep, par or "", par_name, flow, str(cmd)[:6], period)
    a = acc.setdefault(key, {"kg": 0.0, "value": 0.0, "currency": currency, "source": source})
    a["kg"] += float(kg or 0)
    a["value"] += float(value or 0)


def rows_from(acc):
    out = []
    for (rep, par, name, flow, cmd, period), a in sorted(acc.items()):
        out.append({"source": a["source"], "reporterISO": rep, "partnerISO": par or None,
                    "partnerName": name, "flow": flow, "cmd": cmd, "period": period,
                    "kg": round(a["kg"], 1), "value": round(a["value"], 2), "currency": a["currency"]})
    return out


# ---------- Eurostat Comext (JSON-stat 2.0) ----------
COMEXT = "https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/DS-045409"


def parse_jsonstat(js):
    """Yield ({dimension: code}, value) for every cell of a JSON-stat 2.0 dataset."""
    ids, sizes = js["id"], js["size"]
    index = []
    for d in ids:
        idx = js["dimension"][d]["category"]["index"]
        if isinstance(idx, list):
            idx = {c: i for i, c in enumerate(idx)}
        index.append({i: c for c, i in idx.items()})
    values = js.get("value") or {}
    items = values.items() if isinstance(values, dict) else enumerate(values)
    for flat, v in items:
        if v is None:
            continue
        flat = int(flat)
        pos = []
        for s in reversed(sizes):
            pos.append(flat % s)
            flat //= s
        pos.reverse()
        yield {d: index[k][p] for k, (d, p) in enumerate(zip(ids, pos))}, v


def comext(month):
    acc = {}
    period = month.replace("-", "")
    products = product_codes_hs6()   # 120 a request
    for flow_code, flow in (("1", "M"), ("2", "X")):
        for rep in EU27:
            cells = defaultdict(dict)
            for i in range(0, len(products), 120):
                params = [("format", "JSON"), ("lang", "en"), ("freq", "M"), ("reporter", rep),
                          ("flow", flow_code), ("time", month),
                          ("indicators", "VALUE_IN_EUROS"), ("indicators", "QUANTITY_IN_100KG")]
                params += [("product", p) for p in products[i:i + 120]]
                for dims, v in parse_jsonstat(get(COMEXT + "?" + urllib.parse.urlencode(params))):
                    cells[(dims["partner"], dims["product"])][dims["indicators"]] = v
                time.sleep(0.5)
            for (par, prod), ind in cells.items():
                par3 = iso3_from_iso2(par)
                if par3 is None and not par.isalpha():
                    continue  # aggregates such as EU27_2020_EXTRA
                if par3 is None and len(par) != 2:
                    continue
                add(acc, "comext", iso3_from_iso2(rep), par3, par, flow, prod, period,
                    (ind.get("QUANTITY_IN_100KG") or 0) * 100, ind.get("VALUE_IN_EUROS"), "EUR")
    return rows_from(acc)


def product_codes_hs6():
    out = []
    for h in HS4:
        out += HS6_OF.get(h, [h])
    return out


# ---------- UK HMRC (OData) ----------
HMRC = "https://api.uktradeinfo.com"


def hmrc(month):
    period = month.replace("-", "")
    countries = {}
    url = HMRC + "/Country"
    while url:
        res = get(url)
        for c in res.get("value", []):
            countries[c["CountryId"]] = (c.get("CountryCodeAlpha"), c.get("CountryName"))
        url = res.get("@odata.nextLink")
    acc = {}
    pre = prefixes()
    for i in range(0, len(pre), 8):   # eight ranges of codes a request
        rng = " or ".join(f"(CommodityId ge {h.ljust(8, '0')} and CommodityId le {h.ljust(8, '9')})" for h in pre[i:i + 8])
        flt = f"MonthId eq {period} and ({rng})"
        url = HMRC + "/OTS?" + urllib.parse.urlencode({"$filter": flt}, quote_via=urllib.parse.quote)
        while url:
            # HMRC answers 403 when its rate limit is hit, so wait and try again.
            res = get(url, tries=6, wait=30, retry=(403, 429, 500, 502, 503, 504))
            time.sleep(1)
            for r in res.get("value", []):
                if not wanted(str(r["CommodityId"]).zfill(8)):
                    continue
                flow = "M" if r["FlowTypeId"] in (1, 3) else "X"
                a2, name = countries.get(r["CountryId"], (None, str(r["CountryId"])))
                add(acc, "hmrc", "GBR", iso3_from_iso2(a2) if a2 else None, name or a2, flow,
                    str(r["CommodityId"]).zfill(8), period, r.get("NetMass"), r.get("Value"), "GBP")
            url = res.get("@odata.nextLink")
    return rows_from(acc)


# ---------- US Census ----------
CENSUS = "https://api.census.gov/data/timeseries/intltrade"


def census(month):
    period = month.replace("-", "")
    key = os.environ.get("CENSUS_API_KEY")
    if not key:
        raise RuntimeError("US Census needs CENSUS_API_KEY; register for a free key and add it as a repo secret.")
    acc = {}
    specs = (("exports", "X", "E_COMMODITY", "ALL_VAL_MO", "QTY_1_MO"),
             ("imports", "M", "I_COMMODITY", "GEN_VAL_MO", "GEN_QY1_MO"))
    for path, flow, comm, val, qty in specs:
        for h in prefixes():
            # Quantities are only given at the 10-digit level, so ask for HS10 lines.
            params = {"get": f"CTY_CODE,CTY_NAME,{comm},{val},{qty},UNIT_QY1",
                      "COMM_LVL": "HS10", comm: h + "*", "time": month, "key": key}
            # A month with some codes missing would read as no trade in them, so the first
            # request that fails for good ends the month.
            body = get(f"{CENSUS}/{path}/hs?" + urllib.parse.urlencode(params, safe=",*"), raw=True)
            if not body.strip():
                continue  # the API answers an empty body when the month is not out yet
            try:
                res = json.loads(body)
            except json.JSONDecodeError:
                raise RuntimeError("non-JSON answer: " + body[:200].decode("utf-8", "replace").replace("\n", " "))
            head, rows = res[0], res[1:]
            ix = {c: i for i, c in enumerate(head)}
            for r in rows:
                code, name = r[ix["CTY_CODE"]], r[ix["CTY_NAME"]]
                if not code.isdigit() or code.startswith("0") or not wanted(r[ix[comm]]):
                    continue  # totals and country groups, and codes not asked for
                unit = r[ix["UNIT_QY1"]]
                kg = float(r[ix[qty]] or 0) * {"KG": 1, "T": 1000}.get(unit, 0)
                add(acc, "census", "USA", iso3_from_name(name), name, flow, r[ix[comm]], period,
                    kg, r[ix[val]], "USD")
    return rows_from(acc)


ESTAT = "https://api.e-stat.go.jp/rest/3.0/app/json"
DETAIL_CODES = ("7404",)


ESTAT_TABLES = {"X": "Commodity by Country Export", "M": "Commodity by Country Import"}
MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]


def _list(x):
    return x if isinstance(x, list) else ([x] if x else [])


def estat_table_ids(app, month):
    """Japan Customs publishes one commodity-by-country table per year and flow."""
    res = get(ESTAT + "/getStatsList?" + urllib.parse.urlencode(
        {"appId": app, "statsCode": "00350300", "surveyYears": month.replace("-", ""), "lang": "E"}))
    out = {}
    for t in _list((res.get("GET_STATS_LIST", {}).get("DATALIST_INF") or {}).get("TABLE_INF")):
        name = str(t.get("STATISTICS_NAME") or "")
        for flow, key in ESTAT_TABLES.items():
            if name.endswith("Japan " + key) and flow not in out:
                out[flow] = t["@id"]
    return out


def estat(month):
    app = os.environ.get("ESTAT_APP_ID")
    if not app:
        raise RuntimeError("Japan e-Stat needs ESTAT_APP_ID; register for a free key and add it as a repo secret.")
    period = month.replace("-", "")
    mon = MONTHS[int(month[5:7]) - 1]
    acc, seen_units = {}, set()
    detail = defaultdict(float)  # (flow, Japan 9-digit code) -> kg, for DETAIL_CODES
    for flow, table in estat_table_ids(app, month).items():
        meta = get(ESTAT + "/getMetaInfo?" + urllib.parse.urlencode(
            {"appId": app, "statsDataId": table, "lang": "E"}))
        classes = {o["@id"]: _list(o.get("CLASS")) for o in
                   _list(meta["GET_META_INFO"]["METADATA_INF"]["CLASS_INF"]["CLASS_OBJ"])}
        goods = [c["@code"] for c in classes["cat01"] if c["@code"].startswith(tuple(HS4))]
        cols = {}
        for c in classes["cat02"]:
            n = c["@name"].lower()
            if mon in n and n.startswith("quantity1"):
                cols["q"] = c["@code"]
            elif mon in n and n.startswith("quantity2"):
                cols["q2"] = c["@code"]
            elif n == "unit2":
                cols["u2"] = c["@code"]
            elif mon in n and n.startswith("value"):
                cols["v"] = c["@code"]
            elif n == "unit1":
                cols["u"] = c["@code"]
        if not goods or "q" not in cols or "v" not in cols:
            names = [c["@name"] for c in classes["cat02"]]
            raise RuntimeError(f"e-Stat table {table} layout not recognised: {names[:12]}")
        areas = {c["@code"]: c["@name"] for c in classes["area"]}
        cells = defaultdict(dict)
        # e-Stat takes up to 100 codes in one call and answers a longer list with an error and no data
        for i in range(0, len(goods), 100):
            start = 1
            while start:
                res = get(ESTAT + "/getStatsData?" + urllib.parse.urlencode(
                    {"appId": app, "statsDataId": table, "lang": "E", "cdCat01": ",".join(goods[i:i + 100]),
                     "cdCat02": ",".join(cols.values()), "startPosition": start, "limit": 100000}))["GET_STATS_DATA"]
                if "STATISTICAL_DATA" not in res:
                    result = res.get("RESULT") or {}
                    if str(result.get("STATUS")) == "1":   # answered: none of these codes has data
                        break
                    raise RuntimeError(f"e-Stat gave no data: {result.get('ERROR_MSG')}")
                data = res["STATISTICAL_DATA"]
                for v in _list(data.get("DATA_INF", {}).get("VALUE")):
                    cells[(v["@cat01"], v["@area"])][v["@cat02"]] = v.get("$")
                start = (data.get("RESULT_INF") or {}).get("NEXT_KEY")
        # Units are columns of their own (full-width text, e.g. "ＫＧ") and may sit only on
        # some cells of a commodity. Japan gives weight as quantity 1 or quantity 2.
        units = {}
        for (good, area), c in cells.items():
            for k in ("u", "u2"):
                u = unicodedata.normalize("NFKC", str(c.get(cols.get(k)) or "")).strip().upper()
                if u and u not in ("-", "***"):
                    units[(good, k)] = u
        seen_units.update(units.values())
        for (good, area), c in cells.items():
            def num(x):
                try:
                    return float(x)
                except (TypeError, ValueError):
                    return 0.0
            val = num(c.get(cols["v"]))
            kg = 0.0
            for qk, uk in (("q", "u"), ("q2", "u2")):
                f = {"KG": 1, "MT": 1000, "TNE": 1000}.get(units.get((good, uk)), 0)
                if f and cols.get(qk):
                    kg = num(c.get(cols[qk])) * f
                    break
            if not kg and not val:
                continue
            name = areas.get(area, area)
            if str(good).startswith(DETAIL_CODES):
                detail[(flow, str(good))] += kg
            # Values are published in thousands of yen.
            add(acc, "estat", "JPN", iso3_from_name(name), name, flow, good, period, kg, val * 1000, "JPY")
    print(f"e-Stat {month}: quantity units seen {sorted(seen_units)}")
    # Japan's own 9-digit lines are summed to HS6 in the rows. Copper scrap has a separate
    # line for insulated wire (7404.00-920), which shows how much of 7404 is cable, so the
    # world totals by line are written to the log as notes on the workflow run.
    for flow in ("X", "M"):
        lines = sorted((g, kg) for (f, g), kg in detail.items() if f == flow)
        if lines:
            total = sum(kg for _, kg in lines)
            text = "; ".join(f"{g} {kg / 1000:.0f} t" for g, kg in lines)
            print(f"::notice title=Japan e-Stat {month} {flow} 7404 by line::total {total / 1000:.0f} t; {text}")
    return rows_from(acc)


# ---------- Korea, Korea Customs Service (tradedata.go.kr) ----------
# The public trade statistics site answers its query pages from one JSON endpoint. 'Country and
# item' results (tradeKind ETS_MNK_1020000E) by HS6, one month, every partner, customs
# clearance date basis (the basis of Korea's official statistics), weight in kg and value in
# thousand US$. Partners are ISO 3166 alpha-2 codes.
KCS = "https://tradedata.go.kr/cts"


def _num(x):
    try:
        return float(str(x).replace(",", "").strip() or 0)
    except ValueError:
        return 0.0


def kcs(month):
    period = month.replace("-", "")
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    ua = {"User-Agent": "Mozilla/5.0 (globalwastetrade-pipeline)"}
    opener.open(urllib.request.Request(KCS + "/hmpg/openETS0100019Q.do", data=b"menuId=ETS_MNK_10200000",
                                       headers={**ua, "Content-Type": "application/x-www-form-urlencoded"}),
                timeout=120).read()
    params = {"tradeKind": "ETS_MNK_1020000E", "priodKind": "MON", "priodFr": period, "priodTo": period,
              "statsBase": "acptDd", "ttwgTpcd": "1", "selectPaging": "1", "showPagingLine": "20000",
              "sortColumn": "", "sortOrder": "", "cntyNm": "", "hsSgnGrpCol": "HS6_SGN",
              "hsSgnWhrCol": "HS6_SGN", "hsSgn": ",".join(product_codes_hs6()), "subHsSgn": ""}
    hdr = {**ua, "X-Requested-With": "XMLHttpRequest", "Accept": "application/json",
           "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
           "Referer": KCS + "/hmpg/openETS0100019Q.do"}
    for i in range(4):
        try:
            with opener.open(urllib.request.Request(KCS + "/hmpg/retrieveTrade.do", headers=hdr,
                                                    data=urllib.parse.urlencode(params).encode()), timeout=300) as r:
                res = json.loads(r.read())
            break
        except (urllib.error.URLError, json.JSONDecodeError):
            if i == 3:
                raise
            time.sleep(20 * (i + 1))
    if res.get("searchresult") != "OK":
        raise RuntimeError(f"Korea Customs answered {res.get('searchresult')!r}")
    items = res.get("items") or []
    if len(items) < int(res.get("count") or 0):
        raise RuntimeError(f"Korea Customs gave {len(items)} of {res.get('count')} rows")
    return kcs_rows(items, period)


def kcs_rows(items, period):
    """Rows from Korea Customs' answer: weights are kg and values thousand US$, both as text
    with thousands separators; the first item is the grand total and has no HS code."""
    acc = {}
    for it in items:
        hs, par = str(it.get("hsSgn") or ""), str(it.get("cntyCd") or "")
        if len(hs) != 6 or not par or str(it.get("priodTitle", "")).replace(".", "") != period:
            continue
        for flow, kg, usd in (("X", it.get("expTtwg"), it.get("expUsdAmt")), ("M", it.get("impTtwg"), it.get("impUsdAmt"))):
            kg, usd = _num(kg), _num(usd) * 1000
            if kg or usd:
                add(acc, "kcs", "KOR", iso3_from_iso2(par), par, flow, hs, period, kg, usd, "USD")
    return rows_from(acc)


# ---------- Hong Kong, Census and Statistics Department (C&SD trade data API) ----------
HKCSD = "https://tradeidds.censtatd.gov.hk/api/get"
# Imports by country of origin (trade type 1) and total exports, domestic exports plus
# re-exports, by destination (trade type 4): the flows Hong Kong reports to UN Comtrade.
HKCSD_FLOWS = (("M", "1", "coclass", "co"), ("X", "4", "ccclass", "cc"))


def hkcsd(month):
    period = month.replace("-", "")
    jar = http.cookiejar.CookieJar()   # the first request is redirected to set a session cookie
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    codes = product_codes_hs6()
    items = []
    for flow, ttype, cls, key in HKCSD_FLOWS:
        for i in range(0, len(codes), 20):   # at most 20 commodity codes per query
            q = {"lang": "EN", "sv": "VCm,QCm", "freq": "M", "period": f"{period},{period}", "ttype": ttype,
                 cls: "C", key: "ALL", "codeclass": "HKHS6", "code": ",".join(codes[i:i + 20])}
            url = HKCSD + "?" + urllib.parse.urlencode(q, safe=",")
            for n in range(4):
                try:
                    with opener.open(urllib.request.Request(url, headers={"User-Agent": "globalwastetrade-pipeline",
                                                                          "Accept": "application/json"}), timeout=180) as r:
                        res = json.loads(r.read())
                except (urllib.error.URLError, json.JSONDecodeError, ConnectionError, socket.timeout):
                    if n == 3:
                        raise
                    time.sleep(15 * (n + 1))
                    continue
                status = (res.get("header") or {}).get("status") or {}
                if n < 3 and "usage limit" in " ".join(status.get("message") or [str(status.get("description", ""))]):
                    time.sleep(60 * (n + 1))   # C&SD limits calls per period; wait and ask again
                    continue
                break
            status = (res.get("header") or {}).get("status") or {}
            if status.get("code") != 0:
                msg = " ".join(status.get("message") or [status.get("description", "")])
                if "is not defined" in msg:   # month not published yet
                    return []
                if "No record found" in msg:   # no trade in any of these codes that month
                    continue
                raise RuntimeError(f"C&SD answered: {msg[:200]}")
            items += [dict(it, flow=flow, partner=it.get(key), partnerName=it.get(key + "DescEN"))
                      for it in res.get("dataSet") or []]
            time.sleep(0.5)
    return hkcsd_rows(items, period)


def hkcsd_rows(items, period):
    """Rows from C&SD's answer: one item per partner, code and measure; values are thousand HK$
    and quantities are kept only where the unit is the kilogram."""
    acc = {}
    for it in items:
        if str(it.get("period")) != period or len(str(it.get("code", ""))) != 6:
            continue
        x = _num(it.get("figure"))
        if it.get("sv") == "VCm":
            kg, value = 0, x * 1000
        elif it.get("sv") == "QCm" and it.get("unitEN") == "KILOGRAM":
            kg, value = x, 0
        else:
            continue
        par = str(it.get("partner") or "")
        add(acc, "hkcsd", "HKG", iso3_from_iso2(par), it.get("partnerName") or par, it["flow"], it["code"],
            period, kg, value, "HKD")
    return rows_from(acc)


# ---------- Thailand, Ministry of Commerce (trade report open data API) ----------
MOC = "https://tradereport.moc.go.th/api"
_MOC_KG = {}


def moc_in_kg(hs6):
    """True when every Thai tariff line under the HS6 code is counted in kilograms
    (used tyres, for example, are counted in pieces)."""
    if hs6 not in _MOC_KG:
        lines = get(f"{MOC}/harmonizestructure?digits=11&hs_code={hs6}")
        _MOC_KG[hs6] = bool(lines) and all(r.get("unit_code") == "KGM" for r in lines)
    return _MOC_KG[hs6]


def moc(month):
    y, m = month.split("-")
    acc = {}
    for hs in product_codes_hs6():
        in_kg = moc_in_kg(hs)
        for flow, api in (("X", "exportharmonizecountries"), ("M", "importharmonizecountries")):
            res = get(f"{MOC}/{api}?year={y}&month={int(m)}&hs_code={hs}&limit=1000")
            if len(res) >= 1000:
                raise RuntimeError(f"Thai Ministry of Commerce list cut at 1000 partners for {hs}")
            moc_rows(acc, res, flow, hs, f"{y}{m}", in_kg)
            time.sleep(0.3)
    return rows_from(acc)


def moc_rows(acc, items, flow, hs, period, in_kg):
    """Partners listed with nothing in the month (they traded earlier in the year) are skipped."""
    for it in items:
        if f"{it.get('year')}{int(it.get('month') or 0):02d}" != period:
            continue
        kg, usd = _num(it.get("quantity")), _num(it.get("value_usd"))
        if kg or usd:
            par = str(it.get("country_code") or "")
            add(acc, "moc", "THA", iso3_from_iso2(par), it.get("country_name_en") or par, flow, hs, period,
                kg if in_kg else 0, usd, "USD")


# ---------- Peru, SUNAT customs statistics (aduanet.gob.pe, year so far by subpartida and country) ----------
ADUANET = "http://www.aduanet.gob.pe/"        # the server answers on http only
SUNAT_QUERY = ADUANET + "cl-ad-itestadispartida/resumenPPaisS01Alias"
SUNAT_TARIFF = ADUANET + "itarancel/arancelS01Alias"
_SUNAT = {}


def sunat_session(url):
    """The forms answer an error page unless the session cookie from a GET comes with the POST."""
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    op.addheaders = [("User-Agent", "globalwastetrade-pipeline")]
    op.open(url, timeout=120).read()
    return op


def sunat_post(op, url, fields):
    for i in range(4):
        try:
            with op.open(url, data=urllib.parse.urlencode(fields).encode(), timeout=180) as r:
                return r.read().decode("iso-8859-1")
        except (urllib.error.URLError, ConnectionError, http.client.HTTPException, socket.timeout):
            if i == 3:
                raise
            time.sleep(15 * (i + 1))


def sunat_codes(op, prefix):
    """Ten-digit subpartidas under an HS prefix, from SUNAT's tariff search."""
    page = sunat_post(op, SUNAT_TARIFF + "?accion=buscarPartida&esframe=1",
                      {"cod_partida": prefix, "desc_partida": "", "desc_partida_label": ""})
    return sorted({c for c in re.findall(r"goPartida\('(\d{10})'\)", page) if c.startswith(prefix)})


def sunat_table(page, flow, year):
    """(partner ISO2, partner name, value US$, net kg) from one result page; value is CIF for
    imports and FOB for exports, as in UN Comtrade. 'Los demas' and the total are left out."""
    title = "Importaciones" if flow == "M" else "Exportaciones"
    if not re.search(r"Reporte de %s\s+por Subpartida Nacional.*?%d" % (title, year), page, re.S):
        raise RuntimeError(f"SUNAT answered something other than the {title} {year} report")
    out = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S):
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).replace("\xa0", " ").strip()
                 for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) < 5 or " - " not in cells[0]:
            continue
        iso2, _, name = cells[0].partition(" - ")
        if iso2 in ("TOTAL", "LOS DEMAS"):
            continue
        nums = [_num(c) for c in cells[1:]]
        value, kg = (nums[1], nums[2]) if flow == "M" else (nums[0], nums[1])
        out.append((iso2.strip(), name.strip().title(), value, kg))
    return out


def sunat_year(year):
    """Year so far for every waste subpartida: (flow, code, iso2, name) -> [kg, US$].
    A failure is kept too, so the other months of the year do not wait for the server again."""
    if year not in _SUNAT:
        try:
            _SUNAT[year] = _sunat_fetch(year)
        except Exception as e:
            _SUNAT[year] = e
    if isinstance(_SUNAT[year], Exception):
        raise _SUNAT[year]
    return _SUNAT[year]


def _sunat_fetch(year):
    tariff = sunat_session(SUNAT_TARIFF)
    codes = sorted({c for h in HS4 for c in sunat_codes(tariff, h)})
    op = sunat_session(SUNAT_QUERY)
    acc, failed = {}, []
    # Imports only. SUNAT's export table covers definitive exports and holds about 1% of the scrap
    # exports Peru reports to UN Comtrade (copper scrap 2025: 173 t against 14,000 t), while its
    # imports agree (iron and steel scrap 2025: 740 kt against 743 kt).
    for flow, regime in (("M", "01"),):
        for code in codes:
            page = sunat_post(op, SUNAT_QUERY, {"ano_prese": year, "tipo_regimen": regime,
                                                "part_nandi": code, "accion": "consultarResumenPPais"})
            try:
                table = sunat_table(page, flow, year)
            except RuntimeError as e:
                failed.append((code, e))   # one subpartida without a report does not lose the others
                table = []
            for iso2, name, value, kg in table:
                acc[(flow, code, iso2, name)] = [kg, value]
            time.sleep(0.3)
    if failed:
        print(f"SUNAT {year}: no report for " + ", ".join(c for c, _ in failed), flush=True)
        if len(failed) == len(codes):
            raise failed[0][1]
        UNANSWERED["sunat"] |= {h for h in HS4 for c, _ in failed if c.startswith(h)}
    return acc


def sunat(month, today=None):
    """SUNAT gives totals for the year so far, not months, so each total is shared evenly over
    the complete months: those before today in the current year, all twelve in earlier years.
    Only the sum over the year carries information; the part-year model uses nothing else."""
    today = today or dt.date.today()
    y, m = (int(x) for x in month.split("-"))
    done = 12 if y < today.year else today.month - 1 if y == today.year else 0
    if not 1 <= m <= done:
        return []
    acc = {}
    for (flow, code, iso2, name), (kg, value) in sunat_year(y).items():
        if kg or value:
            add(acc, "sunat", "PER", iso3_from_iso2(iso2), name, flow, code, f"{y}{m:02d}",
                kg / done, value / done, "USD")
    return rows_from(acc)


# ---------- South Africa, SARS trade statistics data download (ASP.NET form) ----------
SARS = "https://tools.sars.gov.za/tradestatsportal/"
SARS_P = "ctl00$ContentPlaceHolder1$"
MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
              "October", "November", "December"]


class SarsForm:
    """One session of the download page. Each choice is a postback that returns the page
    with the next list filled in, as the browser does; the file then comes from Download.aspx."""

    def __init__(self):
        jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        self.sel = {}
        self.page = self._open(urllib.request.Request(SARS + "data_download.aspx", headers=self._h()))

    @staticmethod
    def _h(extra=None):
        return {"User-Agent": "globalwastetrade-pipeline", **(extra or {})}

    def _open(self, req, raw=False):
        for i in range(4):
            try:
                with self.op.open(req, timeout=900) as r:
                    b = r.read()
                    return b if raw else b.decode("utf-8", "replace")
            except (urllib.error.URLError, ConnectionError, http.client.HTTPException, socket.timeout):
                if i == 3:
                    raise
                time.sleep(20 * (i + 1))

    def _state(self):
        return {html.unescape(n): html.unescape(v) for n, v in
                re.findall(r'<input type="hidden" name="([^"]+)" id="[^"]*" value="([^"]*)"', self.page)}

    def options(self, lst):
        """Checkbox index -> label for one of the page's drop-down lists."""
        return {int(i): html.unescape(t).strip() for i, t in re.findall(
            r'id="ctl00_ContentPlaceHolder1_%s_(\d+)"[^>]*/?>\s*<label for="[^"]+">([^<]*)</label>' % lst, self.page)}

    def post(self, target, extra=None):
        data = {**self._state(), **self.sel, **(extra or {}), "__EVENTTARGET": target, "__EVENTARGUMENT": ""}
        req = urllib.request.Request(SARS + "data_download.aspx", data=urllib.parse.urlencode(data).encode(),
                                     headers=self._h({"Content-Type": "application/x-www-form-urlencoded"}))
        self.page = self._open(req)

    def choose(self, lst, keep):
        for i, label in self.options(lst).items():
            if keep(label):
                self.sel[f"{SARS_P}{lst}${i}"] = "on"
        self.post(SARS_P + lst)

    def download(self):
        for c in set(re.findall(r'name="(ctl00\$ContentPlaceHolder1\$chkColumns\$\d+)"', self.page)):
            self.sel[c] = "on"
        self.post("", {SARS_P + "btnDownload": "Download"})
        if "Download.aspx" not in self.page:
            msg = re.findall(r'alert\("([^"]+)"\)', self.page)
            raise RuntimeError("SARS gave no file" + (f": {msg[-1]}" if msg else ""))
        return self._open(urllib.request.Request(SARS + "Download.aspx?&c=1", headers=self._h()), raw=True)


def xlsx_rows(blob):
    """Rows of the first sheet of an .xlsx file as dicts keyed by the header row (standard library only)."""
    import io
    import zipfile
    import xml.etree.ElementTree as ET
    ns = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    z = zipfile.ZipFile(io.BytesIO(blob))
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("x:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["x"])))
    sheet = next(n for n in z.namelist() if n.startswith("xl/worksheets/") and n.endswith(".xml"))
    out, header = [], None
    for row in ET.fromstring(z.read(sheet)).iter("{%s}row" % ns["x"]):
        vals = {}
        for c in row.findall("x:c", ns):
            col = re.match(r"[A-Z]+", c.get("r")).group(0)
            v = c.find("x:v", ns)
            if c.get("t") == "s" and v is not None:
                val = shared[int(v.text)]
            elif c.get("t") == "inlineStr":
                val = "".join(t.text or "" for t in c.iter("{%s}t" % ns["x"]))
            else:
                val = v.text if v is not None else ""
            vals[col] = val
        if header is None:
            header = vals
        else:
            out.append({header[k]: v for k, v in vals.items() if k in header})
    return out


def sars(month):
    y, m = month.split("-")
    chapters = sorted({h[:2] for h in HS4})
    acc = {}
    for flow, radio in (("X", "rdbExports"), ("M", "rdbImports")):
        form = SarsForm()
        form.sel[SARS_P + "tradeType"] = radio
        form.post(SARS_P + radio)
        form.sel[SARS_P + "focusArea"] = "rdbTariffs"
        form.post(SARS_P + "rdbTariffs")
        form.choose("ddlChapters", lambda t: t.split(" ")[0].zfill(2) in chapters)
        form.choose("ddlTariffs", lambda t: t.startswith(tuple(HS4)))
        form.choose("ddlCountries", lambda t: True)
        years = form.options("ddlYears")
        if y not in years.values():
            return []
        form.choose("ddlYears", lambda t: t == y)
        if MONTH_FULL[int(m) - 1] not in form.options("ddlMonths").values():
            return []
        form.choose("ddlMonths", lambda t: t == MONTH_FULL[int(m) - 1])
        sars_rows(acc, xlsx_rows(form.download()), flow, f"{y}{m}")
    return rows_from(acc)


def sars_rows(acc, items, flow, period):
    """Exports by country of destination, imports by country of origin. Quantity counts only
    where the statistical unit is kilograms."""
    side = "CountryOfDestination" if flow == "X" else "CountryOfOrigin"
    for it in items:
        if str(it.get("YearMonth")) != period or not str(it.get("Tariff", "")).startswith(tuple(HS4)):
            continue
        qty, value = _num(it.get("StatisticalQuantity")), _num(it.get("CustomsValue"))
        if not (qty or value):
            continue
        par = (it.get(side) or "").strip()
        add(acc, "sars", "ZAF", iso3_from_iso2(par), it.get(side + "Name") or par, flow, it["Tariff"], period,
            qty if it.get("StatisticalUnit") == "KG" else 0, value, "ZAR")


# ---------- Singapore, SingStat Table Builder (Enterprise Singapore detailed trade) ----------
SINGSTAT = "https://tablebuilder.singstat.gov.sg/api/table/tabledata/"
SINGSTAT_TABLES = (("T010001", "value"), ("T010002", "quantity"))   # S$ thousand; tonnes
# Total exports = domestic exports plus re-exports. Renamed in December 2026 (before: EXPORTS, IMPORTS).
SINGSTAT_FLOWS = {"EXPORTS": "X", "IMPORTS": "M", "MERCHANDISE EXPORTS": "X", "MERCHANDISE IMPORTS": "M"}
# Groups of markets, not countries. Other markets with no ISO code are kept by name.
SINGSTAT_GROUPS = {"WORLD", "APEC", "ASEAN", "CARRIBBEAN", "CENTRAL ASIA", "CLMV", "EAST ASIA + TAIWAN",
                   "EUROPEAN UNION", "GCC", "LATIN AMERICA", "MIDDLE EAST", "NAFTA", "SOUTH ASIA"}
SINGSTAT_ISO = CODES.get("singstat_iso", {})
SINGSTAT_KG = {"TNE": 1000.0, "KGM": 1.0}
MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def singstat_rows_for(table, period, search):
    out, cursor = [], None
    while True:
        q = {"timeFilter": period, "search": search, "limit": 5000}
        if cursor:
            q["cursor"] = cursor
        res = get(SINGSTAT + table + "?" + urllib.parse.urlencode(q, quote_via=urllib.parse.quote),
                  headers={"Accept": "*/*"})
        data = res.get("Data") or {}
        if res.get("StatusCode") not in (None, 200):
            raise RuntimeError(f"SingStat {table}: {res.get('Message') or data.get('error')}")
        out += data.get("rows") or []
        if not data.get("isMore"):
            return out
        cursor = data["nextCursor"]


def singstat(month):
    y, m = month.split("-")
    period = f"{y} {MONTH_ABBR[int(m) - 1]}"
    acc = {}
    # Each answer takes several seconds, so six are asked for at a time.
    asks = [(hs, table, measure) for hs in prefixes() for table, measure in SINGSTAT_TABLES]
    with ThreadPoolExecutor(max_workers=6) as pool:
        for (hs, _, measure), items in zip(asks, pool.map(lambda a: singstat_rows_for(a[1], period, a[0]), asks)):
            singstat_rows(acc, items, measure, hs, f"{y}{m}")
    return rows_from(acc)


def singstat_rows(acc, items, measure, hs, period):
    """Eight-digit lines only, so subtotals are not counted twice. Quantity counts only for
    lines measured in tonnes or kilograms."""
    for it in items:
        line = it.get("hs8Products") or ""
        code, _, desc = line.partition(" - ")
        flow = SINGSTAT_FLOWS.get(it.get("tradeType"))
        market = (it.get("market") or "").strip()
        if not code.startswith(hs) or not wanted(code) or not flow or market in SINGSTAT_GROUPS:
            continue
        num = _num(it.get(measure))
        if not num:
            continue
        unit = desc.rstrip(")").rsplit("(", 1)[-1] if desc.endswith(")") else ""
        if measure == "quantity":
            if unit not in SINGSTAT_KG:
                continue
            kg, value = num * SINGSTAT_KG[unit], 0
        else:
            kg, value = 0, num * 1000
        add(acc, "singstat", "SGP", SINGSTAT_ISO.get(market) or iso3_from_name(market), market.title(),
            flow, code, period, kg, value, "SGD")


# ---------- Philippines, Philippine Statistics Authority (OpenSTAT PXWeb API) ----------
PSA = "https://openstat.psa.gov.ph/PXWeb/api/v1/en/DB/2L/IMT/"
# One table a year for each measure. Values are US$ (FOB for exports, CIF for imports);
# gross kilograms are the weights the Philippines reports to UN Comtrade as net weight.
PSA_TABLES = (("X", "FOB", "value"), ("X", "GKE", "kg"), ("M", "CIF", "value"), ("M", "GKI", "kg"))
PSA_ISO = CODES.get("psa_iso", {})
_PSA = {}
MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
               "October", "November", "December"]


def psa_post(table, body):
    req = urllib.request.Request(PSA + table, data=json.dumps(body).encode(),
                                 headers={"User-Agent": "globalwastetrade-pipeline", "Content-Type": "application/json"})
    for i in range(4):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return json.loads(r.read())
        except (urllib.error.URLError, json.JSONDecodeError):
            if i == 3:
                raise
            time.sleep(15 * (i + 1))


def psa_table(folder, year):
    """(table path, {country code: name}, {period code: month name}, {commodity code: AHTN code}) or None."""
    key = (folder, year)
    if key not in _PSA:
        found = [t["id"] for t in get(PSA + folder) if t.get("type") == "t" and str(t.get("text", "")).rstrip().endswith(year)]
        if not found:
            _PSA[key] = None
            return None
        path = f"{folder}/{found[0]}"
        meta = {v["code"]: dict(zip(v.get("values", []), v.get("valueTexts", []))) for v in get(PSA + path)["variables"]}
        country, periods = meta["Country"], meta["Period"]
        one = psa_post(path, {"query": [{"code": "Country", "selection": {"filter": "item", "values": [next(iter(country))]}},
                                        {"code": "Period", "selection": {"filter": "item", "values": [next(iter(periods))]}}],
                              "response": {"format": "json-stat2"}})
        _PSA[key] = (path, country, periods, one["dimension"]["Commodity Code"]["category"]["label"])
    return _PSA[key]


def psa(month):
    y, m = month.split("-")
    want = tuple(product_codes_hs6())
    acc = {}
    for flow, folder, measure in PSA_TABLES:
        t = psa_table(folder, y)
        if not t:
            return []
        path, country, periods, commodity = t
        per = [k for k, v in periods.items() if v.rstrip("P").strip() == MONTH_NAMES[int(m) - 1]]
        if not per:
            return []    # month not published yet
        sel = {k: v[:6] for k, v in commodity.items() if v.startswith(want)}
        if not sel:
            continue
        res = psa_post(path, {"query": [{"code": "Commodity Code", "selection": {"filter": "item", "values": list(sel)}},
                                        {"code": "Period", "selection": {"filter": "item", "values": per}}],
                              "response": {"format": "json"}})
        psa_rows(acc, res.get("data") or [], flow, measure, sel, country, f"{y}{m}")
        time.sleep(0.5)
    return rows_from(acc)


def psa_rows(acc, data, flow, measure, hs6_of, country, period):
    """data rows are {"key": [commodity, country, year, period], "values": ["123"]}; ".." means none."""
    for r in data:
        x = _num(r["values"][0]) if r["values"][0] not in ("..", "-", "") else 0
        if not x:
            continue
        name = country.get(r["key"][1], r["key"][1])
        iso = PSA_ISO.get(name) or iso3_from_name(name)
        add(acc, "psa", "PHL", iso, name, flow, hs6_of[r["key"][0]], period,
            x if measure == "kg" else 0, x if measure == "value" else 0, "USD")


# ---------- Türkiye, TurkStat (anonymous Qlik Sense engine) ----------
# TurkStat's foreign trade query pages (biruni.tuik.gov.tr/disticaretapp) are a front end
# for a public Qlik Sense app. Its engine speaks JSON-RPC over a websocket, so the query
# is sent straight to the engine. Fields: YIL year, AY month, IHRITH İhracat/İthalat,
# TARIFE6 HS6, ULKE_ADI partner (Turkish name), MIKTAR_1 quantity 1 (kg), DOLAR US$.
TUIK = "https://bi.tuik.gov.tr"
TUIK_MASHUP = TUIK + "/extensions/tuik-mashup/index.html?report_type=2"
TUIK_APP = os.environ.get("TUIK_APP", "8db826a9-59f2-4a33-a91e-88ca417dddf9")  # DT_OZEL_TR


class WebSocket:
    """Just enough of RFC 6455 for text messages (the standard library has no client)."""

    def __init__(self, url, headers):
        u = urllib.parse.urlsplit(url)
        raw = socket.create_connection((u.hostname, u.port or 443), timeout=300)
        self.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=u.hostname)
        key = base64.b64encode(os.urandom(16)).decode()
        path = u.path + ("?" + u.query if u.query else "")
        lines = [f"GET {path} HTTP/1.1", f"Host: {u.hostname}", "Upgrade: websocket",
                 "Connection: Upgrade", f"Sec-WebSocket-Key: {key}", "Sec-WebSocket-Version: 13"]
        lines += [f"{k}: {v}" for k, v in headers.items()]
        self.sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode())
        self.buf = b""
        while b"\r\n\r\n" not in self.buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("websocket closed during handshake")
            self.buf += chunk
        head, self.buf = self.buf.split(b"\r\n\r\n", 1)
        status = head.split(b"\r\n")[0].decode("latin-1")
        if " 101 " not in status:
            hdrs = [h for h in head.split(b"\r\n")[1:] if not h.lower().startswith(b"set-cookie")]
            raise RuntimeError(f"websocket refused: {status}; headers {b' | '.join(hdrs)[:500]!r}; "
                               f"body {self.buf[:300]!r}")

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 16)
            if not chunk:
                raise RuntimeError("websocket closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def _frame(self, op, data):
        n = len(data)
        head = bytearray([0x80 | op])
        if n < 126:
            head.append(0x80 | n)
        elif n < 65536:
            head.append(0x80 | 126)
            head += struct.pack(">H", n)
        else:
            head.append(0x80 | 127)
            head += struct.pack(">Q", n)
        mask = os.urandom(4)
        body = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(head) + mask + body)

    def send(self, text):
        self._frame(0x1, text.encode("utf-8"))

    def recv(self):
        msg = b""
        while True:
            b1, b2 = self._read(2)
            op, n = b1 & 0x0F, b2 & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            data = self._read(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            if op == 0x9:
                self._frame(0xA, data)
                continue
            if op == 0x8:
                raise RuntimeError("websocket closed by server")
            if op == 0xA:
                continue
            msg += data
            if b1 & 0x80:
                return msg.decode("utf-8")

    def close(self):
        try:
            self._frame(0x8, b"")
            self.sock.close()
        except OSError:
            pass


class QlikEngine:
    def __init__(self, ws):
        self.ws, self.n = ws, 0

    def call(self, handle, method, params):
        self.n += 1
        self.ws.send(json.dumps({"jsonrpc": "2.0", "id": self.n, "handle": handle,
                                 "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(f"Qlik {method}: {msg['error']}")
                return msg["result"]


def tuik_connect(tries=3):
    """Open an anonymous session, trying again when the connection times out."""
    for i in range(tries):
        try:
            return tuik_session()
        except OSError:  # covers time-outs, TLS handshakes and urllib's own errors
            if i == tries - 1:
                raise
            time.sleep(20 * (i + 1))


def tuik_session():
    """Open an anonymous session the way the public query page does."""
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    ua = {"User-Agent": "Mozilla/5.0 (globalwastetrade-pipeline)"}
    opener.open(urllib.request.Request(TUIK_MASHUP, headers=ua), timeout=120).read()
    xrf = "abcdefghijklmnop"
    token = None
    try:
        r = opener.open(urllib.request.Request(f"{TUIK}/qps/csrftoken?xrfkey={xrf}",
                                               headers={**ua, "X-Qlik-Xrfkey": xrf}), timeout=60)
        token = r.headers.get("qlik-csrf-token")
        r.read()
    except urllib.error.HTTPError as e:
        print(f"TurkStat: no csrf token ({e.code}), trying without")
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    print(f"TurkStat: cookies {[c.name for c in jar]}, csrf token {'yes' if token else 'no'}")
    q = {"reloadUri": TUIK_MASHUP}
    if token:
        q["qlik-csrf-token"] = token
    url = f"wss://bi.tuik.gov.tr/app/{TUIK_APP}?" + urllib.parse.urlencode(q)
    ws = WebSocket(url, {**ua, "Origin": TUIK, "Cookie": cookie})
    eng = QlikEngine(ws)
    doc = eng.call(-1, "OpenDoc", [TUIK_APP])["qReturn"]["qHandle"]
    return ws, eng, doc


def tuik_cube(eng, doc, dims, measures, page=2000):
    width = len(dims) + len(measures)
    obj = eng.call(doc, "CreateSessionObject", [{
        "qInfo": {"qType": "gwt-cube"},
        "qHyperCubeDef": {"qDimensions": [{"qDef": {"qFieldDefs": [d]}} for d in dims],
                          "qMeasures": [{"qDef": {"qDef": m}} for m in measures],
                          "qSuppressZero": True, "qSuppressMissing": True}}])["qReturn"]["qHandle"]
    size = eng.call(obj, "GetLayout", [])["qLayout"]["qHyperCube"]["qSize"]
    rows = []
    for top in range(0, size["qcy"], page):
        res = eng.call(obj, "GetHyperCubeData", ["/qHyperCubeDef", [
            {"qTop": top, "qLeft": 0, "qWidth": width, "qHeight": min(page, size["qcy"] - top)}]])
        for p in res["qDataPages"]:
            for cells in p["qMatrix"]:
                rows.append([c["qText"] for c in cells[:len(dims)]] +
                            [c.get("qNum") for c in cells[len(dims):]])
    eng.call(doc, "DestroySessionObject", [eng.call(obj, "GetLayout", [])["qLayout"]["qInfo"]["qId"]])
    return rows


TUIK_FLOW = {"İhracat": "X", "İthalat": "M"}


def tuik_countries():
    """Print TurkStat's partner list, to keep reference/national_codes.json in step."""
    ws, eng, doc = tuik_connect()
    try:
        for code, name, _ in sorted(tuik_cube(eng, doc, ["ULKE_KODU", "ULKE_ADI"], ["Count(ULKE_KODU)"]),
                                 key=lambda r: int(r[0]) if r[0].isdigit() else 0):
            mapped = TUIK_ISO.get(name)
            print(f"TUIKCOUNTRY|{code}|{name}|{mapped or ''}")
    finally:
        ws.close()


def tuik(month):
    period = month.replace("-", "")
    year, mon = int(month[:4]), int(month[5:7])
    ws, eng, doc = tuik_connect()
    try:
        latest = tuik_cube(eng, doc, [], ["Max(YIL*100+AY)"])
        print(f"TurkStat: latest month in the app {latest[0][0] if latest else '?'}")
        codes = ",".join(f'"{h}*"' for h in HS4)
        sel = f"{{<YIL={{{year}}},AY={{{mon}}},TARIFE6={{{codes}}}>}}"
        rows = tuik_cube(eng, doc, ["IHRITH", "TARIFE6", "ULKE_ADI", "OLCU_ADI"],
                         [f"Sum({sel} MIKTAR_1)", f"Sum({sel} DOLAR)"])
    finally:
        ws.close()
    missing = sorted({r[2] for r in rows if not TUIK_ISO.get(r[2])})
    if missing:
        print(f"TurkStat {month}: partners with no ISO code: " + "; ".join(missing))
    acc, units = {}, defaultdict(float)
    for flow_tr, hs6, partner, unit, kg, usd in rows:
        flow = TUIK_FLOW.get(flow_tr)
        if not flow:
            continue
        units[unit] += kg or 0
        add(acc, "tuik", "TUR", TUIK_ISO.get(partner), partner, flow, hs6, period, kg, usd, "USD")
    print(f"TurkStat {month}: quantity 1 by unit label (t): " +
          ", ".join(f"{u} {v / 1000:,.0f}" for u, v in sorted(units.items())))
    return rows_from(acc)


SOURCES = {
    "comext": comext,
    "hmrc": hmrc,
    "census": census,
    "estat": estat,
    "kcs": kcs,
    "hkcsd": hkcsd,
    "moc": moc,
    "psa": psa,
    "singstat": singstat,
    "sars": sars,
    "sunat": sunat,
    "tuik": tuik,
}


def months_back(n, today=None):
    today = today or dt.date.today()
    y, m = today.year, today.month
    out = []
    for _ in range(n):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        out.append(f"{y}-{m:02d}")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--source", default="all", help=", ".join(SOURCES) + " or all, comma separated")
    ap.add_argument("--month", action="append", help="YYYY-MM; repeat for several")
    ap.add_argument("--latest", type=int, default=0, help="also try the last N complete months")
    ap.add_argument("--parallel", action="store_true", help="download the sources side by side")
    ap.add_argument("--tuik-countries", action="store_true", help="list TurkStat partner names and stop")
    args = ap.parse_args()
    if args.tuik_countries:
        tuik_countries()
        return 0
    months = list(args.month or []) + months_back(args.latest)
    if not months:
        ap.error("give --month or --latest")
    names = list(SOURCES) if args.source == "all" else args.source.split(",")
    RAW.mkdir(parents=True, exist_ok=True)

    def run(s):
        """Every month of one source: (summary lines, failed)."""
        out, bad, empty, start = [], False, 0, time.time()
        for month in months:
            try:
                rows = SOURCES[s](month)
            except Exception as e:  # report and carry on with the other months and sources
                out.append(f"| {s} | {month} | not fetched: {str(e)[:160]} |")
                bad = bad or s in ("comext", "hmrc")
                continue
            if not rows:
                out.append(f"| {s} | {month} | no rows yet |")
                empty += 1
                continue
            path = RAW / f"{s}_{month.replace('-', '')}.json"
            path.write_text(json.dumps(rows), encoding="utf-8")
            codes_file(path).write_text(",".join(c for c in HS4 if c not in UNANSWERED[s]), encoding="utf-8")
            kt = {f: sum(r["kg"] for r in rows if r["flow"] == f) / 1e6 for f in "XM"}
            unmatched = sorted({r["partnerName"] for r in rows if not r["partnerISO"]})
            note = f"{len(rows)} rows, exports {kt['X']:.1f} kt, imports {kt['M']:.1f} kt"
            if unmatched:
                note += "; partners with no ISO code: " + ", ".join(unmatched[:12])
            out.append(f"| {s} | {month} | {note} |")
        if empty == len(months) >= 6:  # a source that answers but gives nothing has probably changed its format
            out.append(f"| {s} | all | no rows in any month: check whether the source has changed |")
            bad = True
        print(f"{s}: {len(months)} months in {(time.time() - start) / 60:.0f} minutes", flush=True)
        return out, bad

    # Each source is a different host, so with --parallel they download side by side.
    if args.parallel:
        with ThreadPoolExecutor(max_workers=len(names)) as pool:
            results = list(pool.map(run, names))
    else:
        results = [run(s) for s in names]
    summary = [line for out, _ in results for line in out]
    failed = any(bad for _, bad in results)
    report = "| Source | Month | Result |\n| --- | --- | --- |\n" + "\n".join(summary)
    print(report)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("## National trade data\n\n" + report + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
