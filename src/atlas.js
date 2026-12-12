const promises = new Map();
export const MAP_YEARS = Array.from({ length: 20 }, (_, i) => 2007 + i);
export const DEFAULT_YEAR = 2026;
export const BASE = import.meta.env.BASE_URL;
export const DIVERGING = ['#574475', '#80669b', '#a990bb', '#dbcfda', '#f0e9d8', '#95bdad', '#519783', '#176754'];
export const COLORS = ['#ece8d1', '#bfd8bb', '#8dc5a5', '#55aa8f', '#227f6b', '#116356', '#0a463d'];
export const MISSING = '#e5e0d0';
const COUNTRY_COLORS = {
  ES: '#b67625', VE: '#e38a4b', CO: '#bf5346', PE: '#237f72', EC: '#5696ad', DO: '#a96283', AR: '#655b9d',
  MA: '#cda749', CN: '#45678f', RO: '#608c48', UA: '#8b762d', FR: '#3e6376', GB: '#865b45',
  CU: '#c081a5', BO: '#659f87', DE: '#a49162', IT: '#c66178', BG: '#5e6881', PL: '#733f58',
  PT: '#53847a', RU: '#926454', DZ: '#8a8c38', NG: '#70496f', SN: '#bd8d25', PK: '#657141',
  BR: '#2c6175', CL: '#bc6e3f', PY: '#7671a8', UY: '#bf91a7',
};

export function data(url) {
  if (!promises.has(url)) {
    const fetcher = fetch(BASE + 'data/' + url).then(response => {
      if (!response.ok) throw new Error(url + ': ' + response.status);
      return response.json();
    }).catch(error => {
      promises.delete(url);
      throw error;
    });
    promises.set(url, fetcher);
  }
  return promises.get(url);
}

export const ordinal = (area) => area === 'm' ? 'city' : area?.startsWith('d') ? 'district' :
  area?.startsWith('b') ? 'barrio' : 'section';

export function areaName(meta, year, key, copy) {
  if (!key || key === 'm') return copy.cityLabel;
  return meta.nameOverrides[year]?.[key] ?? meta.names[key] ?? copy.section + ' ' + key.slice(5);
}

export function countryName(meta, copy, lang, code) {
  if (code === 'ES') return lang === 'es' ? 'España' : 'Spain';
  if (code.startsWith('@')) return copy.group[code] ?? copy.other;
  return lang === 'es' ? meta.countries[code] ?? code : englishRegions.of(code) ?? code;
}

const englishRegions = new Intl.DisplayNames(['en'], { type: 'region' });
export function percent(n, lang, precision = 1) {
  return n === null || n === undefined || !Number.isFinite(n) ? '–' :
    n.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', { style: 'percent', maximumFractionDigits: precision,
      minimumFractionDigits: precision });
}

export function number(n, lang) {
  return n === null || n === undefined || !Number.isFinite(n) ? '–' :
    n.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', { useGrouping: 'always' });
}

export function fraction(n, d) {
  return n === null || n === undefined || !d ? null : n / d;
}

export function categories(meta, year, basis, row) {
  const idx = basis === 'birth' ? 0 : 1;
  return Object.fromEntries((meta.years[year]?.codes[idx] ?? []).map((code, i) => [code, row?.[6 + idx]?.[i] ?? null]));
}

export function leader(values, meta, commonOnly) {
  const items = Object.entries(values);
  if (commonOnly && !meta.common.every(code => Number.isFinite(values[code]))) return null;
  const named = items.filter(([key, n]) => !key.startsWith('@') && n > 0 && (!commonOnly || meta.common.includes(key)));
  if (!named.length) return null;
  named.sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'en'));
  const [code, count] = named[0];
  const pooled = Math.max(0, ...items.filter(([key]) => key.startsWith('@') && key !== '@stat').map(([, n]) => n ?? 0));
  const largestNamed = Math.max(...items.filter(([key]) => !key.startsWith('@')).map(([, n]) => n ?? 0));
  return { code, count, pooledDominates: pooled * 2 >= largestNamed * 3,
    margin: (count - (named[1]?.[1] ?? 0)) / count };
}

