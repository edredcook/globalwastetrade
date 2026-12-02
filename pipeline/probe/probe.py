"""Temporary: look at national trade data sites from a GitHub runner (removed before merge)."""
import re, sys, json, urllib.request, urllib.parse, ssl, http.cookiejar

jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}


def fetch(url, data=None, headers=None, n=3000, show=True):
    h = dict(UA); h.update(headers or {})
    try:
        r = op.open(urllib.request.Request(url, data=data, headers=h), timeout=90)
        body = r.read()
        txt = body.decode("utf-8", "replace")
        print(f"\n=== {url} -> {r.status} {r.headers.get('Content-Type')} {len(body)} bytes")
        if show:
            print(txt[:n])
        return txt
    except Exception as e:
        print(f"\n=== {url} -> ERROR {e}")
        try:
            print(e.read()[:800].decode("utf-8", "replace"))
        except Exception:
            pass
        return ""


def grep(txt, pat, n=80):
    out = sorted(set(re.findall(pat, txt)))
    print(f"--- {pat}: {len(out)}")
    for x in out[:n]:
        print("   ", x)
    return out


what = sys.argv[1:] or ["korea", "abs", "statcan"]

if "korea" in what:
    base = "https://tradedata.go.kr"
    for p in ["/cts/hmpg/openETS0100148Q.do", "/cts/index.do", "/cts/hmpg/openETS0100037Q.do"]:
        t = fetch(base + p, n=600)
        js = grep(t, r'src="([^"]+\.js[^"]*)"')
        grep(t, r"[\"'](/cts/[A-Za-z0-9_/]+\.do)")
        grep(t, r"url\s*:\s*[\"']([^\"']+)")
        grep(t, r'name="([A-Za-z0-9_]+)"')
        for j in js:
            if "jquery" in j.lower() or "lib" in j.lower():
                continue
            jt = fetch(urllib.parse.urljoin(base + p, j), show=False)
            grep(jt, r"[\"'](/cts/[A-Za-z0-9_/]+\.do)")
            grep(jt, r"url\s*:\s*[\"']([^\"']+)")
    # menu page listing all queries
    t = fetch(base + "/cts/hmpg/retrieveSiteMap.do", n=200)
    grep(t, r"(openETS[0-9A-Z]+\.do)[^<]{0,40}", n=200)

if "korea2" in what:
    base = "https://tradedata.go.kr"
    fetch(base + "/cts/index.do", show=False)
    mj = fetch(base + "/cts/js/menu.js", show=False)
    i = mj.find("retrieveMenuList")
    print(mj[max(0, i - 1500):i + 1500])
    for meth in ("POST", "GET"):
        t = fetch(base + "/cts/hmpg/retrieveMenuList.do", data=b"" if meth == "POST" else None, show=False,
                  headers={"X-Requested-With": "XMLHttpRequest", "Accept": "application/json, text/javascript, */*",
                           "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"}, n=1500)
        try:
            for it in json.loads(t)["menuListResult"]:
                print("MENU", it["menuLvlVal"], it["menuId"], it["menuNm"], it["menuUrl"])
        except Exception as e:
            print("menu parse", e)
        if t:
            break

PAGE, MENU = "0100019", "ETS_MNK_10200000"
if "korea3" in what:
    base = "https://tradedata.go.kr"
    fetch(base + "/cts/index.do", show=False)
    for meth in ("POST", "GET"):
        url = base + "/cts/hmpg/openETS" + PAGE + "Q.do"
        data = urllib.parse.urlencode({"menuId": MENU}).encode()
        t = fetch(url if meth == "POST" else url + "?menuId=" + MENU, data=data if meth == "POST" else None,
                  headers={"Content-Type": "application/x-www-form-urlencoded", "Referer": base + "/cts/index.do"}, n=400)
        if "ETS0100037Q.js" in t or "시스템 에러" not in t:
            break
    js = grep(t, r'src="(/cts/js/ets/[^"]+\.js[^"]*)"')
    grep(t, r'(?:name|id)="([A-Za-z0-9_]+)"', n=200)
    for m in re.finditer(r"<select[^>]*>.*?</select>", t, re.S):
        print("SELECT", re.sub(r"\s+", " ", m.group(0))[:600])
    for j in js:
        jt = fetch(base + j, show=False)
        print(f"##### {j}")
        print(jt[:200000])

