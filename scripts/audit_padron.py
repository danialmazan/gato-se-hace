#!/usr/bin/env python3
"""Verify the historical INE Padrón tables and extract Madrid section counts."""

import argparse
import hashlib
import json
from pathlib import Path
import re

from audit_annual_census import write_snapshot


FILES = {
    "birth": {year: "2806" for year in range(2011, 2023)},
    "rel": {2005: "05_28", **{year: "0528" for year in range(2006, 2011)},
            **{year: "2805" for year in range(2011, 2023)}},
    "nat": {2004: "03_28", 2005: "03_28", **{year: "0328" for year in range(2006, 2011)},
            **{year: "2803" for year in range(2011, 2023)}},
}


def parse_px(raw):
    source = raw.decode("latin-1")
    header, data = source.split("\nDATA=", 1)
    axis_names = []
    for axis_type in ("STUB", "HEADING"):
        fields = re.search(rf"^{axis_type}=(.*?);", header, re.M | re.S)
        axis_names.extend(re.findall(r'"([^"]+)"', fields.group(1)))
    labels = {
        axis: re.findall(r'"([^"]*)"', quoted_values)
        for axis, quoted_values in re.findall(r'^VALUES\("([^"]+)"\)=(.*?);', header, re.M | re.S)
    }
    sex, section, category = axis_names
    expected_cells = len(labels[sex]) * len(labels[section]) * len(labels[category])
    cells = data.strip().rstrip(";").split()
    if len(cells) != expected_cells:
        raise ValueError(f"Expected {expected_cells} cells, got {len(cells)}")
    sex_index = [label.casefold() for label in labels[sex]].index("ambos sexos")
    categories = labels[category]
    rows = {}
    for section_index, key in enumerate(labels[section]):
        if not re.fullmatch(r"28079\d{5}", key):
            continue
        start = (sex_index * len(labels[section]) + section_index) * len(categories)
        data_row = cells[start:start + len(categories)]
        if any(not re.fullmatch(r"\d+(?:\.0+)?", cell) for cell in data_row):
            raise ValueError(f"Unexpected published cell in section {key}")
        rows[key] = {label: int(cell.partition(".")[0]) for label, cell in zip(categories, data_row)}
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("downloads", type=Path, help="directory with the historical PX files")
    parser.add_argument("output", type=Path, help="directory for the Madrid-only audit snapshots")
    options = parser.parse_args()
    options.output.mkdir(parents=True, exist_ok=True)
    manifest = {}
    section_ids = {}
    for variable, file_ids in FILES.items():
        records = {}
        for year, file_id in file_ids.items():
            path = options.downloads / f"{year}-{variable}.px"
            raw = path.read_bytes()
            rows = parse_px(raw)
            if not rows:
                raise ValueError(f"No Madrid sections found in {path.name}")
            keys = set(rows)
            if keys != section_ids.setdefault(year, keys):
                raise ValueError(f"Section ID mismatch among {year} sources")
            records[year] = rows
            summary = {
                "source_url": f"https://www.ine.es/jaxi/files/_px/es/px/t20/e245/p07/a{year}/l0/{file_id}.px",
                "source_sha256": hashlib.sha256(raw).hexdigest(),
                "sections": len(rows),
                "madrid_totals": {cat: sum(row[cat] for row in rows.values()) for cat in next(iter(rows.values()))},
            }
            manifest.setdefault(year, {})[variable] = summary
        write_snapshot(options.output / f"{variable}.json.gz", records)

    (options.output / "audit.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
