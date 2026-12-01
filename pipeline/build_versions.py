"""Add a content hash for every file in site/data to site/data/manifest.json, under "v".

The pages fetch each data file with its hash (site/gwtdata.js), so browsers can keep a file for a
year and still get the new one as soon as it changes. Run last, after every other build step;
the monthly refresh workflow does this, and pipeline/tests/test_versions.py fails until it has
been run on changed data.

    python pipeline/build_versions.py
"""
import hashlib
import json
from pathlib import Path

SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
MANIFEST = SITE_DATA / "manifest.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:10]


def versions():
    return {p.relative_to(SITE_DATA).as_posix(): digest(p)
            for p in sorted(SITE_DATA.rglob("*")) if p.is_file() and p != MANIFEST}


def main():
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    man["v"] = versions()
    MANIFEST.write_text(json.dumps(man, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(man['v'])} file hashes to {MANIFEST.name}")


if __name__ == "__main__":
    main()
