#!/usr/bin/env python3
"""Build QATRA's governorate map from licence-safe open geometry.

Source (verified 2026-12-31 via the geoBoundaries API):
  geoBoundaries gbOpen TUN ADM1, 24 governorates
  API: https://www.geoboundaries.org/api/current/gbOpen/TUN/ADM1/
  boundaryLicense: Open Data Commons Open Database License 1.0 (ODbL)
  boundarySource:  OpenStreetMap, Wambacher
  licenseSource:   https://www.openstreetmap.org/copyright

Usage:
  curl -L -o /tmp/tun-adm1.geojson <simplifiedGeometryGeoJSON URL from API>
  python3 scripts/build_governorate_map.py /tmp/tun-adm1.geojson

Outputs (geometry remains ODbL; attribution in docs/DATA_SOURCES.md and
the site footer):
  js/governorates.js                  SVG paths + EN/FR/AR names + region
  data/tunisia_governorates.geojson   further-simplified derivative GeoJSON

Simplification: Douglas-Peucker, tolerance 0.008 degrees (~0.9 km),
coordinates rounded to 4 decimals. Boundaries are real governorate
boundaries, simplified for the web - not survey-grade.
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOLERANCE = 0.008

# shapeISO -> (region, name_en, name_fr, name_ar, label_dx, label_dy, show_label)
GOVERNORATES = {
    "TN-11": ("greater_tunis", "Tunis", "Tunis", "تونس", 14, -2, True),
    "TN-12": ("greater_tunis", "Ariana", "Ariana", "أريانة", -16, -8, False),
    "TN-13": ("greater_tunis", "Ben Arous", "Ben Arous", "بن عروس", 18, 10, False),
    "TN-14": ("greater_tunis", "Manouba", "Manouba", "منوبة", -20, 8, False),
    "TN-21": ("cap_bon_northeast", "Nabeul", "Nabeul", "نابل", 0, 0, True),
    "TN-22": ("cap_bon_northeast", "Zaghouan", "Zaghouan", "زغوان", 0, 0, True),
    "TN-23": ("cap_bon_northeast", "Bizerte", "Bizerte", "بنزرت", 0, 0, True),
    "TN-31": ("northwest", "Beja", "Béja", "باجة", 0, 0, True),
    "TN-32": ("northwest", "Jendouba", "Jendouba", "جندوبة", 0, 0, True),
    "TN-33": ("northwest", "Kef", "Le Kef", "الكاف", 0, 0, True),
    "TN-34": ("northwest", "Siliana", "Siliana", "سليانة", 0, 0, True),
    "TN-41": ("centre_west", "Kairouan", "Kairouan", "القيروان", 0, 0, True),
    "TN-42": ("centre_west", "Kasserine", "Kasserine", "القصرين", 0, 0, True),
    "TN-43": ("centre_west", "Sidi Bouzid", "Sidi Bouzid", "سيدي بوزيد", 0, 0, True),
    "TN-51": ("sahel", "Sousse", "Sousse", "سوسة", 16, 0, True),
    "TN-52": ("sahel", "Monastir", "Monastir", "المنستير", 22, 6, False),
    "TN-53": ("sahel", "Mahdia", "Mahdia", "المهدية", 0, 0, True),
    "TN-61": ("sahel", "Sfax", "Sfax", "صفاقس", 0, 0, True),
    "TN-71": ("south", "Gafsa", "Gafsa", "قفصة", 0, 0, True),
    "TN-72": ("south", "Tozeur", "Tozeur", "توزر", 0, 0, True),
    "TN-73": ("south", "Kebili", "Kébili", "قبلي", 0, 0, True),
    "TN-81": ("south", "Gabes", "Gabès", "قابس", 0, 0, True),
    "TN-82": ("south", "Medenine", "Médenine", "مدنين", 0, 0, True),
    "TN-83": ("south", "Tataouine", "Tataouine", "تطاوين", 0, 0, True),
}


def _perp_distance(point, start, end):
    if start == end:
        return math.hypot(point[0] - start[0], point[1] - start[1])
    num = abs(
        (end[1] - start[1]) * point[0]
        - (end[0] - start[0]) * point[1]
        + end[0] * start[1]
        - end[1] * start[0]
    )
    return num / math.hypot(end[1] - start[1], end[0] - start[0])


def simplify_ring(ring, tolerance=TOLERANCE):
    """Douglas-Peucker on a closed ring, keeping it closed."""
    pts = [tuple(p[:2]) for p in ring]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) <= 4:
        return pts + [pts[0]] if pts else pts

    def dp(points):
        if len(points) <= 2:
            return points
        start, end = points[0], points[-1]
        idx, dist = max(
            ((i, _perp_distance(p, start, end)) for i, p in enumerate(points[1:-1], 1)),
            key=lambda item: item[1],
        )
        if dist <= tolerance:
            return [start, end]
        return dp(points[: idx + 1])[:-1] + dp(points[idx:])

    # Split the ring at the point farthest from pts[0] so DP has real anchors.
    far = max(range(len(pts)), key=lambda i: math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]))
    half_a = dp(pts[: far + 1])
    half_b = dp(pts[far:] + [pts[0]])
    simplified = half_a[:-1] + half_b
    if len(simplified) < 4:  # never collapse a governorate away
        simplified = pts[:: max(1, len(pts) // 8)] + [pts[0]]
    return simplified


def ring_area(ring):
    total = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        total += x1 * y2 - x2 * y1
    return abs(total) / 2.0


def polygon_centroid(ring):
    cx = cy = area2 = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        cross = x1 * y2 - x2 * y1
        area2 += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if area2 == 0:
        return ring[0]
    return (cx / (3 * area2), cy / (3 * area2))


def main(source_path):
    data = json.loads(Path(source_path).read_text(encoding="utf-8"))
    features = data["features"]
    assert len(features) == 24, f"expected 24 governorates, got {len(features)}"

    govs = []
    all_points = []
    for feature in features:
        iso = feature["properties"]["shapeISO"]
        assert iso in GOVERNORATES, f"unknown governorate {iso}"
        region, en, fr, ar, dx, dy, show = GOVERNORATES[iso]
        geom = feature["geometry"]
        polygons = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        simplified_polys = []
        for polygon in polygons:
            rings = [simplify_ring(ring) for ring in polygon]
            # Drop specks (tiny islets) but keep real islands such as Djerba.
            if ring_area(rings[0]) < 0.0004:
                continue
            simplified_polys.append(rings)
            for ring in rings:
                all_points.extend(ring)
        assert simplified_polys, iso
        main_ring = max((p[0] for p in simplified_polys), key=ring_area)
        govs.append({
            "iso": iso, "region": region, "en": en, "fr": fr, "ar": ar,
            "dx": dx, "dy": dy, "label": show,
            "polygons": simplified_polys, "centroid": polygon_centroid(main_ring),
        })

    # Equirectangular projection fitted into a 400x560 viewBox.
    cos_lat = math.cos(math.radians(33.8))
    xs = [p[0] * cos_lat for p in all_points]
    ys = [p[1] for p in all_points]
    min_x, max_x, min_y, max_y = min(xs), max(xs), min(ys), max(ys)
    scale = min(376 / (max_x - min_x), 536 / (max_y - min_y))
    off_x = (400 - (max_x - min_x) * scale) / 2
    off_y = (560 - (max_y - min_y) * scale) / 2

    def project(point):
        return (
            round(off_x + (point[0] * cos_lat - min_x) * scale, 1),
            round(off_y + (max_y - point[1]) * scale, 1),
        )

    js_govs = []
    geojson_features = []
    for gov in sorted(govs, key=lambda g: g["iso"]):
        path_parts = []
        geo_polygons = []
        for polygon in gov["polygons"]:
            geo_rings = []
            for ring in polygon:
                pts = [project(p) for p in ring]
                path_parts.append(
                    "M" + "L".join(f"{x},{y}" for x, y in pts) + "Z"
                )
                geo_rings.append([[round(x, 4), round(y, 4)] for x, y in ring])
            geo_polygons.append(geo_rings)
        cx, cy = project(gov["centroid"])
        js_govs.append({
            "iso": gov["iso"], "region": gov["region"],
            "en": gov["en"], "fr": gov["fr"], "ar": gov["ar"],
            "labelX": round(cx + gov["dx"], 1), "labelY": round(cy + gov["dy"], 1),
            "label": gov["label"], "d": "".join(path_parts),
        })
        geojson_features.append({
            "type": "Feature",
            "properties": {
                "shapeISO": gov["iso"], "name_en": gov["en"],
                "name_fr": gov["fr"], "name_ar": gov["ar"],
                "qatra_region": gov["region"],
            },
            "geometry": {
                "type": "Polygon" if len(geo_polygons) == 1 else "MultiPolygon",
                "coordinates": geo_polygons[0] if len(geo_polygons) == 1 else geo_polygons,
            },
        })

    header = (
        '"use strict";\n'
        "/* QATRA governorate boundaries - real ADM1 geometry, simplified.\n"
        "   Source: geoBoundaries gbOpen TUN ADM1 (OpenStreetMap contributors,\n"
        "   via Wambacher), Open Data Commons Open Database License 1.0.\n"
        "   Attribution: (c) OpenStreetMap contributors; geoBoundaries.\n"
        "   Regenerate: scripts/build_governorate_map.py - see docs/DATA_SOURCES.md */\n"
    )
    js_path = ROOT / "js" / "governorates.js"
    js_path.write_text(
        header + "window.QATRA_GOVERNORATES = "
        + json.dumps(js_govs, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    geo_path = ROOT / "data" / "tunisia_governorates.geojson"
    geo_path.write_text(
        json.dumps(
            {
                "type": "FeatureCollection",
                "attribution": "(c) OpenStreetMap contributors; geoBoundaries gbOpen TUN ADM1",
                "license": "ODbL-1.0",
                "features": geojson_features,
            },
            ensure_ascii=False, separators=(",", ":"),
        ) + "\n",
        encoding="utf-8",
    )
    print(f"{js_path}: {js_path.stat().st_size} bytes, {len(js_govs)} governorates")
    print(f"{geo_path}: {geo_path.stat().st_size} bytes")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/tun-adm1.geojson")
