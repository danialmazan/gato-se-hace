import React, { useEffect, useMemo, useRef, useState } from 'react';
import { areaName, countryName, getMetric, mapPaint, metricFormat, colorScale, ordinal } from './atlas';

import { useCityMap, drawCity, drawStreetDetail, cityLabels } from './cityMap';

function pathFrom(rings) {
  const path = new Path2D();
  for (const ring of rings) {
    path.moveTo(ring[0], ring[1]);
    for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]);
    path.closePath();
  }
  return path;
}

function prepare(map) {
  if (!map) return null;
  const cells = map.sections.map(([key, rings, bbox]) => ({ key, path: pathFrom(rings), bbox }));
  const grid = new Map();
  const tile = 1400;
  for (const cell of cells) {
    const [left, top, right, bottom] = cell.bbox.map(x => Math.floor(x / tile));
    for (let col = left; col <= right; col++) {
      for (let row = top; row <= bottom; row++) {
        const key = col + ',' + row;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(cell);
      }
    }
  }
  const districts = Object.entries(map.districts).map(([key, [rings, position]]) =>
    ({ key, path: pathFrom(rings), position }));
  return { cells, grid, districts, tile, bounds: map.bounds };
}

function getView(map, size, camera) {
  const [left, top, right, bottom] = map.bounds;
  const fit = Math.min((size.width - 35) / (right - left), (size.height - 38) / (bottom - top));
  const narrow = size.width <= 740;
  const panel = narrow ? 0 : Math.min(358, size.width * .30) + 32;
  const cx = (size.width + panel) / 2;
  const cy = size.height / 2 - (narrow ? Math.min(75, size.height * .12) : 34);
  const cityScale = narrow ? size.width / 13200 :
    Math.min((size.width - panel) / 20500, size.height / 16500);
  const z = camera?.z ?? Math.max(1, cityScale / fit);
  return { x: camera?.x ?? 21200, y: camera?.y ?? 20700, z, scale: fit*z, cx, cy };
}

function getLocal(event, target) {
  const bounds = target.getBoundingClientRect();
  return [event.clientX - bounds.left, event.clientY - bounds.top];
}

function zoomCamera(view, multiplier, position) {
  const z = Math.max(.74, Math.min(160, view.z * multiplier));
  const [px, py] = position ?? [view.cx, view.cy];
  const factor = (1 - view.z / z) / view.scale;
  return { x: view.x + (px - view.cx) * factor,
    y: view.y + (py - view.cy) * factor, z };
}

