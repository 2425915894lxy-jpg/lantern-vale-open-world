// The vale itself: geography, landmarks, roads and the painted ground.
// Everything geographic is data here; render.js only draws what this file
// describes, and main.js asks it what blocks movement and what is water.

import { WORLD } from './config.js';
import { makeRng, noise2, clamp, distance } from './random.js';

// Named places. `kind` selects the landmark painter in render.js; `r` is
// the discovery radius; `solid` is the collision circle at its base.
export const LANDMARKS = [
  { id: 'town',       name: 'Emberwick Town',   kind: 'town',       x: 820,  y: 1280, r: 330, solid: 0 },
  { id: 'windmill',   name: 'Old Saffron Mill', kind: 'windmill',   x: 1420, y: 760,  r: 210, solid: 54 },
  { id: 'forest',     name: 'Whisperpine Wood', kind: 'forest',     x: 620,  y: 520,  r: 360, solid: 0 },
  { id: 'harbor',     name: 'Gullcry Harbor',   kind: 'harbor',     x: 1180, y: 2050, r: 300, solid: 0 },
  { id: 'lighthouse', name: 'Tidecall Light',   kind: 'lighthouse', x: 560,  y: 2180, r: 220, solid: 46 },
  { id: 'ruins',      name: 'Sunken Choir Ruins', kind: 'ruins',    x: 2280, y: 1580, r: 320, solid: 0 },
  { id: 'tower',      name: 'Astronomer Tower', kind: 'tower',      x: 2620, y: 620,  r: 230, solid: 52 },
  { id: 'peak',       name: 'Emberpeak',        kind: 'peak',       x: 3050, y: 420,  r: 300, solid: 120 },
  { id: 'shrine',     name: 'Sky Shrine',       kind: 'shrine',     x: 1720, y: 330,  r: 240, solid: 58 },
  { id: 'desert',     name: 'Amber Dunes',      kind: 'dunes',      x: 2720, y: 1960, r: 380, solid: 0 },
  { id: 'lake',       name: 'Mirror Lake',      kind: 'lake',       x: 1750, y: 1980, r: 340, solid: 0 },
  { id: 'cave',       name: 'Crystal Hollow',   kind: 'cave',       x: 2050, y: 1020, r: 220, solid: 66 },
];

export function landmarkById(id) {
  return LANDMARKS.find((place) => place.id === id);
}

// The Ember Road and its branches, as polylines of world points. The route
// the courier actually travels: town to mill to shrine, town to harbor to
// lighthouse, and the long east road past the hollow to the ruins and dunes.
export const ROADS = [
  [[820, 1280], [1050, 1120], [1260, 920], [1420, 800]],
  [[1420, 760], [1560, 560], [1680, 420], [1720, 360]],
  [[820, 1320], [900, 1600], [1020, 1860], [1180, 2020]],
  [[1180, 2050], [920, 2140], [640, 2170], [570, 2180]],
  [[820, 1240], [1250, 1180], [1700, 1100], [2050, 1040], [2280, 1520]],
  [[2280, 1580], [2520, 1780], [2720, 1940]],
  [[2050, 1020], [2350, 820], [2620, 650]],
  [[2620, 620], [2860, 520], [3030, 450]],
  [[620, 620], [700, 950], [800, 1240]],
  [[1180, 2050], [1480, 2000], [1720, 1985], [2050, 1900], [2400, 1820]],
];

// The river that feeds Mirror Lake, drawn under the bridges on the roads.
export const RIVER = [
  [1980, 60], [1900, 420], [1980, 820], [1860, 1240],
  [1900, 1620], [1780, 1920], [1750, 1980],
];

export const LAKE = { x: 1750, y: 2050, rx: 430, ry: 265 };

