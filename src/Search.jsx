import React, { useEffect, useMemo, useRef, useState } from 'react';
import { areaName, data, ordinal } from './atlas';

const clean = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export const addressSelection = (street, title, record, year) => ({
  kind: 'address', street, id: record[0], title: title + (record[1] ? ', ' + record[1] : ''),
  point: record.slice(2, 4), changes: record[5], reference: year,
});

export function resolveSelection(value, year) {
  if (!value) return Promise.resolve(null);
  const [street, id, fixed] = value.split(':');
  const reference = Number(fixed) || year;
  if (!id) {
    return Promise.resolve(/^(m|[bd]\d{2,3}|28079\d{5})$/.test(street)
      ? { kind: 'area', key: street, reference } : null);
  }
  if (id.startsWith('y')) {
    return Promise.resolve(/^[bd]\d{2,3}$|^28079\d{5}$/.test(street)
      ? { kind: 'area', key: street, reference: Number(id.slice(1)) || year } : null);
  }
  return data('streets.json').then(list => {
    const row = list.find(entry => entry[0] === street);
    return row && data('street/' + row[2] + '.json').then(chunk => {
      const match = chunk[street]?.find(entry => entry[0] === id);
      return match && addressSelection(street, row[1], match, reference);
    });
  });
}

function rank(title, terms) {
  const name = clean(title);
  if (!terms.every(term => name.includes(term))) return -1;
  const sequence = terms.join(' ');
  return name === sequence ? 0 : name.startsWith(sequence) ? 1 :
    new RegExp('(^| )' + sequence.replace(/[^\p{L}\p{N} ]/gu, ''), 'u').test(name) ? 2 : 3;
}

