import React, { useEffect, useMemo, useRef, useState } from 'react';
import { strings } from './i18n';
import AtlasMap from './Map';
import Panel from './Panel';
import Search, { resolveSelection } from './Search';
import { areaName, BASE, colorScale, leaderShade, POOLED_COLOR, countryName, data, getMetric, DEFAULT_YEAR, MAP_YEARS,
  metricFormat, metricLabel, number, sectionOf } from './atlas';

const BOOT_MODES = ['share','leader','country','diversity','spain'];
const BOOT_TABS = ['profile','history','domestic'];

function readState() {
  const params = new URLSearchParams(location.search);
  const numberYear = Number(params.get('y'));
  const year = MAP_YEARS.includes(numberYear) ? numberYear : DEFAULT_YEAR;
  const basis = params.get('basis') === 'nationality' ? 'nationality' : 'birth';
  const proposed = params.get('map');
  const mode = BOOT_MODES.includes(proposed) && (proposed !== 'spain' || basis === 'birth') ? proposed : 'share';
  const metric = params.get('measure');
  const measure = ['count','share','relative'].includes(metric) ? metric : 'share';
  const country = /^[A-Z]{2}$/.test(params.get('country') ?? '') ? params.get('country') : 'VE';
  const domestic = [3,4,5].includes(Number(params.get('born'))) ? Number(params.get('born')) : 3;
  const view = params.get('view')?.split(',').map(Number);
  const camera = view?.length === 3 && view.every(Number.isFinite) && view[0] > -10000 && view[0] < 48000 &&
    view[1] > -10000 && view[1] < 55000 && view[2] >= .74 && view[2] <= 160 ? { x: view[0], y: view[1], z: view[2] } : null;
  const tab = BOOT_TABS.includes(params.get('tab')) ? params.get('tab') : 'profile';
  return { year, basis, mode, measure, country, domestic, camera, tab, area: params.get('area'),
    compare: params.get('compare'), common: params.get('common') === '1' };
}

function encodeArea(selection) {
  if (!selection) return '';
  if (selection.kind === 'address') return selection.street + ':' + selection.id + ':' + selection.reference;
  return selection.key + ':y' + selection.reference;
}

function viewUrl(lang, opts, selected, pinned, camera, year, tab, defaults) {
  const url = new URL(BASE + (lang === 'en' ? 'en/' : ''), window.location.origin);
  const query = url.searchParams;
  const previewTheme = document.documentElement.dataset.previewTheme;
  if (previewTheme) query.set('theme', previewTheme);
  if (year !== DEFAULT_YEAR) query.set('y', year);
  if (opts.basis !== 'birth') query.set('basis', opts.basis);
  if (opts.mode !== 'share') query.set('map', opts.mode);
  if (opts.measure !== 'share') query.set('measure', opts.measure);
  if (opts.country !== 'VE') query.set('country', opts.country);
  if (opts.domestic !== 3) query.set('born', opts.domestic);
  if (opts.commonOnly) query.set('common', '1');
  if (selected) query.set('area', encodeArea(selected));
  else if (defaults.area) query.set('area', defaults.area);
  if (pinned) query.set('compare', encodeArea(pinned));
  else if (defaults.compare) query.set('compare', defaults.compare);
  if (tab !== 'profile') query.set('tab', tab);
  if (camera) query.set('view', [Math.round(camera.x), Math.round(camera.y), camera.z.toFixed(2)].join(','));
  return url;
}

function isAvailable(meta, year, options) {
  const slot = meta.years[year];
  const kind = options.basis === 'birth' ? 0 : 1;
  if (options.mode === 'leader') {
    return options.commonOnly ? meta.common.every(code => slot.codes[kind].includes(code)) :
      slot.codes[kind].some(code => !code.startsWith('@'));
  }
  if (options.mode === 'country') return options.country === 'ES' ? Number.isFinite(slot.city[1 + kind]) : slot.codes[kind].includes(options.country);
  if (options.mode === 'diversity') return Number.isFinite(getMetric(meta, year, slot.city, options).value);
  if (options.mode === 'spain') return Number.isFinite(slot.city[3]);
  return Number.isFinite(slot.city[1 + kind]);
}

