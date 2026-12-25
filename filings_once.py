# One-off: cleaned tonnes by code and type of filing, for each reporter flow of a stream with both types.
import sys
from collections import defaultdict
sys.path.insert(0, "pipeline")
import build_site_data as b
print("year,file,stream,flow,code,filing,months,scale,tonnes")
for y in (2025, 2026):
    groups = [("mixed", b.STREAMS, None)] + [(c.get("raw", m), c["streams"], m) for m, c in b.MATERIALS.items() if c["streams"]]
    for name, streams, mat in groups:
        raw = b.load(b.RAW / f"comtrade_{name}_{y}.json")
        filed, scale = raw["meta"].get("filed") or {}, raw["meta"].get("scale") or {}
        used = {}
        b.mixed_streams(raw["data"], 10.0, streams, b.scrap_prices(mat, y) if mat else None, year=y if mat else None, used=used)
        for k, codes in used.items():
            acc = defaultdict(dict)
            for code, recs in codes.items():
                for (rep, fl, _), v in recs.items():
                    acc[f"{rep}{fl}"][code] = acc[f"{rep}{fl}"].get(code, 0) + v["t"]
            for flow, by in acc.items():
                kinds = {f"{c}:{flow}" in filed for c in by}
                if len(kinds) > 1 or (y == 2025 and k in ("fe", "sash") and flow in ("208X", "233X", "804X", "56M", "752M", "208M")):
                    for c, t in sorted(by.items()):
                        key = f"{c}:{flow}"
                        print(y, name, k, flow, c, "monthly" if key in filed else "annual", len(filed.get(key, [])),
                              scale.get(key, ""), round(t, 2), sep=",")
