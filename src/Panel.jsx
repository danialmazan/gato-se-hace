import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { areaName, categories, countryColor, countryName, data, fraction, getMetric, metricFormat,
  metricLabel, DOMESTIC_COLORS, number, ordinal, percent, regionChain, sectionOf } from './atlas';

const SERIES_COLORS = ['#155845', '#b86b34', '#6b6d94', '#7d806e', '#914569'];
const DOMESTIC = ['domesticCity', 'domesticRegion', 'domesticOther'];

function RankList({ records, total, lang, empty, identified = false }) {
  if (!records?.length) return <p className="subtle">{empty}</p>;
  return <ol className="rank-list">
    {records.map(({ id, name, count }) => {
      const share = fraction(count, total);
      return <li key={id} title={Number.isFinite(count) ? name + ' · ' + number(count, lang) : name}>
        <div className="rank-caption">
          {identified && <i style={{ background: id.startsWith('@') ? '#a4a088' : countryColor(id) }}></i>}
          <span>{name}</span>
        </div>
        <b className="rank-value">{percent(share, lang)}</b>
        <span className="bar-rail" aria-hidden="true"><i style={{ width: (share ?? 0) * 100 + '%' }}></i></span>
      </li>;
    })}
  </ol>;
}

function CaseHeading({ keyName, selection, primaryKey, row, options, meta, year, copy, lang }) {
  const stat = getMetric(meta, year, row, options);
  const lead = stat.result;
  const actualValue = lead ? lead.pooledDominates ? copy.pooledLabel : countryName(meta, copy, lang, lead.code) :
    options.mode === 'leader' ? '–' : metricFormat(stat.value, options, lang);
  const label = options.mode === 'country' ?
    countryName(meta, copy, lang, options.country) + ' · ' + copy[options.measure === 'count' ? 'absolute' :
      options.measure === 'relative' ? 'concentration' : 'countryShare'] : metricLabel(copy, options);
  const status = options.mode === 'leader' && lead?.pooledDominates ? copy.leaderNote :
    options.mode === 'country' && stat.count === null ? copy.noOrigin : '';
  const cityBenchmark = keyName !== 'm' && options.mode !== 'leader' ?
    metricFormat(getMetric(meta, year, meta.years[year].city, options).value, options, lang) : null;
  return <div className="profile-number">
    <span>{label}</span>
    <strong className={lead ? 'leader-number' : ''}>{actualValue}</strong>
    {status ? <small>{status}</small> : cityBenchmark && <small>{copy.cityRef} {cityBenchmark}</small>}
    {selection?.kind === 'address' && !row && <small>{Array.isArray(primaryKey) ? copy.ambiguousAddress : copy.noAddress}</small>}
  </div>;
}

function Profile({ row, keyName, pinnedRow, pinnedKey, options, selection, primaryKey, meta, year, copy, lang }) {
  const [all, setAll] = useState(false);
  const entries = (single) => Object.entries(categories(meta, year, options.basis, single))
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count, name: countryName(meta, copy, lang, id) }))
    .sort((a, b) => b.count - a.count);
  const population = single => single?.[options.basis === 'birth' ? 1 : 2];
  const chartLabel = options.basis === 'birth' ? copy.birthplaceProfile : copy.nationalityProfile;
  return <>
    <div className={pinnedKey ? 'compare-columns' : ''}>
      <CaseHeading {...{ keyName, selection, primaryKey, row, options, meta, year, copy, lang }} />
      {pinnedKey && <CaseHeading keyName={pinnedKey} row={pinnedRow} {...{ options, meta, year, copy, lang }} />}
    </div>
    <div className="split-composition">
      <h3>{chartLabel}</h3>
      <p className="subtle">{options.basis === 'birth'
        ? lang === 'es' ? 'Entre los residentes nacidos fuera de España' : 'Among residents born outside Spain'
        : lang === 'es' ? 'Entre los residentes con nacionalidad extranjera' : 'Among residents with foreign nationality'}</p>
      <div className={pinnedKey ? 'compare-columns composition-comparison' : ''}>
        <RankList records={entries(row).slice(0, all ? undefined : 5)}
          total={population(row)} lang={lang} empty={copy.noComposition} identified />
        {pinnedKey && <RankList records={entries(pinnedRow).slice(0, all ? undefined : 5)}
          total={population(pinnedRow)} lang={lang} empty={copy.noComposition} identified />}
      </div>
      {entries(row).length > 5 && <button className="text-button" type="button" onClick={() => setAll(!all)}>
        {lang === 'es' ? all ? 'Ver menos' : 'Ver todos los datos publicados' :
          all ? 'Show fewer' : 'Show all published categories'} {all ? '−' : '+'}
      </button>}
    </div>
  </>;
}

