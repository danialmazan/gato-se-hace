# Gato se hace

A bilingual atlas of where Madrid's residents were born, and how the city has changed between 2007 and 2026. The default map shows the 2026 Annual Population Census, with section figures marked provisional.

## Preview

```sh
npm ci
npm run dev
```

Open `/gato-se-hace/` for Spanish and `/gato-se-hace/en/` for English. The site uses React and Vite. Its Canvas map uses projected, locally packaged census sections and does not require WebGL, a basemap server or a geocoding API. The self-hosted city basemap includes street names, buildings, parks, waterways and railways. It uses a December 2026 OpenStreetMap snapshot for orientation across all years. The overview loads first, followed by street and building tiles for the visible area as the reader zooms. See the [map data licence](public/licenses/osm-basemap.txt). To regenerate it, install the packages in `requirements-data.txt` and run `python3 scripts/build_basemap.py path/to/madrid.osm.pbf` with the [Geofabrik Madrid extract](https://download.geofabrik.de/europe/spain/madrid.html). The browser requests one map vintage at a time. Street-number lists and local histories load when a reader opens them.

To preview the production build, run `npm run build` then `npm run preview`.

## Data

The browser reads generated files in `public/data/`. Their [source audit](docs/DATA_AUDIT.md) covers the original online sources, verification and the issue identified in the municipal workbooks and shapefiles. [Decision records](docs/adr) describe the source change, geographic continuity and comparisons.

The audited INE city extracts, municipal inputs and dated parent lookup are in `data/audit/`. To rebuild the browser files, install the dependencies in `requirements-data.txt` in a Python 3.10+ environment, install the R packages `readxl` and `jsonlite`, then run `npm run data:build`. The app and its static build do not need Python, R or access to the data providers.

## GitHub Pages

The repository is designed to publish as a GitHub Pages project named `gato-se-hace`, under a user site serving `danielalmazan.com`. Select **GitHub Actions** as the Pages source. The [Pages workflow](.github/workflows/pages.yml) publishes only `dist/`, with Spanish and English entry points and their own sharing metadata. If the site is hosted inside the main site's repository, copy the contents of `dist/` under `gato-se-hace/`. The [catalogue image](public/catalogue.webp) and [Spanish](public/social.jpg) and [English](public/social-en.jpg) social images are rendered from the actual atlas. The social images are 1200×630 JPEGs (quality 88, no chroma subsampling) kept under 300 KB, because WhatsApp drops link-preview images that are too large.
