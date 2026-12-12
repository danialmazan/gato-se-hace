#!/usr/bin/env python3
"""Build a self-hosted, projected city basemap from Geofabrik's Madrid OSM extract."""
import argparse
from collections import defaultdict
import gzip
import json
import math
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely import from_wkb
from shapely.geometry import box
from shapely.ops import transform

OUT = Path(__file__).resolve().parents[1] / "public/data/city"
# Local ETRS89 / UTM 30N metres, matching the census geometries.
EXTENT = box(-9000, -13000, 49000, 43000)
TO_UTM = Transformer.from_crs(4326, 25830, always_xy=True)
FACTORY = osmium.geom.WKBFactory()
MAJOR = {"motorway", "trunk", "primary", "secondary"}
MINOR = {"residential", "living_street", "tertiary", "unclassified", "pedestrian"}
PATHS = {"footway", "path", "steps", "cycleway", "service", "track"}
GREEN = {"forest", "grass", "meadow", "recreation_ground", "village_green", "allotments", "farmland", "orchard"}


def project(lon, lat, z=None):
    x, y = TO_UTM.transform(lon, lat)
    if isinstance(x, (tuple, list)):
        return [v - 420000 for v in x], [4495000 - v for v in y]
    return x - 420000, 4495000 - y


def coords(seq):
    return [round(v) for point in seq for v in point[:2]]


def parts(geom):
    if geom.is_empty:
        return
    if hasattr(geom, "geoms"):
        for member in geom.geoms:
            yield from parts(member)
    else:
        yield geom


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(value, separators=(",", ":"), ensure_ascii=False).encode()
    path.write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))


class City(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.tiles = defaultdict(lambda: defaultdict(list))

    def store(self, level, layer, geom, name="", tolerance=1):
        widths = {"city": 0, "streets": 4000, "blocks": 1000}
        width = widths[level]
        geom = geom.simplify(tolerance)
        if not geom.is_valid:
            geom = geom.buffer(0)
        if geom.is_empty or not geom.intersects(EXTENT):
            return
        geom = geom.intersection(EXTENT)
        x0, y0, x1, y1 = geom.bounds
        keys = [(x, y) for x in range(math.floor(x0 / width), math.floor(x1 / width) + 1)
                for y in range(math.floor(y0 / width), math.floor(y1 / width) + 1)] if width else [(0, 0)]
        for x, y in keys:
            clipped = geom.intersection(box(x*width, y*width, (x+1)*width, (y+1)*width)) if len(keys) > 1 else geom
            tile = self.tiles[level + (f"/{x}_{y}" if width else "")]
            for part in parts(clipped):
                if part.geom_type == "Polygon":
                    tile[layer].append([coords(part.exterior.coords), *[coords(r.coords) for r in part.interiors]])
                elif part.geom_type == "LineString" and part.length > 2:
                    tile[layer].append(coords(part.coords))
                    if name and part.length > 26:
                        mid = part.length / 2
                        a = part.interpolate(max(0, mid-16))
                        b = part.interpolate(min(part.length, mid+16))
                        p = part.interpolate(mid)
                        angle = math.degrees(math.atan2(b.y-a.y, b.x-a.x))
                        tile["labels"].append([name, round(p.x), round(p.y), round((angle+90)%180-90),
                                               round(part.length), layer])

    def way(self, way):
        tags = way.tags
        kind = tags.get("highway", "").removesuffix("_link")
        layer = ("avenue" if kind in MAJOR else "street" if kind in MINOR else "path" if kind in PATHS
                 else "river" if tags.get("waterway") in {"river", "stream", "canal"}
                 else "rail" if tags.get("railway") == "rail" and tags.get("tunnel") != "yes" else None)
        if not layer or len(way.nodes) < 2:
            return
        geom = transform(project, from_wkb(FACTORY.create_linestring(way)))
        name = tags.get("name", "")
        if layer in {"avenue", "river", "rail"}:
            self.store("city", layer, geom, name, 12)
        elif layer == "path":
            self.store("blocks", layer, geom, name, 1)
        else:
            self.store("streets", layer, geom, name, 3)

    def area(self, area):
        tags = area.tags
        layer = ("building" if tags.get("building") not in {None, "no"} else
                 "water" if tags.get("natural") == "water" or tags.get("waterway") == "riverbank" else
                 "park" if tags.get("landuse") in GREEN or tags.get("leisure") in {"park", "garden", "golf_course"}
                 or tags.get("natural") in {"wood", "scrub", "grassland", "heath"} else None)
        if not layer:
            return
        geom = transform(project, from_wkb(FACTORY.create_multipolygon(area)))
        if not geom.intersects(EXTENT):
            return
        if layer == "building":
            self.store("blocks", layer, geom, tolerance=1)
        else:
            level = "city" if geom.area >= 8000 else "streets"
            self.store(level, layer, geom, tolerance=8 if level == "city" else 2)
            if geom.area > 40000 and tags.get("name"):
                pt = geom.representative_point()
                self.tiles["city"]["places"].append([tags["name"], round(pt.x), round(pt.y), "park", round(geom.area)])

    def node(self, node):
        place = node.tags.get("place")
        name = node.tags.get("name")
        if name and place in {"city", "town", "village", "suburb", "neighbourhood"}:
            x, y = project(node.location.lon, node.location.lat)
            if -9000 < x < 49000 and -13000 < y < 43000:
                self.tiles["city"]["places"].append([name, round(x), round(y), place, 0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("madrid_pbf", type=Path)
    args = parser.parse_args()
    city = City()
    city.apply_file(str(args.madrid_pbf), locations=True, idx="flex_mem")
    for key, layers in city.tiles.items():
        dump(OUT / (key + ".json.gz"), layers)
    index = {level: sorted(k.split("/")[1] for k in city.tiles if k.startswith(level + "/"))
             for level in ("streets", "blocks")}
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    print(f"Wrote {len(city.tiles)} basemap tiles")


if __name__ == "__main__":
    main()