function Legend({ meta, copy, lang, options, year, available }) {
  const scale = colorScale(options);
  if (!available) return <div className="legend" aria-label={copy.mapLegend}><span className="legend-empty"><i></i>
    {options.mode === 'country' ? copy.noOrigin : copy.emptyMap}</span></div>;
  if (!scale) {
    const index = options.basis === 'birth' ? 0 : 1;
    const slot = meta.years[year];
    const raw = slot.city[6 + index];
    const keys = slot.codes[index].map((code, i) => [code, raw[i]])
      .filter(([code]) => !code.startsWith('@') && (!options.commonOnly || meta.common.includes(code)))
      .sort((a, b) => b[1] - a[1]);
    return <div className="legend category-legend" aria-label={copy.mapLegend}>
      <div className="c-key">
        {keys.map(([code]) => <span key={code}><i style={{ background: 'linear-gradient(90deg, ' + leaderShade(code, 0) + ', ' + leaderShade(code, 1) + ')' }}></i>
          {countryName(meta, copy, lang, code)}</span>)}
      </div>
      <span className="pooled-key"><i style={{ background: POOLED_COLOR }}></i>{copy.pooledLabel}</span>
      <span className="legend-detail">{copy.marginHint}</span>
      <span className="legend-detail">{copy.leaderNote}</span>
    </div>;
  }
  const title = options.mode === 'country' ? countryName(meta, copy, lang, options.country) : metricLabel(copy, options);
  return <div className="legend scale-legend" aria-label={copy.mapLegend}>
    <strong>{title}</strong>
    <div className="gradient-legend">
      <div className="legend-colors">{scale.colors.map(color => <span key={color} style={{ background: color }}></span>)}</div>
      <div className={'legend-labels' + (scale.endpoints ? ' full-range' : '')}>{(scale.endpoints ? [scale.endpoints[0], ...scale.limits, scale.endpoints[1]] : scale.limits).map(value =>
        <span key={value} className={value === 1 && options.mode === 'country' && options.measure === 'relative' ? 'legend-mid' : ''}>
          {metricFormat(value, options, lang).replace(/([.,])0(?=\s?%)/, '')}</span>)}</div>
    </div>
    {options.mode === 'country' && options.measure === 'relative' && <span className="legend-detail">{copy.relativeHint}</span>}
    {options.mode === 'diversity' && <span className="legend-detail">{options.basis === 'birth' ? copy.diversityHint : copy.diversityNatHint}</span>}
  </div>;
}

function Timeline({ year, min, max, copy, playing, toggle, setYear, status, next, previous }) {
  return <div className="timeline">
    <button className="play-button" type="button" onClick={toggle} aria-label={playing ? copy.pause : copy.play}
      title={playing ? copy.pause : copy.play}><span>{playing ? 'Ⅱ' : '▶'}</span></button>
    <div className="timeline-wrap">
      <div className="timeline-current">
        <label htmlFor="year-range">{copy.year} <output htmlFor="year-range">{year}</output></label>
        <span title={year < 2021 ? copy.register : copy.census}>{year < 2021 ? copy.shortRegister : copy.shortCensus} · {copy.jan}{year === 2026 ? ' · ' + copy.provisional : ''}</span>
      </div>
      <div className="timeline-input">
        <input id="year-range" type="range" min={min} max={max} value={Math.min(max, Math.max(min, year))}
          onChange={event => setYear(Number(event.target.value))} aria-valuetext={year + ' · ' + (year < 2021 ? copy.register : copy.census)} />
        <div className="year-endpoints"><span>{min}</span><span>{max}</span></div>
        {min < 2021 && max >= 2021 && <div className="transition-label"
          style={{ left: (2021 - min) / (max - min) * 100 + '%' }}>2021 <span>· {copy.sourceBreak}</span></div>}
      </div>
    </div>
    <div className="step-buttons">
      <button type="button" aria-label={copy.previous} title={copy.previous} onClick={previous}>‹</button>
      <button type="button" aria-label={copy.next} title={copy.next} onClick={next}>›</button>
    </div>
    {status && <div className="timeline-status" role="status">{status}</div>}
  </div>;
}

