"""Write site/admin/fields.json, the field list the text editor at /admin/text.html reads.

It is .pages.yml (the Pages CMS config) as JSON, plus, for each content file that a page shows,
the order in which that page shows its text fields, so the editor numbers citations as the page does.
Run after changing .pages.yml:  python pipeline/build_admin_fields.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
OUT = SITE / "admin" / "fields.json"
KEEP = ("name", "label", "type", "description", "list", "fields")


def fields(fs):
    out = []
    for f in fs:
        g = {k: f[k] for k in KEEP if k in f}
        if isinstance(g.get("list"), dict):
            g["list"] = {"summary": (g["list"].get("collapsible") or {}).get("summary", "")}
        if "fields" in g:
            g["fields"] = fields(g["fields"])
        out.append(g)
    return out


def pages():
    """content name -> (html file, data-text paths in page order)"""
    out = {}
    for html in sorted(SITE.glob("*.html")):
        s = html.read_text(encoding="utf-8")
        m = re.search(r'<body[^>]*data-page="(\w+)"', s)
        if m:
            out[m.group(1)] = (html.name, re.findall(r'data-(?:text|md)="([\w.]+)"', s))
    return out


def build():
    import yaml
    cfg = yaml.safe_load((ROOT / ".pages.yml").read_text(encoding="utf-8"))
    P = pages()
    files = []
    for e in cfg["content"]:
        name = Path(e["path"]).stem
        html, order = P.get(name, ("", []))
        files.append({"name": name, "label": e["label"], "path": e["path"], "page": html, "order": order,
                      "fields": fields(e["fields"])})
    return {"repo": "edredcook/globalwastetrade", "branch": "main", "files": files}


def text():
    return json.dumps(build(), indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OUT.write_text(text(), encoding="utf-8")
    print("wrote", OUT.relative_to(ROOT))