function activeMetric(opts) {
  return opts.mode === 'leader' ? { ...opts, mode: 'share' } : opts;
}

function Comparison({ chain, opts, meta, dataset, year, copy, lang }) {
  if (chain.length <= 1) return null;
  const options = activeMetric(opts);
  const top = Object.entries(categories(meta, year, options.basis, dataset?.areas[chain[0]]))
    .filter(([code, value]) => !code.startsWith('@') && value > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 7);
  const distributions = chain.map(key => categories(meta, year, options.basis, dataset?.areas[key]));
  return <section className="territorial" aria-label={copy.related}>
    <h3>{copy.related}</h3>
    <div className="related-unit">{options.mode === 'country' ? countryName(meta, copy, lang, options.country) :
      metricLabel(copy, options)}</div>
    <table><thead><tr><th scope="col">{copy.area}</th><th scope="col">{copy.absolute}</th>
      <th scope="col">{options.mode === 'country' && options.measure === 'relative' ? '×' : '%'}</th></tr></thead>
      <tbody>{chain.map(key => {
        const row = dataset?.areas[key];
        const point = getMetric(meta, year, row, options);
        const share = options.mode === 'country' && options.measure === 'count' ? fraction(point.count, row?.[0]) : point.value;
        const formatted = options.mode === 'country' && options.measure === 'count' ? percent(share, lang) :
          metricFormat(share, options, lang);
        return <tr key={key}><th scope="row">{areaName(meta, year, key, copy)}</th>
          <td>{number(point.count, lang)}</td><td>{formatted}</td></tr>;
      })}</tbody>
    </table>
    {top.length > 0 && <details className="panel-details"><summary>{copy.showComposition}</summary>
      <p className="subtle">{copy.compositionShare}</p>
      <table className="series-table"><thead><tr><th scope="col">{copy.country}</th>
        {chain.map(key => <th scope="col" key={key} title={areaName(meta, year, key, copy)}>
          {copy[ordinal(key)]}</th>)}</tr></thead>
      <tbody>{top.map(([code]) => <tr key={code}><th scope="row">{countryName(meta, copy, lang, code)}</th>
        {chain.map((key, index) => <td key={key}>
          {percent(fraction(distributions[index][code], dataset?.areas[key]?.[0]), lang)}
        </td>)}</tr>)}</tbody></table>
    </details>}
  </section>;
}

function labelForMunicipal(name, lang) {
  if (lang === 'es') return name;
  return ({ 'Andalucía':'Andalusia','Aragón':'Aragon','Baleares':'Balearic Islands',
    'Canarias':'Canary Islands','Cataluña':'Catalonia','Comunidad Valenciana':'Valencian Community',
    'País Vasco':'Basque Country','Comunidad de Madrid':'Community of Madrid',
    'Madrid':'Community of Madrid','Castilla y León':'Castile and León','Castilla-La Mancha':'Castilla–La Mancha' })[name] ?? name;
}

function DomesticBar({ row, label, copy, lang }) {
  const values = row?.slice(3, 6);
  const total = values?.every(Number.isFinite) ? values.reduce((sum, value) => sum + value, 0) : 0;
  if (!total) return <p className="subtle">{label} · {copy.noValue}</p>;
  const labels = values.map((value, i) => copy[DOMESTIC[i]] + ' ' + percent(value / total, lang));
  return <div className="domestic-bar-row">
    <strong>{label}</strong>
    <div className="domestic-stack" role="img" aria-label={labels.join(' · ')}>
      {values.map((value, i) => <span key={DOMESTIC[i]} title={labels[i]}
        style={{ width: value / total * 100 + '%', background: DOMESTIC_COLORS[i] }} />)}
    </div>
    <div className="domestic-values" aria-hidden="true">
      {values.map((value, i) => <span key={DOMESTIC[i]}>
        <i style={{ background: DOMESTIC_COLORS[i] }} />{percent(value / total, lang)}
      </span>)}
    </div>
  </div>;
}

