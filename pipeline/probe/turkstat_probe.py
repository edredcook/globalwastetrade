"""Temporary probe: capture how the TurkStat product-by-country report (a Qlik Sense mashup) gets its data."""
import json, os
from playwright.sync_api import sync_playwright

OUT = "probe_out"
os.makedirs(OUT, exist_ok=True)
URLS = [
    "https://bi.tuik.gov.tr/extensions/tuik-mashup/index.html?report_type=2",
    "https://veriportali.tuik.gov.tr/en/sdmx",
]
with sync_playwright() as p:
    b = p.chromium.launch()
    for i, u in enumerate(URLS):
        pg = b.new_page()
        frames = []
        def on_ws(ws):
            frames.append(f"WS OPEN {ws.url}")
            ws.on("framesent", lambda f: frames.append("> " + str(f)[:3000]))
            ws.on("framereceived", lambda f: frames.append("< " + str(f)[:3000]))
        pg.on("websocket", on_ws)
        reqs = []
        pg.on("request", lambda r: reqs.append(f"{r.method} {r.url}"))
        try:
            resp = pg.goto(u, timeout=90000, wait_until="networkidle")
            print(f"\n===== {i} {u} -> {resp.status if resp else None}")
        except Exception as e:
            print(f"\n===== {i} {u} -> ERR {e}")
        pg.wait_for_timeout(15000)
        try:
            print(pg.inner_text("body")[:5000])
            links = pg.eval_on_selector_all("a", "els => els.map(e => (e.innerText||'').trim().slice(0,80) + ' | ' + e.href)")
            print("--- links:")
            for l in links[:100]:
                print("  ", l)
        except Exception as e:
            print("(no body)", e)
        print("--- requests (non-asset):")
        for r in reqs:
            if not any(x in r for x in (".woff", ".png", ".svg", ".css", "fonts/", "google")):
                print("  ", r[:300])
        with open(f"{OUT}/ws_{i}.txt", "w") as fh:
            fh.write("\n".join(frames))
        print(f"--- websocket frames: {len(frames)} (first 40, 600 chars each)")
        for f in frames[:40]:
            print("  ", f[:600])
        pg.screenshot(path=f"{OUT}/{i}.png", full_page=True)
        open(f"{OUT}/{i}.html", "w").write(pg.content())
        pg.close()
    b.close()