// Houses of Emberwick and the harbor cottages: position, size, roof colour.
export const HOUSES = [
  { x: 660, y: 1160, w: 150, h: 104, roof: '#c9503c', wall: '#f6e3c2' },
  { x: 860, y: 1120, w: 168, h: 116, roof: '#1f7a72', wall: '#fdf0d5' },
  { x: 1030, y: 1190, w: 140, h: 100, roof: '#e08a2e', wall: '#f6e3c2' },
  { x: 640, y: 1380, w: 156, h: 108, roof: '#7a4a8c', wall: '#f3e6cf' },
  { x: 990, y: 1400, w: 172, h: 118, roof: '#c9503c', wall: '#fdf0d5' },
  { x: 820, y: 1500, w: 146, h: 102, roof: '#2e6f9e', wall: '#f6e3c2' },
  { x: 1090, y: 2050, w: 138, h: 98, roof: '#1f7a72', wall: '#fdf0d5' },
  { x: 1280, y: 1990, w: 152, h: 106, roof: '#e08a2e', wall: '#f6e3c2' },
  { x: 1200, y: 2180, w: 144, h: 100, roof: '#c9503c', wall: '#f3e6cf' },
];

// Biome tint at a world point, as an [r, g, b] triple. Meadows in the west,
// pine shade in the north-west, amber sand in the south-east, pale ash and
// snow toward Emberpeak, with noise so no border is a straight line.
export function groundColor(x, y) {
  const n = noise2(x, y, 260);
  const m = noise2(x + 900, y + 400, 90);
  let r = 106 + n * 34 + m * 14;   // meadow green
  let g = 168 + n * 30 + m * 12;
  let b = 84 + n * 22;
  const forest = clamp((760 - distance(x, y, 620, 520)) / 420, 0, 1);
  r = r * (1 - forest) + 62 * forest;
  g = g * (1 - forest) + 122 * forest;
  b = b * (1 - forest) + 70 * forest;
  const sand = clamp((distance(x, y, 820, 1280) - 1250) / 700, 0, 1)
    * clamp((y - 1150) / 600, 0, 1);
  r = r * (1 - sand) + (232 + m * 16) * sand;
  g = g * (1 - sand) + (190 + m * 12) * sand;
  b = b * (1 - sand) + (118 + m * 10) * sand;
  const ash = clamp((820 - distance(x, y, 3050, 420)) / 520, 0, 1);
  r = r * (1 - ash) + (196 + m * 20) * ash;
  g = g * (1 - ash) + (188 + m * 18) * ash;
  b = b * (1 - ash) + (198 + m * 20) * ash;
  const shore = clamp((Math.hypot((x - LAKE.x) / (LAKE.rx + 90), (y - LAKE.y) / (LAKE.ry + 70)) - 1) * -2.2, 0, 1);
  r = r * (1 - shore * 0.7) + 238 * shore * 0.7;
  g = g * (1 - shore * 0.7) + 214 * shore * 0.7;
  b = b * (1 - shore * 0.7) + 160 * shore * 0.7;
  return [r | 0, g | 0, b | 0];
}

export function isWater(x, y) {
  const inLake = Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry) < 0.96;
  if (inLake) return true;
  if (y > 2320) return true; // the southern sea below the harbor shore
  for (let i = 0; i < RIVER.length - 1; i++) {
    if (segmentDistance(x, y, RIVER[i], RIVER[i + 1]) < 46) return true;
  }
  return false;
}

export function segmentDistance(px, py, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / len2, 0, 1);
  return distance(px, py, a[0] + dx * t, a[1] + dy * t);
}

export function nearRoad(x, y, within) {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      if (segmentDistance(x, y, road[i], road[i + 1]) < within) return true;
    }
  }
  return false;
}