function Methodology({ copy, lang, dialogRef }) {
  const es = lang === 'es';
  return <dialog className="method-dialog" ref={dialogRef} aria-labelledby="method-title"
    onClick={event => { if (event.target === event.currentTarget) dialogRef.current.close(); }}>
    <div className="method-details">
      <header><h2 id="method-title">{copy.methodology}</h2>
        <button type="button" aria-label={copy.close} autoFocus onClick={() => dialogRef.current.close()}>×</button></header>
      <dl>
        <dt>{es ? "Lugar de nacimiento y nacionalidad" : "Place of birth and nationality"}</dt>
      <dd>{es ? 'En el Censo de 2026, el 29,9 % de Madrid había nacido fuera de España y el 18,8 % tenía nacionalidad extranjera. Las dos cifras describen características distintas de los residentes.' :
        'In the 2026 Census, 29.9% of Madrid’s residents were born outside Spain and 18.8% had foreign nationality. The figures describe different characteristics of the people who live in the city.'}</dd>
      <dd>{es ? 'El Padrón municipal de 2026 registra 1.065.198 personas nacidas fuera de España. El 39,9 % constaba con nacionalidad española en la fecha de referencia.' :
        'The 2026 Municipal Register records 1,065,198 people born outside Spain. Of those, 39.9% were recorded as Spanish nationals on the reference date.'}</dd>

        <dt>{es ? 'Población y fechas' : 'Population and dates'}</dt>
        <dd>{es ? 'Las observaciones corresponden al 1 de enero. El mapa usa la Estadística del Padrón Continuo del INE hasta 2020 y el Censo Anual de Población desde 2021. El Padrón cuenta inscripciones. El Censo estima residencia habitual con registros administrativos. Los datos por sección de 2026 son provisionales.' :
          'Observations refer to 1 January. The map uses INE’s Continuous Register Statistics through 2020 and the Annual Population Census from 2021. The register counts registrations. The Census uses administrative records to estimate usual residence. Section-level results for 2026 are provisional.'}</dd>
        <dd><table className="source-table"><caption>{es ? 'Nacidos fuera de España en los años de solapamiento' : 'Residents born abroad in the overlap years'}</caption>
          <thead><tr><th>{copy.year}</th><th>{copy.register}</th><th>{copy.census}</th></tr></thead>
          <tbody><tr><th scope="row">2021</th><td>{number(799570,lang)}</td><td>{number(768149,lang)}</td></tr>
          <tr><th scope="row">2022</th><td>{number(803980,lang)}</td><td>{number(788065,lang)}</td></tr></tbody></table></dd>
        <dt>{es ? 'Callejero de referencia' : 'Street map'}</dt>
        <dd>{es ? 'Las calles, los edificios, los parques y los cursos de agua proceden de OpenStreetMap (10 de diciembre de 2026). El callejero se mantiene fijo al cambiar de año. Las secciones censales sí corresponden al año seleccionado.' :
          'Streets, buildings, parks and waterways come from OpenStreetMap on 10 December 2026. The street map stays fixed across years. Census sections follow the selected year.'}</dd>
        <dt>{es ? 'Secciones y cambios de límites' : 'Sections and boundary changes'}</dt>
        <dd>{es ? 'Cada mapa usa el seccionado de su año y la adscripción municipal de cada sección. Para unir la serie de una sección o un barrio, el área común debe cubrir al menos el 90 % de ambas zonas, respecto al año anterior y al inicio del tramo. En los distritos se aplica el 99 % para detectar cesiones territoriales pequeñas. El punto de una dirección actual puede quedar en secciones distintas en años anteriores.' :
          'Each map uses the sections and the municipal area assignments for that year. A section or neighbourhood trend continues when the common area covers at least 90% of both footprints, compared with the preceding year and the start of the segment. Districts use 99% to catch smaller territorial transfers. A present-day address may fall into different sections in earlier years.'}</dd>
        <dt>{es ? 'Países publicados y concentración' : 'Published countries and concentration'}</dt>
        <dd>{es ? 'La cartografía por país de nacimiento comienza en 2011. El Padrón histórico identifica 28 países y el Censo de sección identifica 14. El color se oscurece cuanto mayor es la ventaja sobre el segundo país, en proporción al primero. Si dos países tienen la misma cifra, se usa el primero por código ISO en el tono más claro. El gris indica que al menos un grupo publicado contiene un 50 % más de personas que el país con mayor cifra. La lista se publica para todas las secciones y puede omitir países destacados localmente. Las celdas vacías y los ceros publicados se muestran de forma distinta.' :
          'Country-of-birth maps begin in 2011. The historical register identifies 28 named countries and the section Census identifies 14. Colours darken as the lead over the second country grows relative to the leading count. Equal counts use the first ISO country code at the palest shade. Grey means at least one published group has 50% more people than the largest individually published country. The same list applies to all sections and may omit locally prominent countries. Unpublished values and published zeros are treated separately.'}</dd>
        <dd>{es ? 'La concentración de origen es el peso del país más numeroso entre los 14 que se publican de forma comparable, sobre todas las personas nacidas fuera de España. En nacionalidad, el denominador es toda la población con nacionalidad extranjera. La medida puede quedarse corta si el país más numeroso no se publica por separado.' :
          'Origin concentration is the share of all foreign-born residents from the largest of 14 consistently published countries. The nationality view uses all foreign nationals as the denominator. The measure can understate concentration when the largest country is not reported separately.'}</dd>
        <dt>{es ? 'Comparación con Madrid' : 'Comparing with Madrid'}</dt>
        <dd>{es ? 'La proporción de cada país se calcula sobre todos los residentes de la zona. La concentración relativa la divide por la proporción para Madrid en el mismo año. El detalle del Padrón municipal sobre nacimientos en España usa el recuento de su propia fuente.' :
          'The share for each country uses all residents of the area. Relative concentration divides that share by Madrid’s share in the same year. Municipal Register profiles of births in Spain use the register’s own population counts.'}</dd>
      </dl>
      <ul className="source-links">
        <li><a href="https://www.ine.es/dynt3/inebase/es/index.htm?padre=11555&capsel=11131">{copy.census} · INE</a></li>
        <li><a href="https://www.ine.es/dyngs/INEbase/es/operacion.htm?cid=1254736177012&menu=resultados">{copy.register} · INE</a></li>
        <li><a href="https://www.ine.es/dyngs/DAB/index.htm?cid=1389">{es ? 'Cartografía de secciones censales' : 'Census-section cartography'} · INE</a></li>
        <li><a href="https://datos.madrid.es/dataset/300724-0-seccionado-censal-mapas/downloads">{es ? 'Seccionado censal histórico' : 'Historical census sections'} · Madrid</a></li>
        <li><a href="https://datos.madrid.es/dataset/213605-0-callejero-oficial-madrid/downloads">{es ? 'Callejero oficial' : 'Official street directory'} · Madrid</a></li>
        <li><a href="https://www.madrid.es/portales/munimadrid/es/Inicio/El-Ayuntamiento/Publicaciones/Listado-de-Publicaciones/Padron-Municipal-de-Habitantes-explotacion-estadistica-/?vgnextoid=e5613f8b73639210VgnVCM1000000b205a0aRCRD">{copy.domesticMunicipal}</a></li>
      </ul>
    </div>
  </dialog>;
}

