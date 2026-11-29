"""Temporary probe: what do the TurkStat foreign trade pages serve to a GitHub runner?"""
import os
from playwright.sync_api import sync_playwright

OUT = "probe_out"
os.makedirs(OUT, exist_ok=True)
URLS = [
    "https://biruni.tuik.gov.tr/disticaretapp/menu.zul",
    "https://biruni.tuik.gov.tr/disticaretapp/disticaret.zul?param1=4&param2=0&sitcrev=0&isicrev=0&sayac=5802",
    "https://biruni.tuik.gov.tr/disticaretapp/menu_ing.zul",
    "https://data.tuik.gov.tr/Kategori/GetKategori?p=dis-ticaret-104&dil=1",
    "https://data.tuik.gov.tr/Kategori/GetKategori?p=foreign-trade-104&dil=2",
    "https://ticaret.gov.tr/istatistikler/bakanlik-istatistikleri/gumruk-istatistikleri",
]
with sync_playwright() as p:
    b = p.chromium.launch()
    for i, u in enumerate(URLS):
        pg = b.new_page()
        reqs = []
        pg.on("request", lambda r: reqs.append(f"{r.method} {r.url}"))
        ok = True
        try:
            resp = pg.goto(u, timeout=60000, wait_until="networkidle")
            status = resp.status if resp else None
        except Exception as e:
            status, ok = f"ERR {e}", False
        print(f"\n===== {i} {u} -> {status}")
        try:
            print(pg.inner_text("body")[:6000])
            links = pg.eval_on_selector_all("a", "els => els.map(e => (e.innerText||'').trim().slice(0,80) + ' | ' + e.href)")
        except Exception as e:
            print(f"(no body: {e})")
            links = []
        print("--- links:")
        for l in links[:150]:
            print("  ", l)
        print("--- requests:")
        for r in reqs[:60]:
            print("  ", r)
        if ok:
            open(f"{OUT}/{i}.html", "w").write(pg.content())
            pg.screenshot(path=f"{OUT}/{i}.png", full_page=True)
        pg.close()
    b.close()
