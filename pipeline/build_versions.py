"""Content hashes, so browsers can keep files for a year and still get a new one as soon as it changes.

1. Every file in site/data goes into site/data/manifest.json, under "v". The pages fetch each data
   file with its hash (site/gwtdata.js).
2. Every script and style sheet a page loads from this site (src="x.js?v=..." and
   href="x.css?v=...") gets the file's own hash in ?v=. render.yaml keeps .js and .css for a year,
   so a new tab needs only the page itself, its text and its data from the network.
3. The date the dataset was last built (the latest "built" date in any file in site/data) goes into
   the manifest as "updated" and into every page's footer (<footer class="gf" data-updated="...">),
   which shows it as 'Dataset last updated' and uses it in the citation. It moves on with each refresh.

Run last, after every other build step and after any change to a .js or .css file in site/; the
monthly refresh workflow does this, and pipeline/tests/test_versions.py fails until it has been run.

    python pipeline/build_versions.py
"""
import hashlib
import json
import re
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
SITE_DATA = SITE / "data"
MANIFEST = SITE_DATA / "manifest.json"
# A script or style sheet on this site, with or without ?v=: src="landing.js?v=20", href="/vendor/fonts/fonts.css?v=1".
ASSET = re.compile(r'\b(src|href)="(?!https?:|//|data:)([^"?#]+\.(?:js|css))(?:\?v=[^"]*)?"')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def versions():
    return {p.relative_to(SITE_DATA).as_posix(): digest(p)
            for p in sorted(SITE_DATA.rglob("*")) if p.is_file() and p != MANIFEST}


BASE = re.compile(r'<base\s+href="(/[^"]*)"')


BUILT = re.compile(rb'"built":\s*"(\d{4}-\d\d-\d\d)"')
FOOTER = re.compile(r'(<footer class="gf"[^>]*?\bdata-updated=")[^"]*(")')
_updated = None


def updated():
    """The latest build date in site/data, as YYYY-MM-DD: when the dataset was last built."""
    global _updated
    if _updated is None:
        dates = (m.group(1).decode() for p in SITE_DATA.rglob("*.json") if p != MANIFEST
                 for m in BUILT.finditer(p.read_bytes()))
        _updated = max(dates, default="")
    return _updated


def asset_file(page, html, ref):
    """The file a page's src/href points at: from the site root if it starts with /, else from the
    page's <base href="/..."> if it has one, else beside the page."""
    if ref.startswith("/"):
        return SITE / ref.lstrip("/")
    base = BASE.search(html)
    return (SITE / base.group(1).lstrip("/") if base else page.parent) / ref


def assets(page, html):
    """(reference, file) for each script and style sheet the page loads from this site."""
    return [(m.group(2), asset_file(page, html, m.group(2))) for m in ASSET.finditer(html)]


def stamp(page, html):
    """The page with each of its scripts and style sheets carrying the file's hash in ?v=, and its
    footer carrying the dataset's last build date."""
    def one(m):
        f = asset_file(page, html, m.group(2))
        return f'{m.group(1)}="{m.group(2)}?v={digest(f)}"' if f.is_file() else m.group(0)
    html = ASSET.sub(one, html)
    up = updated()
    return FOOTER.sub(lambda m: m.group(1) + up + m.group(2), html) if up else html


def pages():
    return sorted(p for p in SITE.rglob("*.html") if SITE_DATA not in p.parents)


def main():
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    man["v"] = versions()
    man["updated"] = updated()
    MANIFEST.write_text(json.dumps(man, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(man['v'])} file hashes to {MANIFEST.name}; dataset last built {man['updated']}")
    changed = 0
    for p in pages():
        html = p.read_text(encoding="utf-8")
        new = stamp(p, html)
        if new != html:
            p.write_text(new, encoding="utf-8")
            changed += 1
    print(f"Stamped script and style hashes in {changed} of {len(pages())} pages")


if __name__ == "__main__":
    main()
