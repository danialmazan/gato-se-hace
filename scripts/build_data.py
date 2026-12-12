#!/usr/bin/env python3
"""Build annual atlas data, section continuity, and the static street index."""
import csv
import gzip
import json
from collections import defaultdict
from pathlib import Path
import unicodedata

import numpy as np
from pyproj import Transformer
import shapefile
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
AUDIT = ROOT / "data/audit"
OUT = ROOT / "public/data"
MAP_YEARS = range(2007, 2027)
YEARS = range(2004, 2027)
ORIGIN = np.array([420000, 4495000])
SECTION_THRESHOLD = 0.90
# A smaller territorial transfer can materially affect a district profile.
THRESHOLDS = {"s": SECTION_THRESHOLD, "b": SECTION_THRESHOLD, "d": 0.99}
CONTINENTS = {
    "eu": "DE BG FR IT PL PT GB RO RU UA",
    "af": "DZ MA NG SN",
    "am": "AR BO BR CL CO CU DO EC PY PE UY VE",
    "as": "CN PK",
    "oc": "",
}
COUNTRY_NAMES = {
    "DE":"Alemania","BG":"Bulgaria","FR":"Francia","IT":"Italia","PL":"Polonia","PT":"Portugal",
    "GB":"Reino Unido","RO":"Rumanía","RU":"Rusia","UA":"Ucrania","DZ":"Argelia","MA":"Marruecos",
    "NG":"Nigeria","SN":"Senegal","AR":"Argentina","BO":"Bolivia","BR":"Brasil","CL":"Chile",
    "CO":"Colombia","CU":"Cuba","DO":"República Dominicana","EC":"Ecuador","PY":"Paraguay","PE":"Perú",
    "UY":"Uruguay","VE":"Venezuela","CN":"China","PK":"Pakistán",
}
CONTINENT_LABELS = {"eu":"europa","af":"africa","am":"america","as":"asia","oc":"oceania"}


def normalize(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.strip().lower().replace("rep.", "república"))
                   if not unicodedata.combining(c))


COUNTRY_KEYS = {key: normalize(value) for key, value in COUNTRY_NAMES.items()}
REGION_OF = {key: region for region, codes in CONTINENTS.items() for key in codes.split()}


def load(path):
    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8") as file:
            return json.load(file)
    return json.loads(path.read_text(encoding="utf-8"))


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")


def normalized(row):
    return {normalize(key): value for key, value in row.items()}


def historical_detail(raw, foreign):
    record = normalized(raw)
    named = {code: record[label] for code, label in COUNTRY_KEYS.items() if label in record}
    european = next(value for label, value in record.items()
                    if label.startswith(("total union europea", "comunitarios ue")))
    rest_europe = next(value for label, value in record.items()
                       if label.startswith(("total europa no", "total resto de europa", "europeos no")))
    continents = {"eu": european + rest_europe}
    continents.update({region: record.get("total " + label, 0)
                       for region, label in CONTINENT_LABELS.items() if region not in {"eu", "oc"}})
    continents["oc"] = foreign - sum(continents.values())
    for code, value in named.items():
        continents[REGION_OF[code]] -= value
    return named | {"@" + key: value for key, value in continents.items()}


def census_detail(raw):
    record = normalized(raw)
    result = {code: record[label] for code, label in COUNTRY_KEYS.items() if label in record}
    result.update({"@" + region: record["otros paises de " + label]
                   for region, label in CONTINENT_LABELS.items() if region != "oc"})
    result["@oc"] = record["oceania"]
    if "apatridas" in record:
        result["@stat"] = record["apatridas"]
    return result


def additive_rows(source):
    total = [None] * 8
    for row in source:
        for index, value in enumerate(row):
            if value is None:
                continue
            if isinstance(value, dict):
                if total[index] is None:
                    total[index] = dict.fromkeys(value, 0)
                for key, count in value.items():
                    total[index][key] += count
            else:
                total[index] = (total[index] or 0) + value
    return total


def diversity(values, total, common):
    if not values or total is None or total < 2 or not common.issubset(values):
        return None
    groups = {region: values.get("@" + region, 0) for region in CONTINENTS}
    groups["oc"] += values.get("@stat", 0)
    for code, number in values.items():
        if not code.startswith("@") and code not in common:
            groups[REGION_OF[code]] += number
    grouped = list(groups.values()) + [values[code] for code in common]
    assert sum(grouped) == total
    return round(1 - sum(count * (count - 1) for count in grouped) / (total * (total - 1)), 6)