function Domestic({ area, primaryRow, pinnedRow, pinnedLabel, primaryLabel, chain, meta, year, copy, lang }) {
  const [all, setAll] = useState(false);
  const [municipal, setMunicipal] = useState(null);
  const [error, setError] = useState(false);
  const [edition, setEdition] = useState([2008, 2025, 2026].includes(year) ? year : null);
  const [historical, setHistorical] = useState(false);
  useEffect(() => {
    let cancelled = false;
    data('municipal.json').then(files => { if (!cancelled) setMunicipal(files); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    setEdition([2008, 2025, 2026].includes(year) ? year : null);
    setAll(false);
    setHistorical(false);
  }, [year, area]);
  const key = /^\d/.test(area ?? '') ? chain[1] : area;
  // Two barrio codes were repurposed in 2018. Future or earlier workbooks cannot represent that same area.
  const comparable = !['b192', 'b193', 'b194', 'b183'].includes(key) ||
    ((edition >= 2018) === (year >= 2018));
  const places = comparable && edition && municipal?.[edition]?.[key];
  const rows = places && Object.entries(places)
    .map(([id, count]) => ({ id, name: labelForMunicipal(id, lang), count })).sort((a, b) => b.count - a.count);
  const detailTitle = key?.startsWith('d') ? copy.provinceOfBirth : copy.communityOfBirth;
  return <div className="domestic-profile">
    <h3>{copy.domesticHeading}</h3>
    <DomesticBar row={primaryRow} label={primaryLabel} {...{copy, lang}} />
    {pinnedLabel && <DomesticBar row={pinnedRow} label={pinnedLabel} {...{copy, lang}} />}
    <ul className="domestic-key">{DOMESTIC.map((key, i) => <li key={key}>
      <i style={{ background: DOMESTIC_COLORS[i] }} />{copy[key]}
    </li>)}</ul>
    <div className="municipal-profile">
      <span className="eyebrow">{copy.domesticMunicipal}</span>
      <h3>{detailTitle}</h3>
      {key && key !== 'm' && <p className="subtle">{areaName(meta, edition ?? year, key, copy)} ({copy[ordinal(key)].toLocaleLowerCase(lang)})</p>}
      <div className="edition-row">
        <label>{copy.year}
          <select value={edition ?? ''} onChange={event => {
            setEdition(Number(event.target.value) || null);
            setHistorical(false);
          }}>
            <option value="">{copy.choose}</option>{[2008, 2025, 2026].map(y => <option key={y}>{y}</option>)}
          </select>
        </label>
      </div>
      {rows ? <>
        <p className="subtle">{copy.domesticDetail}</p>
        <RankList records={rows.slice(0, all ? undefined : 7)} total={rows.reduce((sum, item) => sum + item.count, 0)}
          empty={copy.noValue} lang={lang} />
        {rows.length > 7 && <button type="button" className="text-button" onClick={() => setAll(!all)}>{all ?
          (lang === 'es' ? 'Ver menos' : 'Show fewer') : (lang === 'es' ? 'Ver todos' : 'Show all')}</button>}
      </> : <p className="subtle">{error ? copy.error : copy.domesticNoDetail}</p>}
      {key === 'm' && municipal && <><button type="button" className="text-button" onClick={() => setHistorical(!historical)}>
        {copy.domesticCompare} {historical ? '−' : '+'}</button>
        {historical && <table><thead><tr><th>{copy.area}</th><th>2008</th><th>2025</th><th>2026</th></tr></thead>
          <tbody>{['Castilla y León','Castilla-La Mancha','Andalucía','Madrid'].map(name =>
            <tr key={name}><th scope="row">{labelForMunicipal(name, lang)}</th>
              {[2008,2025,2026].map(y => <td key={y}>{percent(fraction(municipal[y]?.m?.[name], Object.values(municipal[y]?.m ?? {}).reduce((a, b) => a + b, 0)), lang)}</td>)}</tr>)}</tbody>
        </table>}</>}
    </div>
  </div>;
}

function HistoryChart({ series, options, meta, year, copy, lang, compact }) {
  const [hoverYear, setHoverYear] = useState(null);
  const start = options.mode === 'country' || options.mode === 'diversity' ?
    (options.basis === 'birth' ? options.mode === 'country' && options.country === 'ES' ? 2005 : 2011 : 2007) : options.basis === 'nationality' && options.mode === 'share' ? 2004 : 2005;
  const pts = series.map(line => {
    let previous;
    return { ...line, entries: line.rows.filter(point => point[0] >= start).map(([time, row, geographic], i) => {
      const value = getMetric(meta, time, row, options).value;
      const breaking = i > 0 && (time - previous !== 1 || time === 2021 || geographic);
      previous = time;
      return { time, value, breaking, geographic };
    }) };
  });
  const values = pts.flatMap(line => line.entries.map(point => point.value).filter(Number.isFinite));
  if (!values.length) return <p className="subtle">{copy.noSeries}</p>;
  const max = Math.max(...values);
  const step = options.mode === 'country' && options.measure === 'count' ?
    Math.max(1, 10 ** Math.floor(Math.log10(Math.max(1, max)) - .2)) :
    options.mode === 'country' && options.measure === 'relative' ? .5 : max > .25 ? .1 : max > .05 ? .04 : .01;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const left = 43, right = 326, north = 15, south = compact ? 93 : 119;
  const x = t => left + (t - start) / (2026 - start) * (right - left);
  const y = v => south - v / top * (south - north);
  const ticks = Array.from({ length: 4 }, (_, n) => n * top / 3);
  const tickLabel = value => options.mode === 'country' && options.measure === 'count' ? number(Math.round(value), lang)
    : options.mode === 'country' && options.measure === 'relative' ? Number(value.toFixed(1)) + '×' : percent(value, lang, 0);

  const segments = (entries) => {
    let ongoing = [];
    const result = [];
    for (const point of entries) {
      if (point.breaking || !Number.isFinite(point.value)) {
        if (ongoing.length) result.push(ongoing);
        ongoing = [];
      }
      if (Number.isFinite(point.value)) ongoing.push(point);
    }
    if (ongoing.length) result.push(ongoing);
    return result;
  };
  const histories = pts.map(line => new Map(line.entries.map(point => [point.time, point])));
  const focusYear = hoverYear == null ? null : Math.max(start, Math.min(2026, hoverYear));
  return <div className="history-chart" onMouseLeave={() => setHoverYear(null)}>
    <svg tabIndex={0} onBlur={() => setHoverYear(null)} onPointerLeave={() => setHoverYear(null)}
      onPointerMove={event => {
        const rect = event.currentTarget.getBoundingClientRect();
        const pos = (event.clientX - rect.left) / rect.width * 342;
        setHoverYear(Math.round(start + (pos - left) / (right - left) * (2026 - start)));
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') setHoverYear(null);
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        setHoverYear((focusYear ?? year) + (event.key === 'ArrowLeft' ? -1 : 1));
      }} viewBox={'0 0 342 ' + (south + 30)} role="img" aria-label={copy.trends + ' · ' + metricLabel(copy, options)}>
      {ticks.map(v => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="chart-grid" />
        <text x={left - 7} y={y(v) + 3} textAnchor="end">{tickLabel(v)}</text></g>)}
      <line x1={x(2020.5)} x2={x(2020.5)} y1={north} y2={south} className="chart-break">
        <title>{copy.sourceBreak}</title></line>
      <line x1={x(year)} x2={x(year)} y1={north} y2={south} className="chart-active" />
      {[start, 2015, 2021, 2026].filter((value, i, a) => a.indexOf(value) === i).map(time =>
        <text key={time} x={x(time)} y={south + 17} textAnchor={time === 2026 ? 'end' : 'middle'}>{time}</text>)}
      {focusYear != null && <line x1={x(focusYear)} x2={x(focusYear)} y1={north} y2={south} className="chart-hover-line" />}
      {pts.map((line, i) => <g key={line.key} stroke={line.color ?? SERIES_COLORS[i]}>
        {segments(line.entries).map((part, index) => <polyline key={index}
          points={part.map(point => x(point.time) + ',' + y(point.value)).join(' ')}
          strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
        {line.entries.filter(point => Number.isFinite(point.value)).map(point =>
          <circle key={point.time} cx={x(point.time)} cy={y(point.value)} r={point.time === focusYear ? 4.5 : point.time === year || point.geographic ? 3.2 : 1.65}
            fill={point.geographic ? '#f5ebd7' : line.color ?? SERIES_COLORS[i]} strokeWidth="1">
            <title>{line.name} · {point.time} · {metricFormat(point.value, options, lang)}
              {point.geographic ? ' · ' + copy.boundaryBreak : ''}</title>
          </circle>)}
      </g>)}
    </svg>
    {focusYear != null && <div className="chart-tooltip" style={{ left: x(focusYear) > 172 ? 0 : 'auto', right: x(focusYear) > 172 ? 'auto' : 0 }}>
      <strong>{focusYear}</strong>
      {pts.map((line, i) => <div key={line.key}>{line.name} <b>{metricFormat(histories[i].get(focusYear)?.value, options, lang)}</b></div>)}
    </div>}
    {!compact && <ul className="series-key" aria-label={copy.chartLegend}>{pts.map((line, i) =>
      <li key={line.key}><i style={{ background: line.color ?? SERIES_COLORS[i] }}></i>{line.name}</li>)}</ul>}
    <div className="chart-explainer"><span className="dotted"></span>{copy.sourceBreak}
      {!compact && pts.some(line => line.entries.some(point => point.geographic)) &&
        <><span className="outline-dot"></span>{copy.boundaryBreak}</>}</div>
    {!compact && <details className="panel-details"><summary>{copy.chartTable}</summary>
      <div className="history-overflow"><table className="series-table"><thead><tr><th scope="col">{copy.year}</th>
        {pts.map(line => <th scope="col" key={line.key}>{line.name}</th>)}</tr></thead>
        <tbody>{Array.from({ length: 2027 - start }, (_, i) => i + start).map(time =>
          <tr key={time}><th scope="row">{time}</th>
            {histories.map((line, i) => <td key={pts[i].key}>
              {metricFormat(line.get(time)?.value, options, lang)}
              {line.get(time)?.geographic && <span title={copy.boundaryBreak}> ◦</span>}
            </td>)}</tr>)}</tbody></table></div>
    </details>}
  </div>;
}

function History({ chain, selection, pin, pinnedKey, opts, meta, year, copy, lang }) {
  const [parts, setParts] = useState({});
  const [error, setError] = useState(false);
  const options = activeMetric(opts);
  const districtOf = key => /^\d/.test(key ?? '') ? key.slice(5, 7) : key?.slice(1, 3) ?? '';
  const token = [...chain, pinnedKey, ...[selection, pin].flatMap(item =>
    item?.kind === 'address' ? Object.keys(meta.years).map(y => sectionOf(item, Number(y))) : [])]
    .filter(key => typeof key === 'string').map(districtOf).filter(Boolean);
  const districts = [...new Set(token)].sort().join(' ');
  useEffect(() => {
    let cancel = false;
    if (districts) {
      const keys = districts.split(' ');
      setError(false);
      Promise.all(keys.map(key => data('trend/' + key + '.json').then(chunk => [key, chunk])))
        .then(entries => { if (!cancel) setParts(Object.assign({}, ...entries.map(([, chunk]) => chunk))); })
        .catch(() => { if (!cancel) setError(true); });
    } else setParts({});
    return () => { cancel = true; };
  }, [districts]);
  const getRows = (key, address) => {
    if (key === 'm') return Object.entries(meta.years).map(([time, item]) => [Number(time), item.city, false]);
    if (address?.kind === 'address') {
      let last;
      return Object.keys(meta.years).map(keyYear => {
        const time = Number(keyYear);
        const section = sectionOf(address, time);
        const point = typeof section === 'string' && parts[section]?.find(entry => entry[0] === time);
        const current = point && [time, point[1], point[2] || (!!last && last !== section)];
        last = section;
        return current;
      }).filter(Boolean);
    }
    return parts[key] ?? [];
  };
  const compared = (chain?.length ? chain : ['m']).map((key, index) => ({
    key, name: index === 0 && selection?.kind === 'address' ? selection.title : areaName(meta, year, key, copy),
    rows: getRows(key, index === 0 ? selection : null),
  }));
  if (pinnedKey && !chain.includes(pinnedKey)) {
    compared.push({ key: 'compare', name: pin?.title ?? areaName(meta, year, pinnedKey, copy),
      rows: getRows(pinnedKey, pin), color: SERIES_COLORS[4] });
  }
  return <section className="history-panel">
    <div className="history-heading"><h3>{copy.trends}</h3>
      <span>{options.mode === 'country' ? countryName(meta, copy, lang, options.country) : metricLabel(copy, options)}</span>
    </div>
    {error && <p className="subtle" role="status">{copy.error}</p>}
    <HistoryChart series={compared} {...{ options, meta, year, copy, lang }} />
  </section>;
}

export default function Panel({ map, panelOpen, setPanelOpen, openMethods, meta, dataset, year, copy, lang, options, selection, pinned, selectedKey, pinnedKey,
  tab, setTab, clearSelection, activatePin, clearPin, pinMode, share, shareFallback }) {
  const [desktopMinimized, setDesktopMinimized] = useState(false);
  const expandButton = useRef(null);
  const minimizeButton = useRef(null);
  const nextFocus = useRef(null);

  useLayoutEffect(() => {
    nextFocus.current?.current?.focus();
    nextFocus.current = null;
  }, [desktopMinimized, panelOpen]);

  function setExpanded(expanded) {
    nextFocus.current = expanded ? minimizeButton : expandButton;
    if (window.matchMedia('(max-width: 740px)').matches) setPanelOpen(expanded);
    else setDesktopMinimized(!expanded);
  }

  const key = typeof selectedKey === 'string' ? selectedKey : 'm';
  const unavailableAddress = selection?.kind === 'address' && typeof selectedKey !== 'string';
  const row = unavailableAddress ? null : dataset?.areas[key];
  const chain = regionChain(key, dataset);
  const ref = selection?.reference ?? year;
  const label = selection?.kind === 'address' ? selection.title : areaName(meta, year, key, copy);
  const placeParent = key.startsWith('28079') && chain.length > 1 ? areaName(meta, year, chain[1], copy) : null;
  const previous = selection?.kind === 'address' ? sectionOf(selection, year - 1) : null;
  const addressChanged = selection?.kind === 'address' && year > 2007 && JSON.stringify(previous) !== JSON.stringify(selectedKey);
  const selectedBreak = dataset?.breaks.includes(key);
  const reusedName = key.startsWith('b') && areaName(meta, ref, key, copy) !== areaName(meta, year, key, copy);
  const pin = typeof pinnedKey === 'string' ? pinnedKey : null;
  const cityPreview = useMemo(() => [{ key: 'm', name: copy.cityLabel,
    rows: Object.entries(meta.years).map(([time, item]) => [Number(time), item.city, false]) }], [meta, copy]);
  const thumbnail = useMemo(() => Object.entries(map?.districts ?? {}).map(([id, [rings]]) => ({
    id, d: rings.map(ring => 'M' + Array.from({ length: ring.length / 2 }, (_, i) =>
      ring[2*i] + ',' + ring[2*i+1]).join('L') + 'Z').join('')
  })), [map]);
  const headline = metricFormat(getMetric(meta, year, row, options).value, options, lang);
  return <aside className={'panel' + (panelOpen ? ' expanded' : '') + (desktopMinimized ? ' minimized' : '')}
    id="area-panel" aria-label={copy.focus} tabIndex={-1}>
    <button className="panel-expand" type="button" ref={expandButton} aria-expanded={false}
      aria-controls="panel-expanded-content" onClick={() => setExpanded(true)}>
      <span className="sr-only">{copy.openPanel}{' '}</span>
      <span className="sheet-name"><small>{copy.overview} · {year}</small><strong>{label}</strong></span>
      {options.mode !== 'leader' && <span className="sheet-value">{headline}</span>}
      <b aria-hidden="true">＋</b>
    </button>
    <div className="panel-expanded-content" id="panel-expanded-content">
      <div className="panel-title">
        <svg className="district-print" aria-hidden="true" viewBox="4000 -5300 33000 39000">
          {thumbnail.map(({id,d}) => <path key={id} d={d} />)}
        </svg>
        <div className="panel-title-line"><span className="eyebrow">{copy[ordinal(key)]} <span>·</span> {year}</span>
          <div className="panel-title-tools">
            <button type="button" className="share" aria-label={copy.shareLink} title={copy.shareLink} onClick={share}>↗</button>
            {shareFallback && <div className="share-output">
              <label>{copy.copyFailed}<input readOnly value={shareFallback} onFocus={event => event.target.select()} /></label>
            </div>}
            {selection && <button className="icon-btn panel-clear" type="button" onClick={clearSelection}
              title={copy.clearArea} aria-label={copy.clearArea}>×</button>}
            <button type="button" className="panel-minimize" ref={minimizeButton} aria-label={copy.minimizePanel}
              title={copy.minimizePanel} aria-expanded={true} aria-controls="panel-expanded-content"
              onClick={() => setExpanded(false)}>−</button>
          </div>
        </div>
        <h2>{label}</h2>
        {placeParent && <div className="place-parent">{placeParent} <span>·</span> {areaName(meta, year, chain[2], copy)}</div>}
        {addressChanged && <div className="panel-note">{copy.addressChanged}</div>}
        {(selectedBreak || reusedName) && <div className="panel-note">{copy.boundaryBreak}</div>}
        <div className="panel-actions">
          <button type="button" className={'text-button' + (pinMode ? ' selected' : '')} onClick={activatePin}>
            {pinMode ? '✓ ' : '+ '}{copy.compare}
          </button>
          {pinned && <span className="pin-chip">
            <span><b className="pin-prefix">vs</b> {pinned.title ?? areaName(meta, year, pin, copy)}</span>
            <button type="button" className="icon-btn" onClick={clearPin} aria-label={copy.removePin}>×</button>
          </span>}
        </div>
      </div>
      <nav className="panel-tabs" aria-label={copy.focus}>
        {[['profile',copy.overview],['history',copy.trends],['domestic',copy.bornSpain]].map(([key, name]) =>
          <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{name}</button>)}
      </nav>
      <div className="panel-content" id="profile-body" tabIndex={0} aria-label={copy.focus}>
        {tab === 'profile' && <>
          <Profile {...{ row, keyName: key, pinnedRow: dataset?.areas[pin], pinnedKey: pin,
            options, selection, primaryKey: selectedKey, meta, year, copy, lang }} />
          <Comparison {...{ chain: unavailableAddress ? ['m'] : chain, opts: options, meta, dataset, year, copy, lang }} />
          {key === 'm' && !pinned && options.mode === 'share' && <section className="mini-history">
            <h3>{copy.trends}</h3>
            <HistoryChart series={cityPreview} compact {...{ options, meta, year, copy, lang }} />
          </section>}
        </>}
        {tab === 'history' && <History {...{ chain, selection, pin: pinned, pinnedKey: pin, opts: options, meta, year, copy, lang }} />}
        {tab === 'domestic' && <Domestic area={key} primaryRow={row} primaryLabel={label} pinnedRow={dataset?.areas[pin]}
          pinnedLabel={pinned ? pinned.title ?? areaName(meta, year, pin, copy) : null} {...{ chain, meta, year, copy, lang }} />}
      </div>
      <button type="button" className="method-button" aria-haspopup="dialog" onClick={openMethods}>
        <span>{copy.methodology}</span><b aria-hidden="true">＋</b>
      </button>
    </div>
  </aside>;
}
