"""Reading and writing the group files in site/data: plastic_<year>.json and <group>_<year>.json.

A group file keeps its own streams under "hidden". Streams it carries for another group
(plastic's copy of used clothing, metals' copy of e-waste, and so on) are used by the Explorer
only when it counts material content, so they are written to site/data/claims/<same name> and
the group file lists them under "claims". A whole-shipments visit to the Explorer then
downloads only the group's own streams. No number changes: read() puts the file back together
exactly as it was, streams in their original order, so every pipeline step sees the whole file.

Read and write group files through read() and write().
"""
import json
from pathlib import Path

SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
CLAIMS = SITE_DATA / "claims"

# The home group of each stream that sits in more than one group file (the Explorer's HOME,
# site/controls.js). Every other stream is only ever in its own group's file.
MIXED_HOME = {
    "fibre": "textiles", "clothing": "textiles", "rags": "textiles",
    "weee": "ewaste", "weeeo": "ewaste",
    "rdf": "rdf", "paper": "paper",
    "tyres": "plastic", "rubber": "plastic", "hardrubber": "plastic",
}


def group_of(path):
    """'plastic_2023.json' -> 'plastic'; 'metals_2023.json' -> 'metals'."""
    return Path(path).stem.rsplit("_", 1)[0]


def is_claim(group, key):
    return key in MIXED_HOME and MIXED_HOME[key] != group


def split(path, data):
    """(group file, claims file or None) for a whole group file."""
    g = group_of(path)
    hidden = data.get("hidden") or {}
    claims = [k for k in hidden if is_claim(g, k)]
    if not claims:
        return {k: v for k, v in data.items() if k != "claims"}, None
    main = {}
    for k, v in data.items():
        if k == "claims":
            continue
        main[k] = {s: r for s, r in hidden.items() if s not in claims} if k == "hidden" else v
    main["claims"] = claims
    return main, {"order": list(hidden), "hidden": {k: hidden[k] for k in claims}}


def read(path):
    """The whole group file, claims put back in their places."""
    path = Path(path)
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    claims = data.pop("claims", None)
    if not claims:
        return data
    with open(path.parent / "claims" / path.name, encoding="utf-8") as f:
        c = json.load(f)
    own = data.get("hidden") or {}
    data["hidden"] = {k: (c["hidden"][k] if k in c["hidden"] else own[k])
                      for k in c["order"] if k in own or k in c["hidden"]}
    for k in own:
        data["hidden"].setdefault(k, own[k])
    return data


def _dump(obj, path):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)


def write(path, data):
    """Write a whole group file: its own streams in place, its claims under claims/."""
    path = Path(path)
    main, claims = split(path, data)
    cpath = path.parent / "claims" / path.name
    _dump(main, path)
    if claims:
        cpath.parent.mkdir(exist_ok=True)
        _dump(claims, cpath)
    elif cpath.exists():
        cpath.unlink()