def observations(year, old, census, parents):
    index = str(year)
    sections = {}
    if year < 2021:
        names = old["nat"][index]
        relation = old["rel"].get(index, {})
        born = old["birth"].get(index, {})
        for section, record in names.items():
            total = record.get("Total Población", record.get("TOTAL"))
            foreign = record["Total Extranjeros"]
            residence = relation.get(section, {})
            abroad = residence.get("Nacidos en el Extranjero")
            sections[section] = [
                total, abroad, foreign,
                residence.get("Misma Comunidad Autónoma. Misma Provincia. Mismo Municipio"),
                residence.get("Misma Comunidad Autónoma. Misma Provincia. Distinto Municipio"),
                residence.get("En distinta Comunidad Autónoma"),
                historical_detail(born[section], abroad) if born else None,
                historical_detail(record, foreign),
            ]
    else:
        for section, record in census["69211"][index].items():
            if record["Total"] is None:
                continue
            relation = census["69212"][index][section]
            sections[section] = [
                record["Total"], record["Extranjero"], census["69210"][index][section]["Extranjera"],
                relation["Mismo municipio al de residencia"], relation["Distinto municipio de la misma provincia"],
                relation["Distinta comunidad"], census_detail(census["66428"][index][section]),
                census_detail(census["66429"][index][section]),
            ]

    # The latest Census roster defines the common named categories for both variables.
    common = set(code for code in census_detail(census["66428"]["2025"][""]) if not code.startswith("@"))
    official_city = sections.pop("", None)
    if parents is not None:
        assert set(sections) == set(parents), (year, "geometry/count mismatch")
    city = additive_rows(sections.values())
    assert official_city is None or city == official_city, year

    groups = defaultdict(list)
    for section, record in sections.items():
        if parents:
            barrio, district = parents[section]
            groups["b" + barrio].append(record)
            groups["d" + district].append(record)
    rows = {section: record for section, record in sections.items()} if parents else {}
    rows.update({area: additive_rows(records) for area, records in groups.items()})
    rows["m"] = city

    birth_codes = list(city[6] or [])
    nationality_codes = list(city[7] or [])
    for area, record in rows.items():
        for total_index, values, min_year in ((1, record[6], 2011), (2, record[7], 2008)):
            if values is not None:
                assert min(values.values()) >= 0 and sum(values.values()) == record[total_index], (year, area)
            record.append(diversity(values, record[total_index], common) if year >= min_year else None)
        record[6] = [record[6][code] for code in birth_codes] if birth_codes else None
        record[7] = [record[7][code] for code in nationality_codes]
    return {"rows": rows, "codes": [birth_codes, nationality_codes]}


def bounds(geometry):
    return [int(round(value)) for value in shapely.bounds(geometry)]


def polygons(geometry):
    if geometry.geom_type == "Polygon":
        return [geometry]
    return [g for g in geometry.geoms if g.geom_type == "Polygon"]


def draw_path(geometry):
    output = []
    for polygon in polygons(geometry):
        for ring in [polygon.exterior, *polygon.interiors]:
            points = np.rint(np.asarray(ring.coords)[:-1]).astype(int)
            if np.unique(points, axis=0).shape[0] < 3:
                continue
            output.append(points.flatten().tolist())
    return output


def coverage(first, second):
    if first.equals(second):
        return 1
    return first.intersection(second).area / max(first.area, second.area)


def area_names():
    result = {"m": "Madrid"}
    for kind, prefix in (("barrios", "b"), ("distritos", "d")):
        data = load(AUDIT / f"municipal/{kind}.json")
        for item in next(iter(data["objects"].values()))["geometries"]:
            p = item["properties"]
            key = p["COD_BAR"] if kind == "barrios" else p["COD_DIS_TX"]
            result[prefix + key] = p["NOMBRE"]
    return result


def read_streets():
    groups = defaultdict(list)
    all_points = []
    with shapefile.Reader(str(AUDIT / "municipal/address-points.zip"), encoding="utf-8") as source:
        for record in source.iterShapeRecords(fields=["COD_VIA","VIA_CLASE","VIA_PAR","VIA_NOMBRE",
                                                      "COD_NDP","NUMERO","CALIFICADO","TIPO_NDP"]):
            props = record.record.as_dict()
            x, y = record.shape.points[0]
            key = props["COD_VIA"].strip()
            title = " ".join(props[k].strip() for k in ("VIA_CLASE","VIA_PAR","VIA_NOMBRE") if props[k].strip())
            number = str(int(props["NUMERO"])) if props["NUMERO"] is not None else ""
            number += props["CALIFICADO"].strip()
            position = [round(x - ORIGIN[0]), round(ORIGIN[1] - y)]
            groups[key].append((title, [props["COD_NDP"].strip(), number, *position, props["TIPO_NDP"].strip()], len(all_points)))
            all_points.append((x - ORIGIN[0], ORIGIN[1] - y))
    return groups, shapely.points(np.array(all_points))


def assign_addresses(year, geometry, keys, points, changes, previous):
    tree = shapely.STRtree(geometry)
    indexes = tree.query(points, predicate="intersects")
    first = np.full(len(points), -1)
    first[indexes[0]] = indexes[1]
    matches = np.bincount(indexes[0], minlength=len(points))
    by_point = defaultdict(list)
    for point, section in indexes[:, matches[indexes[0]] > 1].T:
        by_point[int(point)].append(keys[section][5:])
    output = [keys[index][5:] if index >= 0 else None for index in first]
    for point, alternatives in by_point.items():
        output[point] = sorted(alternatives)
    for i, current in enumerate(output):
        if previous is None or current != previous[i]:
            changes[i].extend((year, current))
    return output