export default function App({ lang }) {
  const copy = strings[lang];
  const [initial, setInitial] = useState(readState);
  const [meta, setMeta] = useState(null);
  const [bootstrapError, setBootstrapError] = useState(false);
  const [year, setYear] = useState(initial.year);
  const [annual, setAnnual] = useState(null);
  const [fetchError, setFetchError] = useState(false);
  const [basis, setBasis] = useState(initial.basis);
  const [mode, setMode] = useState(initial.mode);
  const [measure, setMeasure] = useState(initial.measure);
  const [country, setCountry] = useState(initial.country);
  const [domestic, setDomestic] = useState(initial.domestic);
  const [tab, setTab] = useState(initial.tab);
  const [selected, setSelected] = useState(null);
  const [pinned, setPinned] = useState(null);
  const [pinMode, setPinMode] = useState(false);
  const [camera, setCamera] = useState(initial.camera);
  const [playing, setPlaying] = useState(false);
  const [commonOnly, setCommonOnly] = useState(initial.common);
  const [status, setStatus] = useState('');
  const [shareFallback, setShareFallback] = useState('');
  const [retry, setRetry] = useState(0);
  const firstPlay = useRef(!(new URLSearchParams(location.search)).has('y'));
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  const filterRef = useRef(null);
  const filterButton = useRef(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(!!initial.area || !!initial.compare);
  useEffect(() => {
    if (!filtersOpen) return;
    const dismiss = event => {
      if (!filterRef.current?.contains(event.target)) setFiltersOpen(false);
    };
    const escape = event => {
      if (event.key === 'Escape') { setFiltersOpen(false); filterButton.current?.focus(); }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [filtersOpen]);

  useEffect(() => {
    let cancelled = false;
    data('atlas.json').then(value => { if (!cancelled) setMeta(value); })
      .catch(() => { if (!cancelled) setBootstrapError(true); });
    return () => { cancelled = true; };
  }, [retry]);
  useEffect(() => {
    let cancelled = false;
    setFetchError(false);
    Promise.all([data('map/' + year + '.json'), data('year/' + year + '.json')]).then(([map, dataset]) => {
      if (!cancelled) setAnnual({ year, map, dataset });
    }).catch(() => { if (!cancelled) { setFetchError(true); setPlaying(false); } });
    return () => { cancelled = true; };
  }, [year, retry]);
  useEffect(() => {
    let cancelled = false;
    Promise.all([resolveSelection(initial.area, initial.year), resolveSelection(initial.compare, initial.year)])
      .then(([area, compare]) => {
        if (cancelled) return;
        setSelected(area);
        setPinned(compare);
        setInitial(value => ({ ...value, area: null, compare: null }));
      }).catch(() => { if (!cancelled) setStatus(copy.error); });
    return () => { cancelled = true; };
  }, []);

  const options = useMemo(() => ({ mode, basis, measure, country, domestic, commonOnly }), [mode, basis, measure, country, domestic, commonOnly]);
  const availableYears = useMemo(() => meta ? MAP_YEARS.filter(value => isAvailable(meta, value, options)) : MAP_YEARS,
    [meta, options]);
  const loading = annual?.year !== year;
  const available = !!meta && isAvailable(meta, year, options);
  const selectedKey = sectionOf(selected, year);
  const pinnedKey = pinned ? sectionOf(pinned, year) : null;

  const selectYear = (value) => {
    firstPlay.current = false;
    setPlaying(false);
    setCommonOnly(false);
    setStatus('');
    setYear(value);
  };

  function updateOptions(callback) {
    setPlaying(false);
    setCommonOnly(false);
    setStatus('');
    callback();
  }

  useEffect(() => {
    if (!playing || loading) return;
    const next = availableYears.find(value => value > year);
    if (!next) { setPlaying(false); return; }
    data('map/' + next + '.json').catch(() => {});
    data('year/' + next + '.json').catch(() => {});
    const timer = setTimeout(() => {
      setYear(next);
      if (year <= 2020 && next >= 2021) {
        setPlaying(false);
        setStatus(copy.switchSource);
      }
    }, 850);
    return () => clearTimeout(timer);
  }, [playing, loading, year, availableYears, copy]);

  function toggle() {
    if (playing) { setPlaying(false); return; }
    if (!availableYears.length) return;
    setStatus('');
    setCommonOnly(mode === 'leader');
    if (firstPlay.current || year >= availableYears.at(-1) || !availableYears.includes(year)) {
      const timelineOptions = { ...options, commonOnly: mode === 'leader' };
      const start = MAP_YEARS.find(value => isAvailable(meta, value, timelineOptions));
      if (start) setYear(start);
    }
    firstPlay.current = false;
    setPlaying(true);
  }

  function focusSelection(selection) {
    if (selection.kind === 'address') {
      setCamera({ x: selection.point[0], y: selection.point[1], z: 65 });
      return;
    }
    const key = selection.key;
    if (key === 'm') { setCamera(null); return; }
    const direct = annual?.map.sections.find(row => row[0] === key)?.[2];
    let box = direct;
    if (!box && /^[bd]/.test(key)) {
      const index = key.startsWith('b') ? 0 : 1;
      const boxes = annual?.map.sections.filter(row => annual.dataset.parents[row[0]]?.[index] === key.slice(1))
        .map(row => row[2]) ?? [];
      if (boxes.length) box = [0,1,2,3].map(i => (i < 2 ? Math.min : Math.max)(...boxes.map(row => row[i])));
    }
    if (box) {
      const [x0, y0, x1, y1] = box;
      const z = Math.max(1.35, Math.min(50, 15200 / Math.max(x1 - x0, y1 - y0, 1)));
      setCamera({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z });
    }
  }

  function choose(selection, center) {
    setPanelOpen(pinMode);
    if (pinMode) {
      setPinned(selection);
      setPinMode(false);
    } else {
      setSelected(selection.key === 'm' ? null : selection);
      if (center) focusSelection(selection);
    }
  }

  function activatePin() {
    if (pinMode) { setPinMode(false); return; }
    setPinMode(true);
    setPanelOpen(false);
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  async function share() {
    const url = viewUrl(lang, options, selected, pinned, camera, year, tab, initial).href;
    try {
      await navigator.clipboard.writeText(url);
      setShareFallback('');
    } catch { setShareFallback(url); }
  }

  const translatedUrl = viewUrl(lang === 'es' ? 'en' : 'es', options, selected, pinned, camera, year, tab, initial);
  const currentTitle = copy.title;
  const layerLabel = layer => layer === 'share' ? (basis === 'birth' ? copy.share : copy.natShare) : copy[layer];
  const countryChoices = meta ? ['ES', ...Object.keys(meta.countries)].sort((a, b) =>
    countryName(meta, copy, lang, a).localeCompare(countryName(meta, copy, lang, b), lang)) : [];
  const currentCountries = meta?.years[year].codes[basis === 'birth' ? 0 : 1] ?? [];
  const splitCountries = countryChoices.reduce((groups, code) => {
    groups[code === 'ES' || currentCountries.includes(code) ? 0 : 1].push(code);
    return groups;
  }, [[], []]);

  return <>
    <a className="skip" href="#atlas-map">{copy.skip}</a>
    <header className="site-bar">
      <div className="site-bar-inner">
        <a className="publisher" href="https://danielalmazan.com/"
          aria-label={lang === 'es' ? 'Daniel Almazán: todos los proyectos' : 'Daniel Almazán: all projects'}
          title={lang === 'es' ? 'Daniel Almazán: todos los proyectos' : 'Daniel Almazán: all projects'}>
          <svg className="publisher-mark" viewBox="0 0 32 32" width="16" height="16" aria-hidden="true">
            <path fill="currentColor" d="M6 6h9v20H6zM17 6a9 9 0 0 1 9 9h-9z" />
            <path fill="currentColor" fillOpacity=".42" d="M17 17h9a9 9 0 0 1-9 9z" />
          </svg>
          <span className="publisher-name">Daniel Almazán</span>
          <span className="brand-slash" aria-hidden="true">/</span>
        </a>
        <h1><a className="product" href="#inicio">{currentTitle}<img src={BASE + 'mark.svg'} alt="" width="32" height="32" /></a></h1>
        <p className="header-description">{copy.description}</p>
        <nav className="language" aria-label={lang === 'es' ? 'Idioma' : 'Language'}>
          <a lang="es" href={lang === 'es' ? undefined : translatedUrl.href} aria-current={lang === 'es' ? 'page' : undefined}
            aria-label="ES Español">ES</a><span></span>
          <a lang="en" href={lang === 'en' ? undefined : translatedUrl.href} aria-current={lang === 'en' ? 'page' : undefined}
            aria-label="EN English">EN</a>
        </nav>
      </div>
    </header>
    <main id="inicio">
        {!meta ? <div className="boot" role="status">{bootstrapError ? copy.error : copy.loading}
          {bootstrapError && <button type="button" onClick={() => { setBootstrapError(false); setRetry(retry + 1); }}>{copy.retry}</button>}
        </div> : <div className="workspace">
          <section className="map-region" aria-label={copy.map}>
            <div className="finder">
              <Search meta={meta} dataset={annual?.dataset} {...{ year, copy, pinMode, inputRef }} onPick={selection => choose(selection, true)}
                onCancel={() => setPinMode(false)} />
            </div>
            <div className="layer-control" ref={filterRef}>
              <button type="button" className="layer-button" ref={filterButton} aria-expanded={filtersOpen}
                aria-controls="layer-options" onClick={() => setFiltersOpen(!filtersOpen)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5" /></svg>
                <span className="layer-label">{layerLabel(mode)}</span>
                <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
              </button>
              <div id="layer-options" className="layer-options" hidden={!filtersOpen}>
              <div className="basis" aria-label={lang === 'es' ? 'Variable' : 'Variable'}>
                <button type="button" onClick={() => updateOptions(() => setBasis('birth'))} aria-pressed={basis === 'birth'}>{copy.birth}</button>
                <button type="button" onClick={() => updateOptions(() => { setBasis('nationality'); if (mode === 'spain') setMode('share'); })}
                  aria-pressed={basis === 'nationality'}>{copy.nationality}</button>
              </div>
            <nav className="map-modes" aria-label={lang === 'es' ? 'Vistas del mapa' : 'Map views'}>
              {BOOT_MODES.filter(key => key !== 'spain' || basis === 'birth').map(key => (
                <button key={key} type="button" onClick={() => updateOptions(() => setMode(key))} aria-pressed={mode === key}>
                  {layerLabel(key)}
                </button>))}
            </nav>
            {(mode === 'country' || mode === 'spain' || mode === 'leader' && commonOnly) &&
              <div className="metric-options">
                {mode === 'country' && <>
                  <label>{copy.chooseCountry}
                    <select aria-label={copy.chooseCountry} value={country} onChange={event => updateOptions(() => setCountry(event.target.value))}>
                      {!countryChoices.includes(country) && <option value={country}>{country}</option>}
                      {splitCountries.map((codes, i) => codes.length > 0 &&
                        <optgroup key={i} label={i ? copy.otherYears : copy.currentCountries}>
                          {codes.map(code => <option value={code} key={code}>{countryName(meta, copy, lang, code)}</option>)}
                        </optgroup>)}
                    </select>
                  </label>
                  <label>{copy.metric}
                    <select aria-label={copy.metric} value={measure} onChange={event => updateOptions(() => setMeasure(event.target.value))}>
                      <option value="share">{copy.countryShare}</option><option value="relative">{copy.concentration}</option>
                      <option value="count">{copy.absolute}</option>
                    </select>
                  </label></>}
                {mode === 'spain' && <label>{copy.spain}<select aria-label={copy.spain} value={domestic}
                  onChange={event => updateOptions(() => setDomestic(Number(event.target.value)))}>
                  <option value={3}>{copy.domesticCity}</option><option value={4}>{copy.domesticRegion}</option>
                  <option value={5}>{copy.domesticOther}</option>
                </select></label>}
                {mode === 'leader' && <span>{copy.commonSet}</span>}
              </div>}
              </div>
            </div>
            <AtlasMap map={annual?.map} dataset={annual?.dataset} selection={selected} {...{
              meta, year: annual?.year ?? year, copy, lang, options, pinned, selectedKey, pinnedKey, camera, setCamera, loading: loading && !fetchError }}
              onPick={key => choose({ kind: 'area', key, reference: year }, false)}
              onOutside={() => setSelected(item => item && (item.kind === 'address' || /^\d/.test(item.key)) ? null : item)} />
            {fetchError && <div className="fetch-error" role="alert">{copy.error} <button type="button" onClick={() => setRetry(retry + 1)}>{copy.retry}</button></div>}
            <div className="time-dock">
            <Legend {...{ meta, copy, lang, options, year, available }} />
            <Timeline min={MAP_YEARS[0]} max={MAP_YEARS.at(-1)} setYear={selectYear}
              next={() => selectYear(Math.min(2026, year + 1))} previous={() => selectYear(Math.max(2007, year - 1))}
              {...{ year, copy, playing, toggle, status }} />
            </div>
          </section>
          <Panel map={annual?.map} panelOpen={panelOpen} setPanelOpen={setPanelOpen}
            openMethods={() => dialogRef.current?.showModal()} dataset={!loading ? annual?.dataset : null} selection={selected} clearSelection={() => setSelected(null)}
            clearPin={() => setPinned(null)} {...{ meta, year, copy, lang, options, pinned, selectedKey, pinnedKey,
              tab, setTab, activatePin, pinMode, share, shareFallback }} />
        </div>}
        <Methodology {...{ copy, lang, dialogRef }} />
    </main>
    <footer className="site-footer">
      <a href="https://danielalmazan.com/">danielalmazan.com</a>
      <span>{copy.sourceFoot}</span>
      <a className="osm-credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap<span> contributors</span></a>
    </footer>
  </>;
}