// Scattered dressing: trees, pines, rocks, flowers, cacti, crystals, lamps
// and fences. Deterministic, kept off roads, water and doorsteps.
export function scatterProps() {
  const rng = makeRng(20261224);
  const props = [];
  const blocked = (x, y) =>
    isWater(x, y) || nearRoad(x, y, 74)
    || HOUSES.some((h) => Math.abs(x - h.x) < h.w * 0.85 && Math.abs(y - h.y) < h.h)
    || LANDMARKS.some((l) => distance(x, y, l.x, l.y) < Math.max(l.solid + 90, 175))
    || distance(x, y, 820, 1300) < 300;
  let guard = 0;
  while (props.length < 820 && guard++ < 30000) {
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 200);
    if (blocked(x, y)) continue;
    const roll = rng();
    const inForest = distance(x, y, 620, 520) < 640;
    const inDesert = x > 2380 && y > 1620;
    const nearPeak = distance(x, y, 3050, 420) < 620;
    let kind = 'tree';
    if (inForest || nearPeak) kind = roll < 0.82 ? 'pine' : 'rock';
    else if (inDesert) kind = roll < 0.4 ? 'cactus' : roll < 0.72 ? 'rock' : 'tuft';
    else if (roll < 0.52) kind = 'tree';
    else if (roll < 0.66) kind = 'flowers';
    else if (roll < 0.8) kind = 'tuft';
    else if (roll < 0.92) kind = 'rock';
    else kind = 'bush';
    props.push({ kind, x, y, s: 0.75 + rng() * 0.7, seed: rng() * 1000, hue: rng() });
  }
  // Hand-placed dressing that tells the story: town lamps, harbor crates,
  // shrine braziers, ruin pillars, crystal clusters at the hollow.
  for (const [x, y] of [[740, 1240], [920, 1240], [740, 1440], [920, 1440], [830, 1340],
    [1140, 2100], [1240, 2100], [640, 2150], [1420, 880], [1720, 460]]) {
    props.push({ kind: 'lamp', x, y, s: 1, seed: x, hue: 0.5 });
  }
  for (const [x, y] of [[1050, 2140], [1120, 2160], [1330, 2080], [1010, 2090]]) {
    props.push({ kind: 'crate', x, y, s: 1, seed: y, hue: 0.3 });
  }
  for (const [x, y] of [[1640, 400], [1800, 400], [1640, 260], [1800, 260]]) {
    props.push({ kind: 'brazier', x, y, s: 1, seed: x + y, hue: 0.8 });
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    props.push({ kind: 'pillar', x: 2280 + Math.cos(a) * 210, y: 1580 + Math.sin(a) * 160, s: 0.7 + (i % 3) * 0.25, seed: i * 7, hue: 0.2 });
  }
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const d = 90 + rng() * 190;
    props.push({ kind: 'crystal', x: 2050 + Math.cos(a) * d, y: 1020 + Math.sin(a) * d * 0.8, s: 0.7 + rng(), seed: i * 13, hue: rng() });
  }
  props.sort((a, b) => a.y - b.y);
  return props;
}

// Collision circles the courier and the cart cannot pass through.
export function buildColliders(props) {
  const circles = [];
  for (const house of HOUSES) circles.push({ x: house.x, y: house.y + 8, r: house.w * 0.42 });
  for (const place of LANDMARKS) {
    if (place.solid) circles.push({ x: place.x, y: place.y, r: place.solid });
  }
  for (const prop of props) {
    if (prop.kind === 'tree' || prop.kind === 'pine') circles.push({ x: prop.x, y: prop.y, r: 15 * prop.s });
    if (prop.kind === 'rock' && prop.s > 1.05) circles.push({ x: prop.x, y: prop.y, r: 20 * prop.s });
    if (prop.kind === 'pillar') circles.push({ x: prop.x, y: prop.y, r: 22 });
  }
  return circles;
}

