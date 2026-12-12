"""Build the Explorer map's optional base layers (Layers menu on the map).

    site/data/relief.webp Shaded relief of land and sea floor, equirectangular (plate carree),
                          4096 x 2048, longitude -180..180 and latitude 90..-90 (north up).
                          Grey: 128 is flat, darker faces away from a light in the north-west,
                          lighter faces towards it. The page turns grey into see-through
                          black and white over the map, so the colours keep their meaning.
                          Heights: Terrain Tiles on AWS (Mapzen/Tilezen "terrarium" PNGs,
                          https://registry.opendata.aws/terrain-tiles/; sources listed at
                          https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
    site/data/water.json  Lakes and rivers from Natural Earth 1:50m (public domain),
                          https://www.naturalearthdata.com, as compact GeoJSON.

The files do not change with the trade data; run this only to rebuild them, then
python pipeline/build_versions.py.

    python pipeline/build_basemap.py            # both
    python pipeline/build_basemap.py relief     # one
"""
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SITE_DATA = Path(__file__).resolve().parent.parent / "site" / "data"
TERRARIUM = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/{}.geojson"
ZOOM = 5            # 32 x 32 tiles of 256 px: 8192 px round the equator in Web Mercator
OUT_W, OUT_H = 4096, 2048
AZIMUTH, ALTITUDE = math.radians(315), math.radians(42)
MIN_LAKE = 0.05      # square degrees: smaller lakes are left out
MAX_RIVER_RANK = 6   # Natural Earth scalerank: 1 = largest rivers
LAND_Z, SEA_Z = 9.0, 2.2   # height exaggeration: land, and the sea floor (gentler)


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "globalwastetrade-basemap"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:
            if attempt == 3:
                raise


def build_relief():
    import numpy as np
    from PIL import Image

    n = 2 ** ZOOM
    def tile(xy):
        x, y = xy
        im = Image.open(io.BytesIO(get(TERRARIUM.format(z=ZOOM, x=x, y=y)))).convert("RGB")
        a = np.asarray(im, dtype=np.float64)
        return xy, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    size = 256 * n
    h = np.zeros((size, size), dtype=np.float32)
    with ThreadPoolExecutor(8) as ex:
        for (x, y), e in ex.map(tile, [(x, y) for x in range(n) for y in range(n)]):
            h[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = e
    print(f"Read {n * n} terrain tiles at zoom {ZOOM}")

    # Hillshade in Web Mercator. A pixel spans (earth circumference / size) * cos(latitude) metres.
    rows = np.arange(size) + 0.5
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * rows / size))))
    cell = 40075016.686 / size * np.cos(np.radians(lat))[:, None]
    zf = np.where(h > 0, LAND_Z, SEA_Z).astype(np.float32)
    hz = h * zf
    dzdx = (np.roll(hz, -1, axis=1) - np.roll(hz, 1, axis=1)) / (2 * cell)
    dzdy = (np.vstack([hz[1:], hz[-1:]]) - np.vstack([hz[:1], hz[:-1]])) / (2 * cell)
    # light from the north-west: x east, y south in image rows
    lx = math.cos(ALTITUDE) * math.sin(AZIMUTH)
    ly = -math.cos(ALTITUDE) * math.cos(AZIMUTH)
    lz = math.sin(ALTITUDE)
    norm = np.sqrt(dzdx ** 2 + dzdy ** 2 + 1)
    shade = (-dzdx * lx - dzdy * ly + lz) / norm          # cos of angle to the light
    flat = lz
    g = np.clip(128 + (shade - flat) * 300, 0, 255).astype(np.float32)

    # Resample to plate carree, bilinear in Mercator rows. Beyond 85.05 degrees: flat.
    out_lat = 90 - (np.arange(OUT_H) + 0.5) * 180 / OUT_H
    ok = np.abs(out_lat) < 85.0511
    yy = (1 - np.log(np.tan(np.radians(45 + np.clip(out_lat, -85.05, 85.05) / 2))) / math.pi) / 2 * size - 0.5
    xx = (np.arange(OUT_W) + 0.5) * size / OUT_W - 0.5
    y0 = np.clip(np.floor(yy).astype(int), 0, size - 2); fy = (yy - y0)[:, None]
    x0 = np.floor(xx).astype(int) % size; x1 = (x0 + 1) % size; fx = (xx - np.floor(xx))[None, :]
    top = g[y0][:, x0] * (1 - fx) + g[y0][:, x1] * fx
    bot = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x1] * fx
    out = top * (1 - fy) + bot * fy
    out[~ok] = 128
    Image.fromarray(np.round(out).astype(np.uint8), "L").save(SITE_DATA / "relief.webp", quality=75, method=6)
    print(f"Wrote relief.webp ({(SITE_DATA / 'relief.webp').stat().st_size // 1024} KB)")


def rnd(c):
    if isinstance(c[0], (int, float)):
        return [round(c[0], 2), round(c[1], 2)]
    return [rnd(x) for x in c]


def thin(line, tol=0.04):
    """Douglas-Peucker in degrees (0.04 degrees is about 4 km), then drop repeated points."""
    def dp(pts):
        if len(pts) < 3:
            return pts
        (x0, y0), (x1, y1) = pts[0], pts[-1]
        dx, dy = x1 - x0, y1 - y0
        L = math.hypot(dx, dy)
        best, idx = -1, 0
        for i in range(1, len(pts) - 1):
            x, y = pts[i]
            d = abs(dy * (x - x0) - dx * (y - y0)) / L if L else math.hypot(x - x0, y - y0)
            if d > best:
                best, idx = d, i
        if best <= tol:
            return [pts[0], pts[-1]]
        return dp(pts[:idx + 1])[:-1] + dp(pts[idx:])
    out = []
    for p in dp(line):
        if not out or p != out[-1]:
            out.append(p)
    return out


def ring_area(r):
    return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2


def build_water():
    lakes = json.loads(get(NE.format("ne_50m_lakes")))
    rivers = json.loads(get(NE.format("ne_50m_rivers_lake_centerlines")))
    feats = []
    for f in lakes["features"]:
        g = f["geometry"]
        if not g:
            continue
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        polys = [[thin(rnd(r)) for r in p] for p in polys if ring_area(p[0]) >= MIN_LAKE]
        polys = [[r for r in p if len(r) >= 4] for p in polys]
        polys = [p for p in polys if p]
        if polys:
            feats.append({"type": "Feature", "properties": {"k": "lake", "r": f["properties"].get("scalerank", 0)},
                          "geometry": {"type": "MultiPolygon", "coordinates": polys}})
    for f in rivers["features"]:
        g = f["geometry"]
        if not g:
            continue
        if (f["properties"].get("scalerank") or 0) > MAX_RIVER_RANK:
            continue
        lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
        lines = [thin(rnd(l)) for l in lines]
        lines = [l for l in lines if len(l) >= 2]
        if lines:
            feats.append({"type": "Feature", "properties": {"k": "river", "r": f["properties"].get("scalerank", 0)},
                          "geometry": {"type": "MultiLineString", "coordinates": lines}})
    doc = {"type": "FeatureCollection", "source": "Natural Earth 1:50m lakes and rivers (public domain)", "features": feats}
    (SITE_DATA / "water.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote water.json ({len(feats)} features, {(SITE_DATA / 'water.json').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    which = sys.argv[1:] or ["relief", "water"]
    if "water" in which:
        build_water()
    if "relief" in which:
        build_relief()
