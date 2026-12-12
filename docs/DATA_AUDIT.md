# Gato se hace data audit

Source snapshot checked on 8 December 2026. All counts refer to 1 January. Madrid refers to municipality 28079.

## What the sources support

| Source | Coverage verified in the download | Use in the project |
|---|---|---|
| INE Annual Census | 2021–2026. Each year has an exact municipal total, binary birthplace and nationality, 14 individually named foreign countries in both classifications, other countries grouped by continent, and a domestic birthplace breakdown relative to the place of residence. | Main modern series. INE labels the 2026 section results provisional, with the definitive release expected in May 2027. |
| INE Estadística del Padrón Continuo | Nationality by section in 2004–2022, binary and relative birthplace in 2005–2022, and 28 individually named birth countries in 2011–2022. All 49 source tables were read. Every Madrid both-sexes section cell in these tables was numeric, with zeros explicitly published. | History before the Annual Census. Keep the 2021 and 2022 overlap available to show the size of the source change. |
| Ayuntamiento de Madrid Padrón Municipal | Verified 2008 tables and 2025–2026 workbooks. Binary birthplace and selected nationalities at section level, autonomous community of birth by barrio, and province and detailed foreign country of birth by district. Findings from the 2026 workbooks also reconcile against the dated municipal polygons. | Named domestic places of birth and district or municipal context. Use the municipal denominator throughout any comparison based on these workbooks. |
| INE census-section cartography | Annual 1 January archives from 2007 onward. The 2001 and 2011 census-specific collections are separate November snapshots. | Match counts to polygons by section code and reference date. |
| Municipal boundaries and street directory | Dated 2020–2026 section, barrio and distrito layers with demographic indicators, current administrative layers, an official section history covering 1988–2024 and 215,723 geocoded active address records. | Date-matched parent areas, evidence of splits and mergers, and a local address index. |