// Paint the whole ground once onto an offscreen canvas at half scale:
// biome tint, painterly dabs, the river and lake, roads with wheel ruts,
// bridges, the town plaza and the southern sea.
export function paintTerrain() {
  const scale = 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width * scale;
  canvas.height = WORLD.height * scale;
  const ctx = canvas.getContext('2d');
  const cell = 34;
  for (let y = 0; y < WORLD.height; y += cell) {
    for (let x = 0; x < WORLD.width; x += cell) {
      const [r, g, b] = groundColor(x + cell / 2, y + cell / 2);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x * scale - 1, y * scale - 1, cell * scale + 2, cell * scale + 2);
    }
  }
  const rng = makeRng(777);
  for (let i = 0; i < 5200; i++) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    const [r, g, b] = groundColor(x, y);
    const lift = rng() > 0.5 ? 16 : -14;
    ctx.fillStyle = `rgba(${r + lift},${g + lift},${b + lift},0.35)`;
    ctx.beginPath();
    ctx.ellipse(x * scale, y * scale, (14 + rng() * 42) * scale, (8 + rng() * 20) * scale, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Southern sea with a foam edge.
  const sea = ctx.createLinearGradient(0, 2280 * scale, 0, WORLD.height * scale);
  sea.addColorStop(0, '#3d9db8');
  sea.addColorStop(1, '#1d5f86');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 2312 * scale, WORLD.width * scale, WORLD.height * scale);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.width; x += 60) {
    const y = 2312 + Math.sin(x / 140) * 12;
    if (x === 0) ctx.moveTo(x * scale, y * scale); else ctx.lineTo(x * scale, y * scale);
  }
  ctx.stroke();
  // River and lake.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#57b6cf';
  ctx.lineWidth = 92 * scale;
  ctx.beginPath();
  RIVER.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale)));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,240,250,0.55)';
  ctx.lineWidth = 40 * scale;
  ctx.stroke();
  const lakeGrad = ctx.createRadialGradient(LAKE.x * scale, LAKE.y * scale, 40, LAKE.x * scale, LAKE.y * scale, LAKE.rx * scale);
  lakeGrad.addColorStop(0, '#7fd4e6');
  lakeGrad.addColorStop(0.75, '#43a8c4');
  lakeGrad.addColorStop(1, '#2f86a8');
  ctx.fillStyle = lakeGrad;
  ctx.beginPath();
  ctx.ellipse(LAKE.x * scale, LAKE.y * scale, LAKE.rx * scale, LAKE.ry * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4 * scale;
  for (let i = 0; i < 26; i++) {
    const x = LAKE.x + (rng() - 0.5) * LAKE.rx * 1.5;
    const y = LAKE.y + (rng() - 0.5) * LAKE.ry * 1.4;
    ctx.beginPath();
    ctx.moveTo(x * scale, y * scale);
    ctx.lineTo((x + 34 + rng() * 50) * scale, y * scale);
    ctx.stroke();
  }
  // Roads: pale packed earth, darker ruts, stone edges.
  for (const road of ROADS) {
    for (const [width, style] of [[64, '#c9a06b'], [52, '#dec08a'], [44, '#e8cf9c']]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width * scale;
      ctx.beginPath();
      road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale)));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(146,104,58,0.5)';
    ctx.lineWidth = 5 * scale;
    ctx.setLineDash([16 * scale, 22 * scale]);
    ctx.beginPath();
    road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Bridges where the east and lake roads cross the river.
  for (const [x, y, angle] of [[1875, 1085, -0.12], [1810, 1975, 0.05]]) {
    ctx.save();
    ctx.translate(x * scale, y * scale);
    ctx.rotate(angle);
    ctx.fillStyle = '#9a6a3f';
    ctx.fillRect(-95 * scale, -34 * scale, 190 * scale, 68 * scale);
    ctx.fillStyle = '#b07f4c';
    for (let i = -4; i <= 4; i++) ctx.fillRect(i * 21 * scale - 8 * scale, -34 * scale, 16 * scale, 68 * scale);
    ctx.fillStyle = '#7c5327';
    ctx.fillRect(-95 * scale, -40 * scale, 190 * scale, 9 * scale);
    ctx.fillRect(-95 * scale, 31 * scale, 190 * scale, 9 * scale);
    ctx.restore();
  }
  // Town plaza and harbor dock.
  ctx.fillStyle = '#e6cf9f';
  ctx.beginPath();
  ctx.ellipse(820 * scale, 1300 * scale, 240 * scale, 175 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,116,64,0.55)';
  ctx.lineWidth = 4 * scale;
  for (const r of [70, 130, 190]) {
    ctx.beginPath();
    ctx.ellipse(820 * scale, 1300 * scale, r * scale, r * 0.73 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5f36';
  ctx.fillRect(1080 * scale, 2260 * scale, 260 * scale, 90 * scale);
  ctx.fillStyle = '#a37444';
  for (let i = 0; i < 12; i++) ctx.fillRect((1088 + i * 21) * scale, 2260 * scale, 13 * scale, 90 * scale);
  return canvas;
}
