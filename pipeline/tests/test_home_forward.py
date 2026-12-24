"""Home forwards old links that carry the Data Explorer's or the Overview's choices, and nothing else:
a link tagged by Facebook, a newsletter or an AI tool (?fbclid=, ?utm_source=) opens Home."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site"


def script():
    html = (SITE / "index.html").read_text(encoding="utf-8")
    return next(s for s in re.findall(r"<script>(.*?)</script>", html, re.S) if "location.replace" in s)


class HomeForward(unittest.TestCase):
    def test_every_explorer_choice_is_known(self):
        ex = (SITE / "explorer.html").read_text(encoding="utf-8")
        ts = (SITE / "timeseries.js").read_text(encoding="utf-8")
        keys = set()
        for name in ("VQ", "VS"):
            block = re.search(r"const %s=\[(.*?)\]\];" % name, ex, re.S).group(1)
            keys |= set(re.findall(r'\["(\w+)","#', block))
        for src in (ex, ts):
            keys |= set(re.findall(r'(?:\bq|\bQS|URLSearchParams\(location\.search\))\.get\("(\w+)"\)', src))
            keys |= set(re.findall(r'(?:searchParams|\bp)\.set\("(\w+)"', src))
        self.assertGreater(len(keys), 45)
        known = set(re.search(r"EX=/\^\((.*?)\)=/", script()).group(1).split("|"))
        self.assertEqual(keys - known, set(), "add these to EX in site/index.html")

    def test_where_links_go(self):
        node = shutil.which("node")
        if not node:
            raise unittest.SkipTest("node not installed")
        cases = {"": None, "?fbclid=x1": None, "?utm_source=chatgpt.com&utm_medium=email": None, "?ref=c": None,
                 "?mat=metals&year=2020": "explorer.html", "?utm_source=x&mat=all": "explorer.html", "?hv=1": "overview.html",
                 "?hv=1&fbclid=x": "overview.html", "#getdata": "explorer.html", "#h-paper": "overview.html", "?gclid=1#h-pl": "overview.html"}
        js = ("const C=JSON.parse(process.argv[1]);process.stdout.write(JSON.stringify(C.map(c=>{let to=null;"
              "const [s,h]=c.split('#');const location={search:s,hash:h?'#'+h:'',replace:u=>{to=u}};"
              "new Function('location',process.argv[2])(location);return to})))")
        out = json.loads(subprocess.run([node, "-e", js, json.dumps(list(cases)), script()], capture_output=True, text=True, check=True).stdout)
        for (link, page), got in zip(cases.items(), out):
            with self.subTest(link=link):
                self.assertEqual(got, page + link if page else None)


if __name__ == "__main__":
    unittest.main()