export function getMetric(meta, year, row, options) {
  if (!row) return { count: null, value: null };
  const { mode, basis, measure, country, domestic, commonOnly } = options;
  const isBirth = basis === 'birth';
  const baseCount = row[isBirth ? 1 : 2];
  const baseShare = fraction(baseCount, row[0]);
  if (mode === 'diversity') {
    const values = categories(meta, year, basis, row);
    if (!meta.common.every(code => Number.isFinite(values[code]))) return { count: null, value: null };
    const count = Math.max(...meta.common.map(code => values[code]));
    return { count, value: fraction(count, baseCount) };
  }
  if (mode === 'spain') return { count: row[domestic], value: fraction(row[domestic], row[0]) };
  if (mode === 'leader') {
    const result = leader(categories(meta, year, basis, row), meta, commonOnly);
    return { count: result?.count ?? null, value: baseShare, result };
  }
  if (mode !== 'country') return { count: baseCount, value: baseShare };
  const column = isBirth ? 0 : 1;
  const index = meta.years[year]?.codes[column].indexOf(country) ?? -1;
  const countFor = item => country === 'ES' && item[0] != null && item[1 + column] != null
    ? item[0] - item[1 + column] : index < 0 ? null : item[6 + column]?.[index] ?? null;
  const count = countFor(row);
  if (measure === 'count') return { count, value: count };
  const share = fraction(count, row[0]);
  if (measure === 'share') return { count, value: share };
  const city = meta.years[year].city;
  return { count, value: fraction(share, fraction(countFor(city), city[0])) };
}

export const DOMESTIC_COLORS = ['#245baa', '#b52f45', '#7853a4'];
const UNIT_INTERVAL = { limits: [.15, .30, .45, .60, .75, .90], endpoints: [0, 1] };

function ramp(color, steps = 7) {
  return Array.from({ length: steps }, (_, index) => tint(color, .12 + .88 * index / (steps - 1)));
}

export function colorScale(options) {
  if (options.mode === 'leader') return null;
  if (options.mode === 'diversity') return { limits: [.10, .125, .15, .18, .22, .30], colors: ramp('#7e455f') };
  if (options.mode === 'spain') return { ...UNIT_INTERVAL, colors: ramp(DOMESTIC_COLORS[options.domestic - 3]) };
  if (options.mode === 'country') {
    const colors = ramp(countryColor(options.country));
    if (options.measure === 'count') return {
      limits: options.country === 'ES' ? [100, 250, 500, 750, 1000, 1500] : [1, 5, 15, 30, 60, 120], colors,
    };
    if (options.measure === 'relative') return { limits: [.25, .5, .8, 1, 1.25, 2, 4],
      colors: [...DIVERGING.slice(0, 3), DIVERGING[4], ...ramp(countryColor(options.country), 4)] };
    if (options.country === 'ES') return { limits: [.50, .60, .70, .80, .90, .95], colors };
    return { limits: [.005, .01, .025, .05, .10, .20], colors };
  }
  if (options.basis === 'nationality') return { limits: [.05, .1, .15, .2, .28, .4], colors: COLORS };
  return { limits: [.10, .20, .26, .32, .40, .50], colors: COLORS };
}

export function mapPaint(metric, scale) {
  if (!scale) {
    const lead = metric.result;
    if (!lead) return MISSING;
    return lead.pooledDominates ? POOLED_COLOR : leaderShade(lead.code, lead.margin);
  }
  const { value } = metric;
  if (!Number.isFinite(value)) return MISSING;
  const bin = scale.limits.findIndex(limit => value < limit);
  return scale.colors[bin === -1 ? scale.colors.length - 1 : bin];
}

export const POOLED_COLOR = '#9b9e95';

export function leaderShade(code, margin) {
  return tint(countryColor(code), .35 + .65 * margin);
}

function tint(color, strength) {
  const shade = [1, 3, 5].map(i => Math.round(246 * (1 - strength) +
    parseInt(color.slice(i, i + 2), 16) * strength));
  return 'rgb(' + shade.join(', ') + ')';
}

export const countryColor = code => COUNTRY_COLORS[code] ?? '#5a8576';

export function metricLabel(copy, options) {
  const { mode, basis, domestic } = options;
  if (mode === 'share') return basis === 'birth' ? copy.share : copy.natShare;
  if (mode === 'spain') return [copy.domesticCity, copy.domesticRegion, copy.domesticOther][domestic - 3];
  return mode === 'leader' ? copy.leadingTitle : copy[mode];
}

export function metricFormat(value, options, lang) {
  if (!Number.isFinite(value)) return '–';
  if (options.mode === 'country' && options.measure === 'count') return number(value, lang);
  if (options.mode === 'country' && options.measure === 'relative') {
    return value.toLocaleString(lang, { maximumFractionDigits: 2 }) + '×';
  }
  return percent(value, lang);
}

export function sectionOf(selection, year) {
  if (!selection || selection.kind !== 'address') return selection?.key ?? 'm';
  let active;
  for (let i = 0; i < selection.changes.length; i += 2) {
    if (selection.changes[i] > year) break;
    active = selection.changes[i + 1];
  }
  return typeof active === 'string' ? '28079' + active : active ?? null;
}

export function regionChain(key, yearData) {
  const p = yearData?.parents[key];
  if (p) return [key, 'b' + p[0], 'd' + p[1], 'm'];
  if (key?.startsWith('b')) return [key, 'd' + key.slice(1, 3), 'm'];
  if (key?.startsWith('d')) return [key, 'm'];
  return key ? [key] : ['m'];
}