if "korea4" in what:
    base = "https://tradedata.go.kr"
    fetch(base + "/cts/index.do", show=False)
    pg = fetch(base + "/cts/hmpg/openETS0100019Q.do", data=b"menuId=ETS_MNK_10200000",
               headers={"Content-Type": "application/x-www-form-urlencoded"}, show=False)
    for m in re.finditer(r'<input\b[^>]*>', pg, re.S):
        x = re.sub(r"\s+", " ", m.group(0))
        if re.search(r"radio|subHs|checkd|cnty|comnCd|token|csrf", x, re.I):
            print("INPUT", x[:200], "|", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", pg[m.end():m.end() + 150]))[:60])
    print("META", re.findall(r'<meta[^>]*(?:csrf|token)[^>]*>', pg, re.I))
    aj = fetch(base + "/cts/js/kcs4g/kcs4g_ajax.js", show=False)
    i = aj.find("$.ajax")
    print(aj[max(0, i - 2500):i + 2500])
    hdr = {"X-Requested-With": "XMLHttpRequest", "Accept": "application/json, text/javascript, */*; q=0.01",
           "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "Referer": base + "/cts/hmpg/openETS0100019Q.do",
           "Origin": base}
    for variant in [dict(subHsSgn=""), dict(subHsSgn="Y", hsSgnGrpCol="HS4_SGN", hsSgnWhrCol="HS4_SGN", hsSgn="3915")]:
        p = {"tradeKind": "ETS_MNK_1020000E", "priodKind": "MON", "priodFr": "202609", "priodTo": "202609",
             "statsBase": "acptDd", "ttwgTpcd": "1", "selectPaging": "1", "showPagingLine": "100",
             "sortColumn": "", "sortOrder": "", "cntyNm": "", "hsSgnGrpCol": "HS6_SGN", "hsSgnWhrCol": "HS6_SGN",
             "hsSgn": "391510,391520,391530,391590,470710"}
        p.update(variant)
        t = fetch(base + "/cts/hmpg/retrieveTrade.do", data=urllib.parse.urlencode(p).encode(), headers=hdr, n=0)
        js = json.loads(t)
        print("count", js["count"], "items", len(js["items"]))
        for it in js["items"][:4] + js["items"][-2:]:
            print({k: v for k, v in it.items() if v not in ("", None, 0, [], 1) or k in ("ttwgTpcd",)})
    sys.path.insert(0, "pipeline")
    import fetch_national as fn
    codes = []
    for h in fn.HS4:
        codes += fn.HS6_OF.get(h, [h])
    print("codes", len(codes), codes)
    for lines, cs in [("5000", codes), ("100", codes)]:
        p = {"tradeKind": "ETS_MNK_1020000E", "priodKind": "MON", "priodFr": "202609", "priodTo": "202609",
             "statsBase": "acptDd", "ttwgTpcd": "1", "selectPaging": "1", "showPagingLine": lines,
             "sortColumn": "", "sortOrder": "", "cntyNm": "", "hsSgnGrpCol": "HS6_SGN", "hsSgnWhrCol": "HS6_SGN",
             "hsSgn": ",".join(cs), "subHsSgn": ""}
        t = fetch(base + "/cts/hmpg/retrieveTrade.do", data=urllib.parse.urlencode(p).encode(), headers=hdr, n=300)
        try:
            js = json.loads(t)
            print("lines", lines, "count", js["count"], "items", len(js["items"]))
        except Exception as e:
            print("ERR", e)

if "th" in what:
    base = "https://tradereport.moc.go.th"
    t = fetch(base + "/opendata/exportharmonizecountries", n=500)
    grep(t, r'src="([^"]+\.js[^"]*)"')
    grep(t, r"(https?://[^\"' ]*api[^\"' ]*)")
    grep(t, r"[\"'](/[A-Za-z0-9_/]*api[A-Za-z0-9_/]*)")
    for m in re.finditer(r"<(?:input|select)\b[^>]*>", t):
        print("FORM", re.sub(r"\s+", " ", m.group(0))[:200])
    for u in ["https://tradereport.moc.go.th/api/opendata/exportharmonizecountries?year=2026&month=8&hscode=391590",
              "https://dataapi.moc.go.th/export-harmonize-countries?year=2026&month=8&hs_code=391590",
              "https://dataapi.moc.go.th/import-harmonize-countries?year=2026&month=8&hs_code=470710"]:
        fetch(u, n=1500)

if "hk" in what:
    for u in ["https://tradeidds.censtatd.gov.hk/api/get?lang=EN&sv=VCm,QCm&freq=M&period=202608,202608&ttype=1&coclass=C&codeclass=HKHS6&code=391590,470710",
              "https://tradeidds.censtatd.gov.hk/api/get?lang=EN&sv=VCm,QCm&freq=M&period=202608,202608&ttype=4&ccclass=C&codeclass=HKHS6&code=391590"]:
        fetch(u, n=3000)

if "abs" in what:
    t = fetch("https://data.api.abs.gov.au/rest/dataflow/ABS", headers={"Accept": "application/vnd.sdmx.structure+json"}, show=False)
    try:
        js = json.loads(t)
        for f in js["data"]["dataflows"]:
            if "MERCH" in f["id"] or "TRADE" in f["id"].upper() or "trade" in f.get("name", "").lower():
                print("DATAFLOW", f["id"], f.get("version"), f.get("name"))
    except Exception as e:
        print("abs parse", e, t[:500])
    for df in ("MERCH_EXP", "MERCH_IMP"):
        fetch(f"https://data.api.abs.gov.au/rest/datastructure/ABS/{df}?references=codelist", headers={"Accept": "application/vnd.sdmx.structure+json"}, n=200)
        t = fetch(f"https://data.api.abs.gov.au/rest/dataflow/ABS/{df}?references=all", headers={"Accept": "application/vnd.sdmx.structure+json"}, show=False)
        try:
            js = json.loads(t)
            for d in js["data"].get("dataStructures", []):
                for dim in d["dataStructureComponents"]["dimensionList"]["dimensions"]:
                    print(df, "DIM", dim["id"], dim.get("localRepresentation", {}).get("enumeration"))
                for m in d["dataStructureComponents"].get("measureList", {}).get("measures", [])  or [d["dataStructureComponents"]["measureList"].get("primaryMeasure")]:
                    print(df, "MEASURE", m)
            for cl in js["data"].get("codelists", []):
                codes = cl.get("codes", [])
                print(df, "CODELIST", cl["id"], len(codes), [c["id"] + ":" + str(c.get("name"))[:30] for c in codes[:6]])
        except Exception as e:
            print("abs parse", e, t[:300])
        fetch(f"https://data.api.abs.gov.au/rest/data/ABS,{df}/all?startPeriod=2026-08&endPeriod=2026-10&detail=serieskeysonly", headers={"Accept": "application/vnd.sdmx.data+csv"}, n=1500)

if "statcan" in what:
    for u in ["https://www150.statcan.gc.ca/t1/cimt-cicm/en", "https://www150.statcan.gc.ca/n1/en/catalogue/65F0013X",
              "https://www150.statcan.gc.ca/n1/pub/71-607-x/2021004/index-eng.htm"]:
        t = fetch(u, n=300)
        grep(t, r'href="([^"]+\.(?:zip|csv)[^"]*)"')
        grep(t, r'href="([^"]*(?:cimt|CIMT)[^"]*)"')
