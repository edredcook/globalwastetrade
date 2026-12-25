"""Check that every outside address in the page text still answers.

    python pipeline/check_links.py            # prints the addresses that fail

Reads the addresses in site/content/*.json, site/*.html and site/controls.js. An address counts as
broken only when the server says the page is gone (404 or 410) or the host does not exist. Servers that
refuse scripts (401, 403, 405, 429), time out or fail on their side (5xx) are listed apart as not checked:
they need opening in a browser. Runs in .github/workflows/links.yml.
"""
import json
import re
import socket
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"
AGENT = "Mozilla/5.0 (compatible; link check)"
OWN = ("https://globalwastetrade.org", "https://www.globalwastetrade.org")
URL = re.compile(r"https?://[^\s\"'<>\\`]+")
SKIP = re.compile(r"w3\.org/|schema\.org|\$\{|\{[a-z]|/vendor/|creativecommons\.org/ns|localhost|globalwastetrade\.workers\.dev"
                  r"|goatcounter\.com|api\.github\.com")


def strings(o):
    if isinstance(o, dict):
        for v in o.values():
            yield from strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from strings(v)
    elif isinstance(o, str):
        yield o


def addresses(site=SITE):
    """{address: [files it is in]}"""
    out = {}
    files = sorted(site.glob("content/*.json")) + sorted(site.glob("*.html")) + [site / "controls.js"]
    for p in files:
        text = p.read_text(encoding="utf-8")
        for s in (strings(json.loads(text)) if p.suffix == ".json" else [text]):
            for u in URL.findall(s.replace("&amp;", "&")):
                u = u.split("#")[0].rstrip(".,;:")
                # A closing bracket belongs to the address only when it opened inside it, or is Markdown's.
                while u.endswith((")", "]")) and u.count("(") < u.count(")") + u.count("]"):
                    u = u[:-1].rstrip(".,;:")
                if u.startswith(OWN) or SKIP.search(u) or len(u) < 12:
                    continue
                out.setdefault(u, [])
                if p.name not in out[u]:
                    out[u].append(p.name)
    return out


def check(url, tries=2):
    """("ok" | "gone" | "unsure", detail)"""
    detail = ""
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return "ok", str(r.status)
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return "gone", str(e.code)
            detail = str(e.code)
        except urllib.error.URLError as e:
            if isinstance(e.reason, socket.gaierror):
                detail = "no such host"
                continue
            detail = str(e.reason)[:80]
        except Exception as e:  # timeouts, broken responses
            detail = type(e).__name__
    return ("gone" if detail == "no such host" else "unsure"), detail


def main():
    urls = addresses()
    with ThreadPoolExecutor(12) as ex:
        got = dict(zip(urls, ex.map(check, urls)))
    bad = {u: g for u, g in got.items() if g[0] == "gone"}
    unsure = {u: g for u, g in got.items() if g[0] == "unsure"}
    print(f"{len(urls)} addresses: {len(urls) - len(bad) - len(unsure)} answer, {len(bad)} gone, {len(unsure)} not checked.")
    for title, rows in (("Gone", bad), ("Not checked (open in a browser)", unsure)):
        if rows:
            print(f"\n{title}:")
            for u, (_, d) in sorted(rows.items()):
                print(f"- {u} ({d}; {', '.join(urls[u])})")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
