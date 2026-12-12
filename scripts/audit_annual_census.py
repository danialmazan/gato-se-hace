#!/usr/bin/env python3
"""Extract Madrid aggregates and verify INE Annual Census downloads."""

import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path


TABLES = {
    "69211": "Lugar de nacimiento",
    "66428": "País de nacimiento",
    "69210": "Nacionalidad",
    "66429": "País de nacionalidad",
    "69212": "Relación entre lugar de nacimiento y lugar de residencia",
}
YEARS = range(2021, 2027)


def extract(delimited_file, category_column):
    years = {year: {} for year in YEARS}
    with delimited_file.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source, delimiter=";")
        for row in rows:
            municipality = row.get("Municipios") or ""
            if municipality.partition(" ")[0] != "28079" or row["Sexo"] != "Total":
                continue
            section = row["Secciones"].partition(" ")[0]
            year = int(row["Periodo"])
            category = row[category_column]
            text = row["Total"].replace(".", "").strip()
            value = int(text) if text else None
            counts = years[year].setdefault(section, {})
            if category in counts:
                raise ValueError(f"{delimited_file}: duplicate {year} {section} {category}")
            counts[category] = value
    return years


def audit(tables):
    summary = {}
    for year in YEARS:
        foreign = tables["69211"][year]
        detailed_birth = tables["66428"][year]
        city = foreign[""]
        keys = set(foreign)
        populated = {key for key, counts in foreign.items() if counts["Total"] is not None}
        sections = populated - {""}
        for table_id, years in tables.items():
            rows = years[year]
            if set(rows) != keys:
                raise ValueError(f"{table_id}: section roster mismatch in {year}")
            categories = set(rows[""])
            for key, record in rows.items():
                if set(record) != categories:
                    raise ValueError(f"{table_id}: incomplete row {year} {key}")
                if key not in populated:
                    if any(value is not None for value in record.values()):
                        raise ValueError(f"{table_id}: partly populated unpublished row {year} {key}")
                    continue
                if record["Total"] != foreign[key]["Total"]:
                    raise ValueError(f"{table_id}: total mismatch {year} {key}")
                if sum(value for cat, value in record.items() if cat != "Total") != record["Total"]:
                    raise ValueError(f"{table_id}: component sum mismatch {year} {key}")
            for category in categories:
                if sum(rows[key][category] for key in sections) != rows[""][category]:
                    raise ValueError(f"{table_id}: {category} section sum mismatch in {year}")

        grouped = {cat for cat in detailed_birth[""] if cat.startswith("Otros países") or cat == "Oceanía"}
        named = set(detailed_birth[""]) - grouped - {"Total", "España"}
        ambiguous = tied = 0
        for key in sections:
            record = detailed_birth[key]
            high = max(record[name] for name in named)
            ambiguous += max(record[group] for group in grouped) >= high
            tied += sum(record[name] == high for name in named) > 1
        named_births = sum(detailed_birth[""][name] for name in named)
        summary[year] = {
            "populated_sections": len(sections),
            "unpublished_roster_slots": len(keys) - len(populated),
            "residents": city["Total"],
            "foreign_born": city["Extranjero"],
            "foreign_nationality": tables["69210"][year][""]["Extranjera"],
            "named_foreign_births": named_births,
            "named_birthplace_countries": sorted(named),
            "sections_with_named_leader_tie": tied,
            "sections_where_a_group_equals_or_exceeds_the_named_leader": ambiguous,
        }
    return summary


def write_snapshot(path, records):
    with path.open("wb") as target, gzip.GzipFile(filename="", mode="wb", fileobj=target, mtime=0) as compressed:
        compressed.write(json.dumps(records, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("downloads", type=Path, help="directory with the five fully downloaded INE CSVs")
    parser.add_argument("output", type=Path, help="directory for the Madrid-only audit snapshots")
    options = parser.parse_args()
    options.output.mkdir(parents=True, exist_ok=True)
    tables = {}
    sources = {}
    for table_id, category_column in TABLES.items():
        path = options.downloads / f"{table_id}.csv"
        tables[table_id] = extract(path, category_column)
        digest = hashlib.sha256()
        with path.open("rb") as source:
            for block in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(block)
        sources[table_id] = {
            "category_column": category_column,
            "url": f"https://www.ine.es/jaxiT3/files/t/csv_bdsc/{table_id}.csv",
            "source_bytes": path.stat().st_size,
            "source_sha256": digest.hexdigest(),
        }

    summary = audit(tables)
    for table_id, records in tables.items():
        write_snapshot(options.output / f"{table_id}.json.gz", records)
    report = {"tables": sources, "years": summary}
    (options.output / "audit.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