def main():
    old = {kind: load(AUDIT / f"padron-continuo/{kind}.json.gz") for kind in ("rel", "nat", "birth")}
    census = {kind: load(AUDIT / f"annual-census/{kind}.json.gz")
              for kind in ("69210", "69211", "69212", "66428", "66429")}
    parent_index = defaultdict(dict)
    with (AUDIT / "boundaries/section-parents.csv").open() as source:
        for row in csv.DictReader(source):
            parent_index[int(row["year"])][row["section"]] = [row["barrio"], row["distrito"]]
    names = area_names()
    groups, address_points = read_streets()
    address_changes = [[] for _ in address_points]
    address_previous = None

    project = Transformer.from_crs(4326, 25830, always_xy=True)
    def map_coords(coords):
        x, y = project.transform(coords[:, 0], coords[:, 1])
        return np.column_stack((x - ORIGIN[0], ORIGIN[1] - y))

    previous_shape, anchors = {}, {}
    shapes_summary = []
    history = defaultdict(lambda: defaultdict(list))
    datasets, names_by_year = {}, {}
    for year in YEARS:
        observed = observations(year, old, census, parent_index.get(year))
        datasets[year] = {"codes": observed["codes"], "city": observed["rows"]["m"]}
        if year not in MAP_YEARS:
            continue
        parent_lookup = parent_index[year]
        features = load(AUDIT / f"boundaries/{year}.geojson.gz")["features"]
        keys = [feature["properties"]["CUSEC"] for feature in features]
        raw = shapely.transform(np.array([shape(f["geometry"]) for f in features]), map_coords)
        assert np.all(shapely.is_valid(raw)), year
        by_area = defaultdict(list)
        for key, geometry in zip(keys, raw):
            barrio, district = parent_lookup[key]
            by_area["b" + barrio].append(geometry)
            by_area["d" + district].append(geometry)
        all_geometry = dict(zip(keys, raw)) | {key: shapely.union_all(values) for key, values in by_area.items()}
        breaks, adjacent, drift = [], 0, 0
        for key, geometry in all_geometry.items():
            prefix = "s" if key.isdigit() else key[0]
            limit = THRESHOLDS[prefix]
            if key not in previous_shape:
                anchors[key] = geometry
                continue
            differs = coverage(previous_shape[key], geometry) < limit
            decayed = not differs and coverage(anchors[key], geometry) < limit
            if differs or decayed:
                breaks.append(key)
                anchors[key] = geometry
                if prefix == "s":
                    adjacent += differs
                    drift += decayed
        shapes_summary.append({"year": year, "adjacentSections": adjacent, "driftSections": drift,
                               "parents": [key for key in breaks if key[0] in "bd"]})
        previous_shape = all_geometry

        # Simplify after measuring continuity and assigning addresses to the full polygons.
        display = shapely.coverage_simplify(raw, 6)
        district_outline = {}
        for key in by_area:
            if key.startswith("d"):
                geom = all_geometry[key]
                anchor = geom.representative_point()
                district_outline[key] = [draw_path(geom.simplify(14)), [round(anchor.x), round(anchor.y)]]
        paths = [[key, draw_path(geometry), bounds(geometry)] for key, geometry in zip(keys, display)]
        city_bounds = [int(x) for x in shapely.total_bounds(raw)]
        dump(OUT / f"map/{year}.json", {"bounds": city_bounds, "sections": paths, "districts": district_outline})
        address_previous = assign_addresses(year, raw, keys, address_points, address_changes, address_previous)

        year_names = {}
        if year < 2018:
            year_names["b192"] = "Ambroz"
            year_names["b191"] = "Casco Histórico de Vicálvaro"
            year_names["b181"] = "Casco Histórico de Vallecas"
        if year < 2022:
            year_names["b171"] = "San Andrés"
        names_by_year[year] = year_names
        break_set = set(breaks)
        for area, row in observed["rows"].items():
            if area == "m":
                continue
            district = area[5:7] if area.isdigit() else area[1:3]
            history[district][area].append([year, row, int(area in break_set)])
        dump(OUT / f"year/{year}.json", {"areas": observed["rows"],
               "parents": parent_lookup, "breaks": breaks})
        print(year, len(paths), adjacent, drift, flush=True)

    for district, data in history.items():
        dump(OUT / f"trend/{district}.json", data)
    index, shards = [], defaultdict(dict)
    for i, (key, records) in enumerate(sorted(groups.items())):
        bucket = str(i // 48)
        index.append([key, records[0][0], bucket])
        shards[bucket][key] = [record + [address_changes[idx]] for _, record, idx in records]
    for bucket, data in shards.items():
        dump(OUT / f"street/{bucket}.json", data)
    dump(OUT / "streets.json", index)
    dump(OUT / "atlas.json", {"years": datasets, "names": names, "nameOverrides": names_by_year,
                             "common": [code for code in datasets[2025]["codes"][0] if not code.startswith("@")],
                             "countries": COUNTRY_NAMES, "continents": REGION_OF})
    dump(ROOT / "data/audit/boundaries/continuity-90.json", shapes_summary)


if __name__ == "__main__":
    main()
