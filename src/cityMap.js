import { useEffect, useMemo, useState } from 'react';
import { BASE, data } from './atlas';

const cache = new Map();
const TILE_LIMIT = 128;
const polygonLayers = new Set(['park', 'water', 'building']);

async function decodeTile(key) {
  const response = await fetch(BASE + 'data/city/' + key + '.json.gz');
  if (!response.ok) throw new Error('City map ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const stream = new Blob([bytes]).stream();
  const raw = await new Response(bytes[0] === 31 && bytes[1] === 139
    ? stream.pipeThrough(new DecompressionStream('gzip')) : stream).json();
  const paths = {};
  for (const [layer, features] of Object.entries(raw)) {
    if (layer === 'places' || layer === 'labels') continue;
    const path = new Path2D();
    const polygon = polygonLayers.has(layer);
    for (const feature of features) {
      for (const line of polygon ? feature : [feature]) {
        path.moveTo(line[0], line[1]);
        for (let i = 2; i < line.length; i += 2) path.lineTo(line[i], line[i + 1]);
        if (polygon) path.closePath();
      }
    }
    paths[layer] = path;
  }
  return { paths, places: raw.places ?? [], labels: raw.labels ?? [] };
}

function getTile(key) {
  let pending = cache.get(key);
  if (!pending) {
    pending = decodeTile(key).catch(error => { cache.delete(key); throw error; });
  }
  cache.delete(key);
  cache.set(key, pending);
  if (cache.size > TILE_LIMIT) cache.delete(cache.keys().next().value);
  return pending;
}

export function useCityMap(view, size) {
  const [index, setIndex] = useState(null);
  const [overview, setOverview] = useState(null);
  const [detail, setDetail] = useState([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([data('city/index.json'), getTile('city')]).then(([manifest, tile]) => {
      if (!active) return;
      setIndex({ streets: new Set(manifest.streets), blocks: new Set(manifest.blocks) });
      setOverview(tile);
      setError(false);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);

  const keys = [];
  if (index && view) {
    for (const [level, width, threshold] of [['streets', 4000, .027], ['blocks', 1000, .28]]) {
      if (view.scale < threshold) continue;
      const left = Math.floor((view.x - view.cx / view.scale) / width);
      const top = Math.floor((view.y - view.cy / view.scale) / width);
      const right = Math.floor((view.x + (size.width - view.cx) / view.scale) / width);
      const bottom = Math.floor((view.y + (size.height - view.cy) / view.scale) / width);
      for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) {
        const key = x + '_' + y;
        if (index[level].has(key)) keys.push(level + '/' + key);
      }
    }
  }
  const signature = keys.join(' ');
  useEffect(() => {
    let active = true;
    if (!index) return;
    Promise.allSettled((signature ? signature.split(' ') : []).map(getTile)).then(results => {
      if (!active) return;
      setDetail(results.filter(r => r.status === 'fulfilled').map(r => r.value));
      setError(results.some(r => r.status === 'rejected'));
    });
    return () => { active = false; };
  }, [signature, index, attempt]);
  const tiles = useMemo(() => overview ? [overview, ...detail] : [], [overview, detail]);
  return { tiles, error, retry: () => setAttempt(n => n + 1) };
}

export function drawCity(ctx, tiles, scale) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fill = (layer, color) => {
    ctx.fillStyle = color;
    for (const tile of tiles) if (tile.paths[layer]) ctx.fill(tile.paths[layer], 'nonzero');
  };
  const stroke = (layer, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    for (const tile of tiles) if (tile.paths[layer]) ctx.stroke(tile.paths[layer]);
  };
  fill('park', '#c4d2ae');
  fill('water', '#94bfc3');
  if (scale >= .28) fill('building', '#c4bcb0');
  stroke('river', '#96bfc1', Math.min(7, 1 + scale * 4));
  stroke('rail', '#c0bab0', .85);
  if (scale >= .28) stroke('path', '#f8f6e8', Math.min(5, 1 + scale));
  if (scale >= .027) stroke('street', '#fffdf5', Math.min(12, .65 + scale * 4));
  stroke('avenue', '#c4bdab', Math.min(18, 1.4 + scale * 8));
  stroke('avenue', '#fff8e4', Math.min(16, .8 + scale * 7));
}

// A light street casing above the census tint preserves the city's block structure.
export function drawStreetDetail(ctx, tiles, scale) {
  if (scale < .12) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [layer, width, color] of [
    ['street', Math.min(10, .45 + scale * 4), '#fffaf1a8'],
    ['avenue', Math.min(14, .75 + scale * 6), '#fff5dbbf'],
    ['river', Math.min(6, .7 + scale * 3), '#7eafb6ba']
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    for (const tile of tiles) if (tile.paths[layer]) ctx.stroke(tile.paths[layer]);
  }
}

// Keep labels upright, prioritise longer streets and reserve their screen space.
export function cityLabels(ctx, tiles, view, size, districts, previousLayout) {
  const { scale, x, y, cx, cy } = view;
  function draw({ name, wx, wy, radians, font, ink, halo }) {
    ctx.save();
    ctx.translate((wx - x) * scale + cx, (wy - y) * scale + cy);
    ctx.rotate(radians);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = halo;
    ctx.fillStyle = ink;
    ctx.strokeText(name, 0, 0);
    ctx.fillText(name, 0, 0);
    ctx.restore();
  }

  // Keep the accepted labels anchored to the map while wheel zoom is active.
  if (previousLayout) {
    previousLayout.forEach(draw);
    return previousLayout;
  }

  const layout = [];
  const boxes = [];
  const names = new Map();
  function label(name, wx, wy, angle, font, ink, halo, maxWidth = Infinity) {
    const px = (wx - x) * scale + cx, py = (wy - y) * scale + cy;
    if (px < -15 || py < 5 || px > size.width + 15 || py > size.height - 4) return;
    ctx.font = font;
    const width = ctx.measureText(name).width;
    if (width > maxWidth) return;
    const radians = angle * Math.PI / 180;
    const w = Math.abs(Math.cos(radians)) * width / 2 + Math.abs(Math.sin(radians)) * 6 + 5;
    const h = Math.abs(Math.sin(radians)) * width / 2 + Math.abs(Math.cos(radians)) * 6 + 3;
    if (boxes.some(b => Math.abs(b.x-px) < b.w+w && Math.abs(b.y-py) < b.h+h)) return;
    if (names.get(name)?.some(p => Math.hypot(p[0]-px, p[1]-py) < 280)) return;
    boxes.push({x:px,y:py,w,h});
    if (!names.has(name)) names.set(name, []);
    names.get(name).push([px,py]);
    const accepted = { name, wx, wy, radians, font, ink, halo };
    layout.push(accepted);
    draw(accepted);
  }
  if (scale < .25) for (const [name, dx, dy] of districts) {
    label(name.toUpperCase(), dx, dy, 0, '700 11px "Source Sans 3", sans-serif', '#24453a', '#f8f8e8d9');
  }
  for (const [name, px, py, kind, area] of tiles[0]?.places ?? []) {
    if (kind === 'city' || (kind === 'park' && area*scale*scale < 2400) ||
        (['suburb','neighbourhood'].includes(kind) && scale < .13)) continue;
    label(name, px, py, 0, kind === 'park' ? 'italic 12px Georgia' : '600 13px "Source Sans 3", sans-serif',
      kind === 'park' ? '#45614c' : '#475148', '#f7f5e8e8');
  }
  if (scale < .095) return layout;
  const labels = tiles.flatMap(tile => tile.labels).filter(([,px,py,,,layer]) =>
    (layer === 'avenue' || scale > .22) && Math.abs((px-x)*scale) <= size.width && Math.abs((py-y)*scale) <= size.height);
  labels.sort((a,b) => Number(b[5] === 'avenue') - Number(a[5] === 'avenue') || b[4] - a[4]);
  for (const [name, px, py, angle, length] of labels) {
    label(name, px, py, angle, '500 11px "Source Sans 3", sans-serif', '#43473d', '#fffdf3ef', length*scale*1.35);
  }
  return layout;
}