export default function Search({ meta, dataset, year, copy, onPick, pinMode, onCancel, inputRef }) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [streets, setStreets] = useState(null);
  const [portals, setPortals] = useState(null);
  const [error, setError] = useState(false);
  const form = useRef(null);
  const query = clean(value);
  const streetText = query.match(/^(.*?)\s*,?\s+(\d+\s?[a-z]?)$/);
  const searchKey = streetText?.[1] ?? query;
  const searchNumber = streetText?.[2].replace(/\s/g, '') ?? '';

  useEffect(() => {
    if (!open || query.length < 2 || streets) return;
    let cancelled = false;
    data('streets.json').then(rows => {
      if (!cancelled) setStreets(rows);
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, query, streets]);

  const streetMatches = useMemo(() => {
    if (!streets || searchKey.length < 2) return [];
    const terms = searchKey.split(/\s+/).filter(Boolean);
    return streets.map(([key, title, bucket]) => ({ key, title, bucket, score: rank(title, terms) }))
      .filter(row => row.score >= 0)
      .sort((a, b) => a.score - b.score || a.title.length - b.title.length)
      .slice(0, searchNumber ? 7 : 6);
  }, [streets, searchKey, searchNumber]);

  useEffect(() => {
    const next = portals?.street ? [portals.street] : streetMatches;
    if (!open || (!portals && !searchNumber) || !next.length) return;
    let cancelled = false;
    Promise.all(next.map(street => data('street/' + street.bucket + '.json').then(shard => [street, shard[street.key]])))
      .then(rows => { if (!cancelled) setPortals(current => ({ street: current?.street, rows })); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, searchKey, searchNumber, streetMatches, portals?.street]);

  useEffect(() => {
    const close = event => {
      if (!form.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  useEffect(() => {
    if (!open) return;
    const node = form.current;
    const screen = window.visualViewport;
    const fit = () => {
      const bottom = node.getBoundingClientRect().bottom;
      node.style.setProperty('--search-space', Math.max(100, (screen?.height ?? innerHeight) +
        (screen?.offsetTop ?? 0) - bottom - 12) + 'px');
    };
    fit();
    screen?.addEventListener('resize', fit);
    screen?.addEventListener('scroll', fit);
    return () => {
      screen?.removeEventListener('resize', fit);
      screen?.removeEventListener('scroll', fit);
    };
  }, [open]);

  useEffect(() => {
    const item = form.current?.querySelector('#place-option-' + active);
    item?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const results = useMemo(() => {
    if (query.length < 2) return [];
    const tokens = query.split(/\s+/);
    const normalizedCode = query.replace(/\s/g, '').replace(/^28079(?=\d{5}$)/, '');
    const areas = Object.keys(dataset?.areas ?? {}).flatMap(key => {
      const city = areaName(meta, year, key, copy);
      const isSection = /^\d/.test(key);
      const score = isSection ? /^\d{3,5}$/.test(normalizedCode) && key.slice(5).startsWith(normalizedCode) ? 0 : -1 :
        rank(city, tokens);
      return score < 0 ? [] : [{ kind: 'area', key, title: city, score, label: copy[ordinal(key)] }];
    }).sort((a, b) => a.score - b.score || a.title.length - b.title.length).slice(0, 5);
    const addresses = [];
    for (const [street, list] of portals?.rows ?? []) {
      const found = list.filter(record => !searchNumber || clean(record[1]) === searchNumber ||
        clean(record[1]).startsWith(searchNumber)).sort((a, b) => {
        if (clean(a[1]) === searchNumber) return -1;
        if (clean(b[1]) === searchNumber) return 1;
        return parseInt(a[1], 10) - parseInt(b[1], 10);
      }).slice(0, portals?.street ? 25 : 4);
      for (const record of found) {
        const picked = addressSelection(street.key, street.title, record, year);
        addresses.push({ ...picked, label: record[4], key: picked.street + ':' + picked.id });
      }
    }
    if (portals?.street) return addresses;
    const matches = streetMatches.map(street => ({ kind: 'street', ...street, label: copy.near }));
    return (searchNumber ? [...addresses, ...areas, ...matches] : [...areas, ...matches]).slice(0, 10);
  }, [value, dataset, meta, year, copy, portals, streetMatches, searchNumber]);

  function select(result) {
    if (!result) return;
    if (result.kind === 'street') {
      setPortals({ street: result, rows: [] });
      setValue(result.title);
      setActive(-1);
      inputRef.current?.focus();
      return;
    }
    onPick(result.kind === 'area' ? { kind: 'area', key: result.key, reference: year } : result);
    setValue('');
    setOpen(false);
    setPortals(null);
    setActive(-1);
  }

  return <form className={'place-search' + (pinMode ? ' pin-mode' : '')} ref={form}
    onSubmit={event => {
      event.preventDefault();
      if (open && results.length) select(results[active >= 0 ? active : 0]);
      else setOpen(true);
    }}>
    <div className="search-field">
      <span className="search-symbol" aria-hidden="true"></span>
      <input ref={inputRef} value={value}
        aria-label={pinMode ? copy.searchPin : copy.search} placeholder={pinMode ? copy.searchPin : copy.searchShort}
        role="combobox" aria-controls="place-results" aria-expanded={open}
        aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? 'place-option-' + active : undefined}
        onFocus={() => setOpen(true)} onChange={event => {
          setValue(event.target.value);
          setPortals(null);
          setActive(-1);
          setOpen(true);
          setError(false);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            setOpen(false);
            onCancel();
          } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && results.length) {
            event.preventDefault();
            setOpen(true);
            setActive(i => i < 0 ? (event.key === 'ArrowDown' ? 0 : results.length - 1) :
              (i + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
          }
        }}
      />
      {value && <button type="button" className="icon-btn search-clear" aria-label={copy.clearSearch}
        onClick={() => { setValue(''); setPortals(null); setActive(-1); inputRef.current.focus(); }}>×</button>}
      {pinMode && <button type="button" className="icon-btn search-clear" aria-label={copy.close}
        onClick={() => { onCancel(); setOpen(false); }}>×</button>}
      {!pinMode && !value && <button className="search-go" aria-label={copy.searchButton}>↵</button>}
    </div>
    {open && <div className="search-popover">
      {portals?.street && <div className="search-help">{copy.streetNumber}</div>}
      {!results.length && <div className="search-help">{error ? copy.error :
        query.length < 2 ? copy.searchHelp : streets ? copy.noResults : copy.loading}</div>}
      <ul role="listbox" aria-label={copy.placeResults} id="place-results">
        {results.map((result, index) => <li role="option" aria-selected={index === active}
          id={'place-option-' + index} key={result.kind + result.key}
          onPointerDown={event => event.preventDefault()} onClick={() => select(result)}>
          <span>{result.title}</span><small>{result.label}</small>
        </li>)}
      </ul>
    </div>}
  </form>;
}