export default function AtlasMap({ map, dataset, meta, year, copy, lang, options, selection, pinned,
  selectedKey, pinnedKey, camera, setCamera, onPick, onOutside, loading }) {
  const surface = useRef(null);
  const viewport = useRef(null);
  const drag = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);
  const labelLayout = useRef(null);
  const [wheelZooming, setWheelZooming] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState(null);
  const prepared = useMemo(() => prepare(map), [map]);
  const scale = useMemo(() => colorScale(options), [options]);
  const painted = useMemo(() => {
    const result = new Map();
    if (prepared) {
      for (const cell of prepared.cells) {
        result.set(cell.key, mapPaint(getMetric(meta, year, dataset?.areas[cell.key], options), scale));
      }
    }
    return result;
  }, [prepared, dataset, meta, year, options, scale]);

  useEffect(() => {
    const frame = viewport.current;
    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => setHover(null), [year, selectedKey]);

  const view = prepared && size.width && size.height ? getView(prepared, size, camera) : null;

  const city = useCityMap(view, size);
  const districtNames = useMemo(() => prepared?.districts.map(({key, position}) =>
    [areaName(meta, year, key, copy), ...position]) ?? [], [prepared, meta, year, copy]);

  useEffect(() => {
    if (!view) return;
    const canvas = surface.current;
    const ctx = canvas.getContext('2d');
    const dpi = Math.min(devicePixelRatio || 1, 2);
    const widthPx = Math.round(size.width * dpi), heightPx = Math.round(size.height * dpi);
    if (canvas.width !== widthPx || canvas.height !== heightPx) {
      canvas.width = widthPx;
      canvas.height = heightPx;
    }
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    const { width, height } = size;
    const { x, y, scale: s, z } = view;
    ctx.fillStyle = '#e8e5d9';
    ctx.fillRect(0, 0, width, height);
    const leftEdge = x - view.cx / s, rightEdge = x + (width - view.cx) / s;
    const topEdge = y - view.cy / s, bottomEdge = y + (height - view.cy) / s;
    ctx.save();
    ctx.translate(view.cx, view.cy);
    ctx.scale(s, s);
    ctx.translate(-x, -y);
    drawCity(ctx, city.tiles, s);
    const sectionLine = 'rgba(36,59,48,.26)';
    const visible = [];
    for (const cell of prepared.cells) {
      const [left, top, right, bottom] = cell.bbox;
      if (left > rightEdge || right < leftEdge || top > bottomEdge || bottom < topEdge) continue;
      visible.push(cell);
      ctx.fillStyle = painted.get(cell.key);
      ctx.globalAlpha = s > .28 ? .50 : s > .095 ? .58 : .78;
      ctx.fill(cell.path, 'evenodd');
      ctx.globalAlpha = 1;
      if (z >= 4) {
        ctx.strokeStyle = sectionLine;
        ctx.lineWidth = .55 / s;
        ctx.stroke(cell.path);
      }
    }

    drawStreetDetail(ctx, city.tiles, s);
    for (const { path } of prepared.districts) {
      ctx.strokeStyle = 'rgba(24,61,46,.46)';
      ctx.lineWidth = (z > 1.5 ? 1.05 : .8) / s;
      ctx.stroke(path);
    }

    const hoveredCell = hover && visible.find(cell => cell.key === hover.key);
    if (hoveredCell) {
      ctx.lineWidth = 1.25 / s;
      ctx.strokeStyle = '#fdfbf1';
      ctx.stroke(hoveredCell.path);
    }

    const isIn = (key, area) => area !== 'm' && (key === area ||
      'b' + dataset?.parents[key]?.[0] === area || 'd' + dataset?.parents[key]?.[1] === area);
    for (const cell of visible) {
      const isPrimary = isIn(cell.key, selectedKey);
      const isPinned = isIn(cell.key, pinnedKey);
      if (!isPrimary && !isPinned) continue;
      ctx.lineWidth = 2 / s;
      ctx.strokeStyle = isPinned ? '#873e61' : '#28ad63';
      ctx.stroke(cell.path);
      ctx.lineWidth = .82 / s;
      ctx.strokeStyle = isPinned ? '#783c57' : '#124b36';
      ctx.stroke(cell.path);
    }
    ctx.restore();

    labelLayout.current = cityLabels(ctx, city.tiles, view, size, districtNames,
      wheelZooming ? labelLayout.current : null);

    const mark = (item, color) => {
      if (item?.kind !== 'address') return;
      const [mx, my] = item.point;
      const px = (mx - x) * s + view.cx;
      const py = (my - y) * s + view.cy;
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#fff8ddb3';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#fffbed';
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    mark(selection, '#243b30');
    mark(pinned, '#863c61');
  }, [view?.x, view?.y, view?.z, view?.scale, prepared, size, painted, selectedKey, pinnedKey,
    hover?.key, year, meta, copy, selection, pinned, dataset, city.tiles, districtNames, wheelZooming]);

  function cursorAt(px, py) {
    if (!view || loading) return null;
    const x = view.x + (px - view.cx) / view.scale;
    const y = view.y + (py - view.cy) / view.scale;
    const [col, row] = [Math.floor(x / prepared.tile), Math.floor(y / prepared.tile)];
    const ctx = surface.current.getContext('2d');
    // Paths in this query use raw map units, independent of the drawing scale.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const found = prepared.grid.get(col + ',' + row)?.find(cell => {
      const [l, t, r, b] = cell.bbox;
      return x >= l && x <= r && y >= t && y <= b && ctx.isPointInPath(cell.path, x, y, 'evenodd');
    });
    ctx.restore();
    return found?.key ?? null;
  }

  function zoom(multiplier) {
    if (!view) return;
    setCamera(current => zoomCamera(getView(prepared, size, current), multiplier));
    setHover(null);
  }

  useEffect(() => {
    if (!prepared || !size.width || !size.height) return;
    const node = surface.current;
    let wheelFrame = 0;
    let settleTimer;
    let inputs = [];
    const wheel = event => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size.height : 1;
      const delta = event.deltaY * unit;
      if (!delta) return;
      inputs.push([Math.exp(-delta * .005), getLocal(event, node)]);
      setWheelZooming(true);
      setHover(null);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => setWheelZooming(false), 160);
      if (wheelFrame) return;

      // Apply every wheel input against the latest camera, once per frame.
      wheelFrame = requestAnimationFrame(() => {
        wheelFrame = 0;
        const batch = inputs;
        inputs = [];
        setCamera(current => batch.reduce((camera, [multiplier, point]) =>
          zoomCamera(getView(prepared, size, camera), multiplier, point), current));
      });
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', wheel);
      cancelAnimationFrame(wheelFrame);
      clearTimeout(settleTimer);
      setWheelZooming(false);
    };
  }, [prepared, size, setCamera]);

  function pointerDown(event) {
    if (!view || event.button !== 0) return;
    const [px, py] = getLocal(event, surface.current);
    pointers.current.set(event.pointerId, [px, py]);
    surface.current.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const distance = Math.hypot(a[0]-b[0], a[1]-b[1]);
      pinch.current = { view, distance: Math.max(1, distance),
        wx: view.x + ((a[0]+b[0])/2-view.cx)/view.scale,
        wy: view.y + ((a[1]+b[1])/2-view.cy)/view.scale };
      drag.current = null;
    } else if (pointers.current.size === 1) {
      drag.current = { px, py, id: event.pointerId, view, didMove: false };
    }
  }
  function pointerMove(event) {
    const [px, py] = getLocal(event, surface.current);
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, [px, py]);
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = Array.from(pointers.current.values());
      const { view: start, distance, wx, wy } = pinch.current;
      const z = Math.max(.74, Math.min(160, start.z * Math.hypot(a[0]-b[0], a[1]-b[1])/distance));
      const scale = start.scale * z/start.z;
      setCamera({ x: wx - ((a[0]+b[0])/2-start.cx)/scale,
        y: wy - ((a[1]+b[1])/2-start.cy)/scale, z });
      setHover(null);
      return;
    }
    const active = drag.current;
    if (active) {
      if (active.id !== event.pointerId) return;
      if (Math.hypot(active.px - px, active.py - py) > 5) active.didMove = true;
      if (!active.didMove) return;
      const { x, y, z, scale: s } = active.view;
      const left = prepared.bounds[0], top = prepared.bounds[1];
      const right = prepared.bounds[2], bottom = prepared.bounds[3];
      setCamera({ x: Math.max(left, Math.min(right, x + (active.px - px) / s)),
        y: Math.max(top, Math.min(bottom, y + (active.py - py) / s)), z });
      setHover(null);
      return;
    }
    if (event.pointerType === 'touch') return;
    const key = cursorAt(px, py);
    setHover(key ? { key, px, py } : null);
  }
  function pointerUp(event) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (drag.current?.id !== event.pointerId) return;
    const moved = drag.current.didMove;
    drag.current = null;
    if (moved || loading) return;
    const [px, py] = getLocal(event, surface.current);
    const key = cursorAt(px, py);
    if (key) {
      onPick(key);
      return;
    }
    if (!view) return;
    const x = view.x + (px - view.cx) / view.scale;
    const y = view.y + (py - view.cy) / view.scale;
    const ctx = surface.current.getContext('2d');
    ctx.save();
    ctx.resetTransform();
    const inMadrid = prepared.districts.some(({path}) => ctx.isPointInPath(path, x, y, 'evenodd'));
    ctx.restore();
    if (!inMadrid) onOutside();
  }

  function keyDown(event) {
    if (!view) return;
    if (event.key === '+' || event.key === '=') zoom(1.35);
    else if (event.key === '-') zoom(1 / 1.35);
    else if (event.key === 'Enter' || event.key === ' ') {
      const key = cursorAt(view.cx, view.cy);
      if (key) onPick(key);
    } else if (event.key.startsWith('Arrow')) {
      const step = 54 / view.scale;
      setCamera({ x: view.x + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
        y: view.y + (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0), z: view.z });
    } else return;
    event.preventDefault();
  }

  const hoverParents = hover && dataset?.parents[hover.key];
  const hoverValue = hover && getMetric(meta, year, dataset?.areas[hover.key], options);
  const lead = hoverValue?.result;
  const hoverLabel = options.mode === 'leader' ? lead?.pooledDominates ? copy.pooledLabel :
    lead ? countryName(meta, copy, lang, lead.code) : copy.noValue :
    metricFormat(hoverValue?.value, options, lang);
  const distance = view ? [5,10,20,50,100,200,500,1000,2000,5000,10000].filter(m => m * view.scale <= 90).at(-1) ?? 5 : 0;

  return <div className="map-viewport" ref={viewport}>
    <canvas id="atlas-map" aria-label={copy.map} aria-describedby="map-instructions" ref={surface}
      tabIndex={0} role="application" onPointerDown={pointerDown} onPointerMove={pointerMove}
      onPointerUp={pointerUp} onPointerCancel={event => { pointers.current.delete(event.pointerId); drag.current = null; pinch.current = null; }}
      onPointerLeave={() => setHover(null)} onKeyDown={keyDown}
    />
    <span className="sr-only" id="map-instructions">{copy.mapHelp}</span>
    <div className="map-north" aria-hidden="true"><i></i>N</div>
    <div className="map-controls">
      <button type="button" onClick={() => zoom(1.45)} aria-label={copy.zoomIn} title={copy.zoomIn}>+</button>
      <button type="button" onClick={() => zoom(1 / 1.45)} aria-label={copy.zoomOut} title={copy.zoomOut}>−</button>
      <button type="button" onClick={() => setCamera(null)} aria-label={copy.reset} title={copy.reset}>⌖</button>
    </div>
    {view && <div className="map-scale" aria-hidden="true" style={{ width: distance * view.scale }}>
      {distance >= 1000 ? distance / 1000 + ' km' : distance + ' m'}
    </div>}
    {hover && hoverParents && view && !loading && <div className="map-tooltip" role="presentation"
      style={{ left: Math.min(hover.px + 14, size.width - 172), top: Math.max(12, Math.min(hover.py - 38, size.height - 69)) }}>
      <strong>{areaName(meta, year, 'b' + hoverParents[0], copy)}</strong>
      <small>{copy[ordinal(hover.key)]} {hover.key.slice(5)} · {hoverLabel}</small>
    </div>}
    {city.error && <div className="city-error" role="status">
      {lang === 'es' ? 'No se pudo cargar el callejero.' : 'The street map could not be loaded.'}
      <button onClick={city.retry}>{copy.retry}</button></div>}
    {loading && <div className="map-loading" role="status">{copy.loading}</div>}
  </div>;
}