[INE Annual Census Madrid tables](https://www.ine.es/dynt3/inebase/es/index.htm?padre=11555&capsel=11131) · [INE Padrón archive](https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736177012&idp=1254734710990&menu=resultados) · [Municipal Padrón](https://www.madrid.es/portales/munimadrid/es/Inicio/El-Ayuntamiento/Publicaciones/Listado-de-Publicaciones/Padron-Municipal-de-Habitantes-explotacion-estadistica-/?vgnextchannel=f1aebadb6b997010VgnVCM100000dc0ca8c0RCRD&vgnextfmt=default&vgnextoid=e5613f8b73639210VgnVCM1000000b205a0aRCRD) · [INE cartography](https://www.ine.es/dyngs/DAB/index.htm?cid=1389) · [Dated municipal layers](https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=14a90c28-23f3-11eb-b20f-98e7f4edb47e) · [Municipal section history](https://datos.madrid.es/dataset/300724-0-seccionado-censal-mapas/downloads) · [Municipal street directory](https://datos.madrid.es/dataset/213605-0-callejero-oficial-madrid/downloads)

## Census and Padrón

The Annual Census measures usual residence using the Padrón and other administrative sources. INE's former Padrón statistics and the municipal statistical publication count registrations under their respective procedures. The overlap shows a measurable break even when the map uses the same section identifiers.

| Year and source | Residents | Born abroad | % born abroad | Foreign nationality | % foreign nationality |
|---|---:|---:|---:|---:|---:|
| 2007 · INE Padrón | 3,132,463 | 551,325 | 17.60% | 469,352 | 14.98% |
| 2021 · INE Padrón | 3,305,408 | 799,570 | 24.19% | 518,043 | 15.67% |
| 2021 · INE Census | 3,277,451 | 768,149 | 23.44% | 485,168 | 14.80% |
| 2022 · INE Padrón | 3,280,782 | 803,980 | 24.51% | 512,218 | 15.61% |
| 2022 · INE Census | 3,267,027 | 788,065 | 24.12% | 495,786 | 15.18% |
| 2026 · INE Census | 3,472,900 | 1,039,680 | 29.94% | 652,266 | 18.78% |
| 2026 · Municipal Padrón | 3,497,277 | 1,065,198 | 30.46% | 676,779 | 19.35% |

Section sums in the five modern INE tables reconcile to the published Madrid municipality count for every category and year. The modern CSVs carry a union of 2,496 section codes over six years. In each year, 34–53 codes have all fields blank. All cells in each populated Madrid record are numeric, including actual zeroes. A blank establishes publication status only. The audit found no basis for attributing those blank rows to a specific disclosure threshold. Detailed tables aggregated under a general residual heading preserve what the source releases at that level.

[INE Annual Census methodology](https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736176992&idp=1254735572981&menu=metodologia) · [Census birthplace totals](https://www.ine.es/jaxiT3/Tabla.htm?t=69211) · [Census nationality totals](https://www.ine.es/jaxiT3/Tabla.htm?t=69210) · [2022 Padrón birthplace](https://www.ine.es/jaxi/Tabla.htm?path=/t20/e245/p07/a2022/l0/&file=2806.px&L=0) · [Municipal methodology](https://www.madrid.es/UnidadesDescentralizadas/UDCEstadistica/Nuevaweb/Demograf%C3%ADa%20y%20poblaci%C3%B3n/Cifras%20de%20poblaci%C3%B3n/PMH/NOTAS%20METODOL%C3%93GICAS%20PMH%20AYUNTAMIENTO%20DE%20MADRID.pdf)

## What a country map can say

The 14 named countries account for 717,028 of Madrid's 1,039,680 foreign-born residents in the 2026 Census, or 69.0%. The same countries appear individually in every modern Census year and in the historical 28-country birthplace tables. The full named roster can be shown for a given year. Trend comparisons across sources need a common selection of categories. For example, Italy was named in the older series and rolls into other European countries in the modern section table.

In 2026 there were 94 sections with a tie for first among named countries. In 1,365 of 2,462 sections, a pooled group was at least as large as the leading named country. A pooled group's total provides only an upper bound on the count for a country inside that group. The city-level 2026 source has a much broader country list by district in the municipal Padrón, but its coverage and denominator differ from the INE series.

For distribution maps, a country count and its share of local residents answer different questions. A relative concentration of 2× would mean the local share is twice that country's share citywide in the same year and source. Citywide share must use all residents as the denominator, matching the local measure. The leading-country map uses the lightest shade of a deterministic country colour when the two leading counts match. A section appears grey when any one published group has at least 1.5 times the largest individually published country’s count. Unavailable values retain their own treatment.

Origin concentration divides the largest count among the 14 comparable named countries by all foreign-born residents, or by all foreign nationals in nationality mode. The measure can understate concentration when a locally important country is unpublished. The data build retains the earlier diversity index in the historical pack.

[INE Annual Census detailed birthplace](https://www.ine.es/jaxiT3/Tabla.htm?t=66428) · [INE Annual Census detailed nationality](https://www.ine.es/jaxiT3/Tabla.htm?t=66429)

## Boundaries and domestic birthplace

The INE January shapefiles match every populated Madrid section ID in the Padrón tables for 2007–2022 and the Annual Census for 2021–2026. The older tables can extend historical charts before 2007. A matching 1 January section layer for 2004–2006 remains unverified. The boundary audit records exact polygon equality and changed codes for each pair of years. Exact equality is sensitive to digitization and coordinate precision, particularly where the original CRS changes, so use date-specific comparisons in a common projected CRS to assess the magnitude of change.

Using full INE polygons in ETRS89 / UTM zone 30N, the selected 90% shared-area threshold finds 298 breaks where the section code persists across adjacent years. Comparing each year with the beginning of its current segment catches two further breaks from cumulative drift. Two same-code pairs in 2013–2014 have no geographic overlap at all. The rule uses area to decide where a trend can continue, without reallocating counts. [Sensitivity by year](../data/audit/boundaries/continuity-sensitivity.csv) · [90% build audit](../data/audit/boundaries/continuity-90.json)

Between the 2022 and 2023 dated municipal maps, 34 section codes were added, 27 retired, and 55 common codes had more than 5% of the combined polygon area outside their overlap. Section 08139 retained its code with 97.9% of the combined area outside the overlap. In 2021–2022 the section codes all persisted, but six sections exceeded the same 5% difference. The municipal section-history workbook documents renumberings, predecessor codes and boundary changes, with some modifications expressed in numbers of electors. It does not provide resident counts by transfer polygon.

The municipal section history provides one active barrio assignment for every observed INE section in January 2007–2026. Independent Padrón samples from 2014, 2015, 2017 and 2018 agree on the parent of every corresponding INE ID. Dated municipal indicator layers provide a second check from 2020 onward. Some municipal files carry extra section codes, so the parent lookup must use the INE roster for the same January. The annual INE archives also encode all 21 districts. The 1 January 2018 data reflect the new barrios in Vicálvaro and Villa de Vallecas. The district boundary between Hortaleza and Barajas was amended during 2021. These administrative changes distinguish the footprint of a parent area from its name or code. [Municipal January Padrón files](https://datos.madrid.es/dataset/209163-0-padron-municipal-historico/downloads) · [District boundary amendment](https://www.bocm.es/boletin/CM_Orden_BOCM/2021/07/12/BOCM-20210712-41.PDF)

The INE residence/birthplace table distinguishes people born in Madrid municipality, elsewhere in the Madrid region, in another autonomous community and abroad. The modern foreign category in this table also includes former Spanish territories. In 2026 it is 75 people higher than the binary foreign-born series for Madrid. Use the binary table for the exact foreign-born headline. The municipal workbooks give the actual autonomous community at barrio level and actual province at district level. Comparisons before recent municipal boundaries need a dated parent relationship or a clear gap.

The 2025 and 2026 municipal birthplace workbooks labelled their foreign-national tabs with the birthplace columns swapped. The total and Spanish-national tabs are consistent, and the detailed district workbook confirms the reversal. For both dates the municipal demographic section shapefile also assigns code 17099 to two polygons and omits 17020. The independent current municipal layer identifies both polygons correctly and matches their geometry. The official 2026 workbook share for 17020 is 291 out of 971 (29.97%). The duplicate row carries 17099's share of 11.53%. The workbook provides the count and share for each of the 2,462 unique codes.

The dated municipal indicators supply published proportions. Deriving populations from map area and density fails to reproduce some official totals, so those ratios need accompanying workbook counts to support new aggregation. The active-address registry can resolve a present-day address to the polygon in each selected boundary vintage. Among 215,723 points tested against the repaired current municipal TopoJSON layer, 215,708 resolved uniquely, 13 fell outside a polygon and 2 intersected multiple polygons. Some street and number combinations have distinct address records.

[INE relative birthplace table](https://www.ine.es/jaxiT3/Tabla.htm?t=69212) · [Madrid dated demographic layers](https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=14a90c28-23f3-11eb-b20f-98e7f4edb47e)

## Editorial possibilities

- **A city that changed twice.** Foreign-born share was 17.60% in 2007, 21.15% in 2011 and 19.34% in 2015 in the INE Padrón series, then rose. Mark the switch to Census figures before showing the latest share.
- **Birthplace and citizenship side by side.** In the 2026 municipal Padrón, 39.9% of foreign-born registrants had Spanish nationality. The cross-tabulation shows recorded nationality on 1 January. It contains no acquisition histories.
- **Two ways of seeing Madrid.** A country can have many residents in a district and its greatest concentration relative to Madrid in a smaller section elsewhere. The same panel can show count, share and city relative concentration on one scale.
- **Born elsewhere in Spain.** Among Madrid's municipal registrants, those born in Castilla y León numbered 257,740 in 2008 and 190,692 in 2026. The equivalent figures for Castilla-La Mancha were 211,161 and 145,986. The data support a city comparison and a current district profile. The historical barrio geography changed from 128 to 131 barrios.

## Site integration

The workspace began with the site's [bilingual design guidelines](SITE_DESIGN_GUIDELINES.md). Nearby projects use Vite, separate Spanish and English HTML entries on a project path, local data assets and GitHub Pages builds. Kilómetro Cero provides a reference for a React and MapLibre project with data built separately. Madrid, urna a urna provides a reference for the slim sticky site header, localized sharing metadata and catalogue asset packaging.

The atlas follows that architecture with separate ES and EN entry URLs, shareable selections and static assets loaded by year. The Canvas map uses a simplified display layer. The data build resolves addresses and measures continuity against the full annual geometry. The compact street index and street-number files let readers search without a live geocoder. The persistent panel sits beside the map on desktop and directly below it on mobile.

## Retained files

- `data/audit/annual-census/` contains a Madrid-only extract of the five Census CSVs for both sexes combined, including municipality and section rows. The empty key is the municipality. A JSON null preserves a blank in the source.
- `data/audit/padron-continuo/` contains the Madrid-only section counts from the 49 original INE PX files with the original category names. Both statistical directories include audit results and source URLs and SHA-256 hashes for reproducible retrieval.
- `data/audit/boundaries/` holds annual Madrid section polygons extracted from the national shapefiles, the table of IDs matched to population data, and 48,528 dated section-to-barrio and distrito assignments from the municipal section history.
- `data/audit/municipal/` holds the verified source workbooks, address and boundary archives, and a source manifest.

These are working data files. The eventual GitHub Pages build can publish only the compact assets the interface uses.
