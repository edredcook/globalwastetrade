python pipeline/fetch_national.py --source kcs --month 2026-11 --month 2026-10 --month 2026-09 --month 2026-01 --month 2025-06
python - <<'PY'
import json, glob
from collections import defaultdict
for f in sorted(glob.glob("pipeline/raw/national/kcs_*.json")):
    rows = json.load(open(f))
    t = defaultdict(float)
    for r in rows:
        t[(r["flow"], r["cmd"][:4])] += r["kg"] / 1e6
    print(f, len(rows), {k: round(v, 1) for k, v in sorted(t.items()) if v > 1})
PY
