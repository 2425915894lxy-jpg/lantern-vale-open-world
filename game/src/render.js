// Drawing the vale: oblique projection, painterly props and landmarks,
// the courier, the sail-cart, townsfolk, sprites and wildlife. This module
// never changes game state; it reads the state main.js hands it each frame.

import { WORLD, COLORS } from './config.js';
import { LANDMARKS, HOUSES } from './world.js';
import { clamp } from './random.js';

// World point -> screen point for the current camera.
export function projector(state, width, height) {
  const { camX, camY, zoom } = state.camera;
  return {
    x: (wx) => width / 2 + (wx - camX) * zoom,
    y: (wy) => height / 2 + (wy - camY) * WORLD.ySquash * zoom,
    s: zoom,
  };
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundedRect(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function drawScene(ctx, state, width, height) {
  const view = projector(state, width, height);
  drawBackdrop(ctx, state, width, height);
  // Painted ground.
  const groundW = WORLD.width * view.s;
  const groundH = WORLD.height * WORLD.ySquash * view.s;
  ctx.drawImage(state.terrain, view.x(0), view.y(0), groundW, groundH);
  drawPickups(ctx, state, view);
  // Everything upright, sorted by ground depth so nearer things overlap.
  const drawables = [];
  const margin = 260;
  const left = state.camera.camX - width / view.s / 2 - margin;
  const right = state.camera.camX + width / view.s / 2 + margin;
  const top = state.camera.camY - height / (WORLD.ySquash * view.s) / 2 - margin;
  const bottom = state.camera.camY + height / (WORLD.ySquash * view.s) / 2 + margin;
  const visible = (x, y) => x > left && x < right && y > top && y < bottom;
  for (const prop of state.props) {
    if (visible(prop.x, prop.y)) drawables.push({ y: prop.y, draw: () => drawProp(ctx, state, view, prop) });
  }
  for (const house of HOUSES) {
    if (visible(house.x, house.y)) drawables.push({ y: house.y + 30, draw: () => drawHouse(ctx, state, view, house) });
  }
  for (const place of LANDMARKS) {
    if (visible(place.x, place.y)) {
      drawables.push({ y: place.y + 24, draw: () => drawLandmark(ctx, state, view, place) });
    }
  }
  for (const npc of state.npcs) {
    if (visible(npc.x, npc.y)) drawables.push({ y: npc.y, draw: () => drawNpc(ctx, state, view, npc) });
  }
  for (const animal of state.animals) {
    if (visible(animal.x, animal.y)) drawables.push({ y: animal.y, draw: () => drawAnimal(ctx, state, view, animal) });
  }
  for (const sprite of state.sprites) {
    if (sprite.alive && visible(sprite.x, sprite.y)) {
      drawables.push({ y: sprite.y, draw: () => drawSprite(ctx, state, view, sprite) });
    }
  }
  drawables.push({ y: state.cart.y, draw: () => drawCart(ctx, state, view) });
  if (!state.player.mounted) {
    drawables.push({ y: state.player.y, draw: () => drawCourier(ctx, state, view, state.player.x, state.player.y, false) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();
  drawObjectiveRoute(ctx, state, view);
  drawBirds(ctx, state, view, width);
  drawParticles(ctx, state, view);
  drawFloatingTexts(ctx, state, view);
  drawLightAndWeather(ctx, state, view, width, height);
  drawLandmarkLabels(ctx, state, view);
  drawObjectiveMarker(ctx, state, view, width, height);
}

// Sky, sea and a far ridge behind the painted ground, so the world rim
// reads as a horizon rather than the edge of a board.
function drawBackdrop(ctx, state, width, height) {
  const day = state.daylight;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, day > 0.5 ? '#7ec8e3' : day > 0.25 ? '#e8a06a' : '#232a4d');
  grad.addColorStop(0.55, day > 0.5 ? '#bfe3d8' : day > 0.25 ? '#d98a63' : '#2c3358');
  grad.addColorStop(1, day > 0.4 ? '#2f86a8' : '#1d3550');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Parallax ridge along the northern horizon.
  const horizonY = height * 0.16 - (state.camera.camY - 700) * 0.05;
  if (horizonY > -160) {
    ctx.fillStyle = day > 0.4 ? 'rgba(90,120,150,0.55)' : 'rgba(30,38,70,0.8)';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 90);
    for (let x = 0; x <= width; x += 40) {
      const peak = Math.sin((x + state.camera.camX * 0.35) / 190) * 46
        + Math.sin((x + state.camera.camX * 0.35) / 67) * 18;
      ctx.lineTo(x, horizonY + 30 - Math.abs(peak));
    }
    ctx.lineTo(width, horizonY + 90);
    ctx.closePath();
    ctx.fill();
    // Sun or moon riding the ridge.
    const sunX = width * (0.18 + state.dayPhase * 0.64);
    const sunY = horizonY - 30 - Math.sin(state.dayPhase * Math.PI) * 60;
    ellipse(ctx, sunX, sunY, 30, 30, day > 0.3 ? 'rgba(255,214,110,0.95)' : 'rgba(235,240,255,0.95)');
    ellipse(ctx, sunX, sunY, 52, 52, day > 0.3 ? 'rgba(255,214,110,0.25)' : 'rgba(200,215,255,0.18)');
  }
}

// The dotted courier route from the player to the current objective.
function drawObjectiveRoute(ctx, state, view) {
  const target = state.objective;
  if (!target || state.screen !== 'play') return;
  const from = state.player.mounted ? state.cart : state.player;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,200,87,0.9)';
  ctx.lineWidth = Math.max(3, 5 * view.s);
  ctx.setLineDash([2, 16 * view.s]);
  ctx.lineCap = 'round';
  ctx.lineDashOffset = -state.time * 46;
  ctx.beginPath();
  ctx.moveTo(view.x(from.x), view.y(from.y));
  const midX = (from.x + target.x) / 2;
  const midY = Math.min(from.y, target.y) - 90;
  ctx.quadraticCurveTo(view.x(midX), view.y(midY), view.x(target.x), view.y(target.y));
  ctx.stroke();
  ctx.restore();
}

function drawObjectiveMarker(ctx, state, view, width, height) {
  const target = state.objective;
  if (!target || state.screen !== 'play') return;
  let sx = view.x(target.x);
  let sy = view.y(target.y) - 96 * view.s + Math.sin(state.time * 3.2) * 8;
  const onScreen = sx > 40 && sx < width - 40 && sy > 40 && sy < height - 40;
  if (!onScreen) {
    sx = clamp(sx, 56, width - 56);
    sy = clamp(sy, 96, height - 90);
  }
  // Light beam down to the goal when it is in view.
  if (onScreen) {
    const beam = ctx.createLinearGradient(0, sy, 0, view.y(target.y));
    beam.addColorStop(0, 'rgba(255,200,87,0.5)');
    beam.addColorStop(1, 'rgba(255,200,87,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(sx - 7 * view.s, sy, 14 * view.s, view.y(target.y) - sy);
    ellipse(ctx, view.x(target.x), view.y(target.y), 34 * view.s, 13 * view.s, 'rgba(255,200,87,0.35)');
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.PI / 4);
  const r = 15;
  roundedRect(ctx, -r, -r, r * 2, r * 2, 5, COLORS.gold);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-r, -r, r * 2, r * 2, 5);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', sx, sy + 6);
  const dist = Math.round(Math.hypot(target.x - state.player.x, target.y - state.player.y) / 10);
  ctx.font = 'bold 14px system-ui, sans-serif';
  const label = `${dist} m`;
  const w = ctx.measureText(label).width + 18;
  roundedRect(ctx, sx - w / 2, sy + 24, w, 24, 12, 'rgba(43,33,53,0.78)');
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(label, sx, sy + 41);
}

function drawPickups(ctx, state, view) {
  for (const pickup of state.pickups) {
    if (pickup.taken) continue;
    const sx = view.x(pickup.x);
    const sy = view.y(pickup.y) + Math.sin(state.time * 2.6 + pickup.x) * 5 * view.s;
    const s = view.s;
    if (pickup.kind === 'shard') {
      ellipse(ctx, sx, view.y(pickup.y) + 12 * s, 22 * s, 8 * s, 'rgba(31,122,114,0.35)');
      ctx.save();
      ctx.translate(sx, sy - 16 * s);
      ctx.rotate(Math.sin(state.time * 1.8 + pickup.y) * 0.35);
      ctx.fillStyle = '#37d0c0';
      ctx.beginPath();
      ctx.moveTo(0, -26 * s);
      ctx.lineTo(13 * s, 0);
      ctx.lineTo(0, 26 * s);
      ctx.lineTo(-13 * s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(0, -26 * s);
      ctx.lineTo(7 * s, -2 * s);
      ctx.lineTo(0, 8 * s);
      ctx.lineTo(-7 * s, -2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (pickup.kind === 'postcard') {
      ctx.save();
      ctx.translate(sx, sy - 14 * s);
      ctx.rotate(-0.14);
      roundedRect(ctx, -24 * s, -16 * s, 48 * s, 32 * s, 4 * s, '#fff8e8');
      ctx.fillStyle = '#7ec8e3';
      ctx.fillRect(-19 * s, -11 * s, 38 * s, 15 * s);
      ctx.fillStyle = '#5da85f';
      ctx.beginPath();
      ctx.moveTo(-19 * s, 4 * s);
      ctx.lineTo(-4 * s, -8 * s);
      ctx.lineTo(8 * s, 4 * s);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, 12 * s, -6 * s, 5 * s, 5 * s, COLORS.gold);
      ctx.restore();
    } else if (pickup.kind === 'heart') {
      const pulse = 1 + Math.sin(state.time * 4) * 0.1;
      ellipse(ctx, sx, sy - 30 * s, 58 * s * pulse, 58 * s * pulse, 'rgba(255,170,60,0.28)');
      drawLantern(ctx, sx, sy - 30 * s, 1.7 * s, state.time);
    } else if (pickup.kind === 'coin' || pickup.kind === 'tonic') {
      ellipse(ctx, sx, sy - 10 * s, 11 * s, 11 * s, pickup.kind === 'coin' ? COLORS.gold : '#e4572e');
      ctx.strokeStyle = 'rgba(43,33,53,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy - 10 * s, 11 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.ink;
      ctx.font = `bold ${13 * s}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(pickup.kind === 'coin' ? 'c' : '+', sx, sy - 5 * s);
    }
  }
}

export function drawLantern(ctx, x, y, s, time) {
  const flicker = 0.92 + Math.sin(time * 11 + x) * 0.08;
  ellipse(ctx, x, y, 30 * s * flicker, 30 * s * flicker, 'rgba(255,190,80,0.30)');
  ctx.strokeStyle = '#5c4033';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.arc(x, y - 13 * s, 8 * s, Math.PI, 0);
  ctx.stroke();
  roundedRect(ctx, x - 11 * s, y - 14 * s, 22 * s, 30 * s, 5 * s, '#6b4a2f');
  roundedRect(ctx, x - 7 * s, y - 9 * s, 14 * s, 20 * s, 4 * s, '#ffd98a');
  ellipse(ctx, x, y + 1 * s, 4.5 * s, 7 * s * flicker, '#ff9a3d');
}

function drawProp(ctx, state, view, prop) {
  const sx = view.x(prop.x);
  const sy = view.y(prop.y);
  const s = view.s * prop.s;
  const sway = Math.sin(state.time * 1.3 + prop.seed) * 2.2;
  switch (prop.kind) {
    case 'tree': {
      ellipse(ctx, sx, sy + 4 * s, 34 * s, 11 * s, 'rgba(40,70,40,0.30)');
      ctx.fillStyle = '#7c5327';
      ctx.fillRect(sx - 6 * s, sy - 44 * s, 12 * s, 48 * s);
      const greens = ['#3e7d44', '#4c9450', '#63b25e'];
      const blobs = [[0, -84, 38], [-28, -60, 28], [28, -62, 30], [0, -52, 33]];
      blobs.forEach(([dx, dy, r], i) => {
        ellipse(ctx, sx + (dx + sway * (i === 0 ? 1 : 0.4)) * s, sy + dy * s, r * s, r * 0.88 * s, greens[i % 3]);
      });
      ctx.fillStyle = prop.hue > 0.6 ? '#e4572e' : '#ffc857';
      for (let i = 0; i < 6; i++) {
        const a = prop.seed + i * 1.7;
        ellipse(ctx, sx + Math.cos(a) * 34 * s, sy - 76 * s + Math.sin(a) * 24 * s, 4.5 * s, 4.5 * s, ctx.fillStyle);
      }
      break;
    }
    case 'pine': {
      ellipse(ctx, sx, sy + 4 * s, 28 * s, 9 * s, 'rgba(30,60,45,0.32)');
      ctx.fillStyle = '#5c4033';
      ctx.fillRect(sx - 5 * s, sy - 30 * s, 10 * s, 34 * s);
      const tiers = [[52, -26], [42, -58], [30, -90], [17, -118]];
      tiers.forEach(([w, dy], i) => {
        ctx.fillStyle = ['#2c5f4a', '#35705a', '#3f8266', '#4c9473'][i];
        ctx.beginPath();
        ctx.moveTo(sx - w * s, sy + dy * s);
        ctx.lineTo(sx + sway * s, sy + (dy - 46) * s);
        ctx.lineTo(sx + w * s, sy + dy * s);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }
    case 'rock': {
      ellipse(ctx, sx, sy + 3 * s, 30 * s, 10 * s, 'rgba(60,60,70,0.28)');
      ctx.fillStyle = '#8d93a3';
      ctx.beginPath();
      ctx.moveTo(sx - 30 * s, sy);
      ctx.lineTo(sx - 16 * s, sy - 30 * s);
      ctx.lineTo(sx + 8 * s, sy - 40 * s);
      ctx.lineTo(sx + 30 * s, sy - 14 * s);
      ctx.lineTo(sx + 26 * s, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab0c0';
      ctx.beginPath();
      ctx.moveTo(sx - 16 * s, sy - 30 * s);
      ctx.lineTo(sx + 8 * s, sy - 40 * s);
      ctx.lineTo(sx + 12 * s, sy - 12 * s);
      ctx.lineTo(sx - 6 * s, sy - 8 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'flowers': {
      const petals = ['#ff8fab', '#ffc857', '#ffffff', '#c39bd3'];
      for (let i = 0; i < 9; i++) {
        const a = prop.seed + i * 2.4;
        const fx = sx + Math.cos(a) * 26 * s;
        const fy = sy + Math.sin(a) * 10 * s;
        ctx.strokeStyle = '#3e7d44';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + sway * 0.4 * s, fy - 12 * s);
        ctx.stroke();
        ellipse(ctx, fx + sway * 0.4 * s, fy - 14 * s, 5 * s, 5 * s, petals[i % 4]);
      }
      break;
    }
    case 'tuft': {
      ctx.strokeStyle = '#5da85f';
      ctx.lineWidth = 3 * s;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(sx + i * 6 * s, sy);
        ctx.quadraticCurveTo(sx + (i * 8 + sway) * s, sy - 16 * s, sx + (i * 11 + sway * 1.6) * s, sy - 26 * s);
        ctx.stroke();
      }
      break;
    }
    case 'bush': {
      ellipse(ctx, sx, sy + 2 * s, 30 * s, 9 * s, 'rgba(40,70,40,0.3)');
      ellipse(ctx, sx - 16 * s, sy - 16 * s, 22 * s, 18 * s, '#4c9450');
      ellipse(ctx, sx + 16 * s, sy - 18 * s, 24 * s, 20 * s, '#3e7d44');
      ellipse(ctx, sx, sy - 30 * s, 24 * s, 20 * s, '#63b25e');
      ctx.fillStyle = '#c9503c';
      for (let i = 0; i < 7; i++) {
        const a = prop.seed + i * 1.9;
        ellipse(ctx, sx + Math.cos(a) * 24 * s, sy - 24 * s + Math.sin(a) * 13 * s, 3.6 * s, 3.6 * s, '#c9503c');
      }
      break;
    }
    case 'cactus': {
      ellipse(ctx, sx, sy + 3 * s, 22 * s, 8 * s, 'rgba(120,90,40,0.3)');
      ctx.fillStyle = '#3f8266';
      roundedRect(ctx, sx - 10 * s, sy - 74 * s, 20 * s, 76 * s, 10 * s, '#3f8266');
      roundedRect(ctx, sx - 30 * s, sy - 52 * s, 13 * s, 34 * s, 7 * s, '#35705a');
      roundedRect(ctx, sx + 17 * s, sy - 62 * s, 13 * s, 40 * s, 7 * s, '#35705a');
      ellipse(ctx, sx, sy - 78 * s, 7 * s, 7 * s, '#ff8fab');
      break;
    }
    case 'crystal': {
      const glow = 0.5 + Math.sin(state.time * 2 + prop.seed) * 0.2;
      ellipse(ctx, sx, sy - 18 * s, 34 * s, 34 * s, `rgba(120,220,255,${0.16 * glow + 0.08})`);
      const shards = [[0, -64, 15], [-20, -42, 11], [20, -48, 12]];
      for (const [dx, dy, w] of shards) {
        ctx.fillStyle = prop.hue > 0.5 ? '#7fd4e6' : '#c39bd3';
        ctx.beginPath();
        ctx.moveTo(sx + (dx - w) * s, sy);
        ctx.lineTo(sx + dx * s, sy + dy * s);
        ctx.lineTo(sx + (dx + w) * s, sy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(sx + dx * s, sy + dy * s);
        ctx.lineTo(sx + (dx + w * 0.45) * s, sy);
        ctx.lineTo(sx + dx * s, sy);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'lamp': {
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(sx - 3 * s, sy - 74 * s, 6 * s, 76 * s);
      ctx.beginPath();
      ctx.arc(sx + 12 * s, sy - 76 * s, 13 * s, Math.PI, Math.PI * 1.9);
      ctx.strokeStyle = '#4a3b2c';
      ctx.lineWidth = 5 * s;
      ctx.stroke();
      drawLantern(ctx, sx + 22 * s, sy - 62 * s, 0.95 * s, state.time + prop.seed);
      break;
    }
    case 'crate': {
      roundedRect(ctx, sx - 26 * s, sy - 44 * s, 52 * s, 46 * s, 4 * s, '#b07f4c');
      ctx.strokeStyle = '#7c5327';
      ctx.lineWidth = 4 * s;
      ctx.strokeRect(sx - 26 * s, sy - 44 * s, 52 * s, 46 * s);
      ctx.beginPath();
      ctx.moveTo(sx - 26 * s, sy - 44 * s);
      ctx.lineTo(sx + 26 * s, sy + 2 * s);
      ctx.moveTo(sx + 26 * s, sy - 44 * s);
      ctx.lineTo(sx - 26 * s, sy + 2 * s);
      ctx.stroke();
      break;
    }
    case 'brazier': {
      ctx.fillStyle = '#5c4033';
      ctx.beginPath();
      ctx.moveTo(sx - 22 * s, sy - 34 * s);
      ctx.lineTo(sx + 22 * s, sy - 34 * s);
      ctx.lineTo(sx + 10 * s, sy - 8 * s);
      ctx.lineTo(sx - 10 * s, sy - 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(sx - 4 * s, sy - 10 * s, 8 * s, 12 * s);
      const flame = 1 + Math.sin(state.time * 9 + prop.seed) * 0.16;
      ellipse(ctx, sx, sy - 52 * s, 30 * s, 30 * s, 'rgba(255,160,60,0.25)');
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.moveTo(sx - 13 * s, sy - 34 * s);
      ctx.quadraticCurveTo(sx - 6 * s, sy - 66 * s * flame, sx, sy - 78 * s * flame);
      ctx.quadraticCurveTo(sx + 8 * s, sy - 60 * s * flame, sx + 13 * s, sy - 34 * s);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, sx, sy - 44 * s, 6 * s, 10 * s * flame, '#ffd98a');
      break;
    }
    case 'pillar': {
      ellipse(ctx, sx, sy + 3 * s, 26 * s, 9 * s, 'rgba(80,75,90,0.3)');
      const h = 120 * s;
      ctx.fillStyle = '#cfc8b8';
      ctx.fillRect(sx - 15 * s, sy - h, 30 * s, h);
      ctx.fillStyle = '#b8b09c';
      ctx.fillRect(sx + 4 * s, sy - h, 11 * s, h);
      ctx.fillStyle = '#e3dcc9';
      ctx.fillRect(sx - 21 * s, sy - h - 12 * s, 42 * s, 14 * s);
      ctx.fillRect(sx - 21 * s, sy - 10 * s, 42 * s, 12 * s);
      ctx.strokeStyle = 'rgba(90,84,70,0.5)';
      ctx.lineWidth = 2 * s;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(sx - 15 * s, sy - h + i * h / 4);
        ctx.lineTo(sx + 15 * s, sy - h + i * h / 4);
        ctx.stroke();
      }
      break;
    }
    default:
      break;
  }
}

function drawHouse(ctx, state, view, house) {
  const sx = view.x(house.x);
  const sy = view.y(house.y);
  const s = view.s;
  const w = house.w * s;
  const wallH = house.h * 0.72 * s;
  ellipse(ctx, sx, sy + 26 * s, w * 0.58, 18 * s, 'rgba(60,50,40,0.28)');
  // Walls with timber framing.
  roundedRect(ctx, sx - w / 2, sy - wallH, w, wallH + 22 * s, 6 * s, house.wall);
  ctx.strokeStyle = 'rgba(124,83,39,0.65)';
  ctx.lineWidth = 5 * s;
  ctx.strokeRect(sx - w / 2, sy - wallH, w, wallH + 22 * s);
  ctx.beginPath();
  ctx.moveTo(sx - w / 2, sy - wallH * 0.45);
  ctx.lineTo(sx + w / 2, sy - wallH * 0.45);
  ctx.stroke();
  // Roof: a steep prism with a lighter sunlit face.
  const roofTop = sy - wallH - house.h * 0.62 * s;
  ctx.fillStyle = house.roof;
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.62, sy - wallH + 6 * s);
  ctx.lineTo(sx, roofTop);
  ctx.lineTo(sx + w * 0.62, sy - wallH + 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.62, sy - wallH + 6 * s);
  ctx.lineTo(sx, roofTop);
  ctx.lineTo(sx, sy - wallH + 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(43,33,53,0.35)';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.62, sy - wallH + 6 * s);
  ctx.lineTo(sx, roofTop);
  ctx.lineTo(sx + w * 0.62, sy - wallH + 6 * s);
  ctx.stroke();
  // Chimney with drifting smoke.
  const chimX = sx + w * 0.3;
  const chimY = roofTop + house.h * 0.3 * s;
  ctx.fillStyle = '#9a8d7d';
  ctx.fillRect(chimX - 9 * s, chimY - 26 * s, 18 * s, 30 * s);
  for (let i = 0; i < 3; i++) {
    const rise = ((state.time * 14 + i * 26 + house.x) % 78);
    ellipse(ctx, chimX + rise * 0.35 * s, chimY - 34 * s - rise * s,
      (7 + rise * 0.22) * s, (6 + rise * 0.18) * s, `rgba(255,255,255,${0.5 - rise / 170})`);
  }
  // Door and glowing windows.
  roundedRect(ctx, sx - 15 * s, sy - 34 * s, 30 * s, 56 * s, 12 * s, '#6b4a2f');
  ellipse(ctx, sx + 8 * s, sy - 6 * s, 3.5 * s, 3.5 * s, COLORS.gold);
  for (const dx of [-w * 0.32, w * 0.32]) {
    roundedRect(ctx, sx + dx - 15 * s, sy - wallH * 0.72, 30 * s, 34 * s, 5 * s,
      state.daylight < 0.55 ? '#ffd98a' : '#bfe3ef');
    ctx.strokeStyle = '#7c5327';
    ctx.lineWidth = 3.5 * s;
    ctx.strokeRect(sx + dx - 15 * s, sy - wallH * 0.72, 30 * s, 34 * s);
    ctx.beginPath();
    ctx.moveTo(sx + dx, sy - wallH * 0.72);
    ctx.lineTo(sx + dx, sy - wallH * 0.72 + 34 * s);
    ctx.stroke();
  }
}

function drawLandmark(ctx, state, view, place) {
  const sx = view.x(place.x);
  const sy = view.y(place.y);
  const s = view.s;
  const lit = state.beaconsLit.has(place.id);
  switch (place.kind) {
    case 'town': {
      // Fountain at the plaza heart.
      ellipse(ctx, sx, sy + 26 * s, 74 * s, 24 * s, 'rgba(60,50,40,0.25)');
      ellipse(ctx, sx, sy + 14 * s, 68 * s, 22 * s, '#a8b6c4');
      ellipse(ctx, sx, sy + 8 * s, 58 * s, 18 * s, '#57b6cf');
      ctx.fillStyle = '#8d9db0';
      ctx.fillRect(sx - 8 * s, sy - 52 * s, 16 * s, 58 * s);
      ellipse(ctx, sx, sy - 54 * s, 26 * s, 9 * s, '#a8b6c4');
      ctx.strokeStyle = 'rgba(190,240,250,0.85)';
      ctx.lineWidth = 4 * s;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy - 66 * s);
        ctx.quadraticCurveTo(sx + dir * 34 * s, sy - 44 * s, sx + dir * 48 * s, sy + 2 * s);
        ctx.stroke();
      }
      drawLantern(ctx, sx, sy - 84 * s, 1.05 * s, state.time);
      // Market stalls with striped awnings.
      for (const [dx, dy, c1] of [[-190, 60, '#c9503c'], [200, 40, '#1f7a72'], [-150, -70, '#e08a2e']]) {
        const mx = sx + dx * s;
        const my = sy + dy * s;
        roundedRect(ctx, mx - 52 * s, my - 30 * s, 104 * s, 44 * s, 5 * s, '#a37444');
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? '#fff3d6' : c1;
          ctx.beginPath();
          ctx.moveTo(mx - 62 * s + i * 21 * s, my - 30 * s);
          ctx.lineTo(mx - 40 * s + i * 21 * s, my - 66 * s);
          ctx.lineTo(mx - 19 * s + i * 21 * s, my - 66 * s);
          ctx.lineTo(mx - 41 * s + i * 21 * s, my - 30 * s);
          ctx.closePath();
          ctx.fill();
        }
        for (let i = 0; i < 5; i++) {
          ellipse(ctx, mx - 36 * s + i * 18 * s, my - 34 * s, 8 * s, 8 * s,
            ['#e4572e', '#ffc857', '#63b25e', '#c9503c', '#ff8fab'][i]);
        }
      }
      break;
    }
    case 'windmill': {
      ellipse(ctx, sx, sy + 30 * s, 86 * s, 24 * s, 'rgba(60,50,40,0.28)');
      ctx.fillStyle = '#f3e6cf';
      ctx.beginPath();
      ctx.moveTo(sx - 56 * s, sy + 26 * s);
      ctx.lineTo(sx - 34 * s, sy - 190 * s);
      ctx.lineTo(sx + 34 * s, sy - 190 * s);
      ctx.lineTo(sx + 56 * s, sy + 26 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(160,120,70,0.35)';
      ctx.beginPath();
      ctx.moveTo(sx + 10 * s, sy - 190 * s);
      ctx.lineTo(sx + 34 * s, sy - 190 * s);
      ctx.lineTo(sx + 56 * s, sy + 26 * s);
      ctx.lineTo(sx + 22 * s, sy + 26 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c9503c';
      ctx.beginPath();
      ctx.moveTo(sx - 48 * s, sy - 186 * s);
      ctx.lineTo(sx, sy - 258 * s);
      ctx.lineTo(sx + 48 * s, sy - 186 * s);
      ctx.closePath();
      ctx.fill();
      roundedRect(ctx, sx - 16 * s, sy - 52 * s, 32 * s, 78 * s, 13 * s, '#6b4a2f');
      roundedRect(ctx, sx - 13 * s, sy - 140 * s, 26 * s, 30 * s, 5 * s, state.daylight < 0.55 ? '#ffd98a' : '#bfe3ef');
      // Four lattice sails, turning slowly.
      ctx.save();
      ctx.translate(sx, sy - 205 * s);
      ctx.rotate(state.time * 0.35);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.strokeStyle = '#7c5327';
        ctx.lineWidth = 7 * s;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -148 * s);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,243,214,0.92)';
        ctx.beginPath();
        ctx.moveTo(4 * s, -34 * s);
        ctx.lineTo(44 * s, -52 * s);
        ctx.lineTo(44 * s, -140 * s);
        ctx.lineTo(4 * s, -146 * s);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(124,83,39,0.6)';
        ctx.lineWidth = 3 * s;
        ctx.stroke();
      }
      ctx.restore();
      ellipse(ctx, sx, sy - 205 * s, 13 * s, 13 * s, '#7c5327');
      break;
    }
    case 'lighthouse': {
      ellipse(ctx, sx, sy + 26 * s, 70 * s, 20 * s, 'rgba(60,50,40,0.28)');
      for (let i = 0; i < 5; i++) {
        const wBottom = (52 - i * 5) * s;
        const wTop = (52 - (i + 1) * 5) * s;
        const yBottom = sy + 22 * s - i * 52 * s;
        ctx.fillStyle = i % 2 ? '#fdf0d5' : '#c9503c';
        ctx.beginPath();
        ctx.moveTo(sx - wBottom, yBottom);
        ctx.lineTo(sx - wTop, yBottom - 52 * s);
        ctx.lineTo(sx + wTop, yBottom - 52 * s);
        ctx.lineTo(sx + wBottom, yBottom);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(sx - 34 * s, sy - 252 * s, 68 * s, 14 * s);
      roundedRect(ctx, sx - 24 * s, sy - 292 * s, 48 * s, 42 * s, 6 * s, lit || state.daylight < 0.4 ? '#ffd98a' : '#bfe3ef');
      ctx.fillStyle = '#2b2135';
      ctx.beginPath();
      ctx.moveTo(sx - 34 * s, sy - 290 * s);
      ctx.lineTo(sx, sy - 330 * s);
      ctx.lineTo(sx + 34 * s, sy - 290 * s);
      ctx.closePath();
      ctx.fill();
      if (lit) {
        const sweep = Math.sin(state.time * 0.6) * 0.7;
        ctx.save();
        ctx.translate(sx, sy - 270 * s);
        ctx.rotate(sweep);
        const beam = ctx.createLinearGradient(0, 0, 520 * s, 0);
        beam.addColorStop(0, 'rgba(255,220,140,0.55)');
        beam.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(520 * s, -70 * s);
        ctx.lineTo(520 * s, 70 * s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'tower': {
      ellipse(ctx, sx, sy + 26 * s, 76 * s, 22 * s, 'rgba(60,50,40,0.28)');
      ctx.fillStyle = '#9aa3b8';
      ctx.beginPath();
      ctx.moveTo(sx - 48 * s, sy + 24 * s);
      ctx.lineTo(sx - 38 * s, sy - 230 * s);
      ctx.lineTo(sx + 38 * s, sy - 230 * s);
      ctx.lineTo(sx + 48 * s, sy + 24 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,78,100,0.55)';
      ctx.lineWidth = 3 * s;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(sx - 46 * s + i * 1.6 * s, sy + 24 * s - i * 42 * s);
        ctx.lineTo(sx + 46 * s - i * 1.6 * s, sy + 24 * s - i * 42 * s);
        ctx.stroke();
      }
      for (const dy of [-80, -150, -205]) {
        roundedRect(ctx, sx - 11 * s, sy + dy * s, 22 * s, 30 * s, 10 * s,
          state.daylight < 0.55 ? '#ffd98a' : '#31405e');
      }
      ctx.fillStyle = '#7a4a8c';
      ctx.beginPath();
      ctx.arc(sx, sy - 232 * s, 52 * s, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(sx - 16 * s, sy - 252 * s, 26 * s, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Telescope poking from the dome slit, beacon brazier beside it.
      ctx.save();
      ctx.translate(sx + 26 * s, sy - 262 * s);
      ctx.rotate(-0.6);
      roundedRect(ctx, -8 * s, -58 * s, 16 * s, 62 * s, 6 * s, '#c9a227');
      ctx.restore();
      if (lit) drawLantern(ctx, sx, sy - 308 * s, 1.5 * s, state.time);
      else ellipse(ctx, sx, sy - 292 * s, 8 * s, 8 * s, '#c9a227');
      break;
    }
    case 'peak': {
      ellipse(ctx, sx, sy + 40 * s, 210 * s, 44 * s, 'rgba(70,64,80,0.30)');
      ctx.fillStyle = '#7d7f92';
      ctx.beginPath();
      ctx.moveTo(sx - 230 * s, sy + 36 * s);
      ctx.lineTo(sx - 60 * s, sy - 300 * s);
      ctx.lineTo(sx + 30 * s, sy - 390 * s);
      ctx.lineTo(sx + 150 * s, sy - 210 * s);
      ctx.lineTo(sx + 235 * s, sy + 36 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5f6178';
      ctx.beginPath();
      ctx.moveTo(sx + 30 * s, sy - 390 * s);
      ctx.lineTo(sx + 150 * s, sy - 210 * s);
      ctx.lineTo(sx + 235 * s, sy + 36 * s);
      ctx.lineTo(sx + 60 * s, sy + 36 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f4f6fb';
      ctx.beginPath();
      ctx.moveTo(sx - 28 * s, sy - 318 * s);
      ctx.lineTo(sx + 30 * s, sy - 390 * s);
      ctx.lineTo(sx + 86 * s, sy - 300 * s);
      ctx.lineTo(sx + 48 * s, sy - 322 * s);
      ctx.lineTo(sx + 16 * s, sy - 292 * s);
      ctx.lineTo(sx - 8 * s, sy - 330 * s);
      ctx.closePath();
      ctx.fill();
      // Ember veins glowing in the rock.
      ctx.strokeStyle = 'rgba(255,122,45,0.85)';
      ctx.lineWidth = 5 * s;
      ctx.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [[-40, -250, -90, -120], [70, -260, 110, -130], [10, -200, -20, -70]]) {
        ctx.beginPath();
        ctx.moveTo(sx + x1 * s, sy + y1 * s);
        ctx.quadraticCurveTo(sx + (x1 + x2) / 2 * s + 18 * s, sy + (y1 + y2) / 2 * s, sx + x2 * s, sy + y2 * s);
        ctx.stroke();
      }
      if (lit) {
        ellipse(ctx, sx + 30 * s, sy - 404 * s, 66 * s, 66 * s, 'rgba(255,170,60,0.30)');
        drawLantern(ctx, sx + 30 * s, sy - 404 * s, 1.6 * s, state.time);
      }
      break;
    }
    case 'shrine': {
      ellipse(ctx, sx, sy + 34 * s, 150 * s, 34 * s, 'rgba(60,50,40,0.26)');
      for (let i = 0; i < 3; i++) {
        roundedRect(ctx, sx - (150 - i * 34) * s, sy + (18 - i * 16) * s,
          (300 - i * 68) * s, 20 * s, 6 * s, ['#b8b09c', '#cfc8b8', '#e3dcc9'][i]);
      }
      for (const dx of [-104, 104]) {
        ctx.fillStyle = '#e3dcc9';
        ctx.fillRect(sx + (dx - 15) * s, sy - 196 * s, 30 * s, 190 * s);
        ctx.fillStyle = '#cfc8b8';
        ctx.fillRect(sx + (dx + 4) * s, sy - 196 * s, 11 * s, 190 * s);
        ctx.fillStyle = '#f0e9d8';
        ctx.fillRect(sx + (dx - 22) * s, sy - 212 * s, 44 * s, 18 * s);
      }
      ctx.fillStyle = '#1f7a72';
      ctx.beginPath();
      ctx.moveTo(sx - 150 * s, sy - 208 * s);
      ctx.quadraticCurveTo(sx, sy - 300 * s, sx + 150 * s, sy - 208 * s);
      ctx.lineTo(sx + 126 * s, sy - 208 * s);
      ctx.quadraticCurveTo(sx, sy - 272 * s, sx - 126 * s, sy - 208 * s);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, sx, sy - 262 * s, 17 * s, 17 * s, COLORS.gold);
      // Pedestal: empty until the Heart Lantern comes home.
      ctx.fillStyle = '#9aa3b8';
      ctx.fillRect(sx - 26 * s, sy - 74 * s, 52 * s, 66 * s);
      ctx.fillStyle = '#b8c2d4';
      ctx.fillRect(sx - 34 * s, sy - 88 * s, 68 * s, 16 * s);
      if (state.heartPlaced) {
        ellipse(ctx, sx, sy - 122 * s, 92 * s, 92 * s, 'rgba(255,190,80,0.32)');
        drawLantern(ctx, sx, sy - 122 * s, 2.1 * s, state.time);
      }
      break;
    }
    case 'ruins': {
      ellipse(ctx, sx, sy + 20 * s, 120 * s, 30 * s, 'rgba(80,75,90,0.28)');
      ctx.fillStyle = '#cfc8b8';
      ctx.beginPath();
      ctx.moveTo(sx - 66 * s, sy + 16 * s);
      ctx.lineTo(sx - 30 * s, sy - 96 * s);
      ctx.lineTo(sx + 38 * s, sy - 112 * s);
      ctx.lineTo(sx + 70 * s, sy + 16 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b8b09c';
      ctx.beginPath();
      ctx.moveTo(sx + 38 * s, sy - 112 * s);
      ctx.lineTo(sx + 70 * s, sy + 16 * s);
      ctx.lineTo(sx + 18 * s, sy + 16 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,138,61,0.9)';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.arc(sx, sy - 52 * s, 26 * s, 0, Math.PI * 2);
      ctx.stroke();
      ellipse(ctx, sx, sy - 52 * s, 7 * s, 7 * s, COLORS.ember);
      break;
    }
    case 'cave': {
      ellipse(ctx, sx, sy + 30 * s, 150 * s, 36 * s, 'rgba(60,55,70,0.32)');
      ctx.fillStyle = '#6e6a80';
      ctx.beginPath();
      ctx.moveTo(sx - 170 * s, sy + 30 * s);
      ctx.quadraticCurveTo(sx - 120 * s, sy - 190 * s, sx, sy - 215 * s);
      ctx.quadraticCurveTo(sx + 130 * s, sy - 195 * s, sx + 172 * s, sy + 30 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#57536a';
      ctx.beginPath();
      ctx.moveTo(sx + 30 * s, sy - 208 * s);
      ctx.quadraticCurveTo(sx + 130 * s, sy - 195 * s, sx + 172 * s, sy + 30 * s);
      ctx.lineTo(sx + 60 * s, sy + 30 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#191423';
      ctx.beginPath();
      ctx.moveTo(sx - 62 * s, sy + 28 * s);
      ctx.quadraticCurveTo(sx - 58 * s, sy - 110 * s, sx, sy - 128 * s);
      ctx.quadraticCurveTo(sx + 58 * s, sy - 110 * s, sx + 62 * s, sy + 28 * s);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, sx, sy - 40 * s, 40 * s, 52 * s, 'rgba(120,220,255,0.20)');
      break;
    }
    case 'harbor': {
      // Two fishing boats bobbing by the dock.
      for (const [dx, dy, hull, phase] of [[-60, 190, '#c9503c', 0], [150, 215, '#1f7a72', 2.1]]) {
        const bx = sx + dx * s;
        const by = sy + dy * s + Math.sin(state.time * 1.6 + phase) * 5 * s;
        ellipse(ctx, bx, by + 16 * s, 74 * s, 13 * s, 'rgba(20,70,100,0.35)');
        ctx.fillStyle = hull;
        ctx.beginPath();
        ctx.moveTo(bx - 72 * s, by - 8 * s);
        ctx.lineTo(bx + 72 * s, by - 8 * s);
        ctx.lineTo(bx + 44 * s, by + 22 * s);
        ctx.lineTo(bx - 44 * s, by + 22 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#7c5327';
        ctx.fillRect(bx - 4 * s, by - 108 * s, 8 * s, 102 * s);
        ctx.fillStyle = '#fff3d6';
        ctx.beginPath();
        ctx.moveTo(bx + 6 * s, by - 104 * s);
        ctx.quadraticCurveTo(bx + 52 * s, by - 62 * s, bx + 6 * s, by - 18 * s);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(124,83,39,0.7)';
        ctx.lineWidth = 3 * s;
        ctx.stroke();
      }
      break;
    }
    case 'forest': {
      // A carved signpost where the pine path begins.
      ctx.fillStyle = '#7c5327';
      ctx.fillRect(sx - 5 * s, sy - 86 * s, 10 * s, 90 * s);
      roundedRect(ctx, sx - 58 * s, sy - 96 * s, 116 * s, 30 * s, 6 * s, '#a37444');
      ctx.fillStyle = '#fff3d6';
      ctx.font = `bold ${17 * s}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Whisperpine', sx, sy - 75 * s);
      break;
    }
    case 'lake': {
      // A little jetty and a rowboat on Mirror Lake.
      const bx = sx - 210 * s;
      const by = sy + 60 * s + Math.sin(state.time * 1.4) * 4 * s;
      ctx.fillStyle = '#8a5f36';
      ctx.fillRect(sx - 330 * s, sy + 44 * s, 150 * s, 16 * s);
      ctx.fillStyle = '#2e6f9e';
      ctx.beginPath();
      ctx.moveTo(bx - 56 * s, by);
      ctx.lineTo(bx + 56 * s, by);
      ctx.lineTo(bx + 34 * s, by + 24 * s);
      ctx.lineTo(bx - 34 * s, by + 24 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7c5327';
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(bx + 10 * s, by - 4 * s);
      ctx.lineTo(bx + 62 * s, by + 20 * s);
      ctx.stroke();
      break;
    }
    case 'dunes': {
      // Trader's canopy among the amber dunes.
      for (const dx of [-70, 70]) {
        ctx.fillStyle = '#7c5327';
        ctx.fillRect(sx + (dx - 4) * s, sy - 84 * s, 8 * s, 88 * s);
      }
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = i % 2 ? '#fff3d6' : '#e4572e';
        ctx.beginPath();
        ctx.moveTo(sx - 96 * s + i * 28 * s, sy - 80 * s);
        ctx.quadraticCurveTo(sx, sy - 128 * s, sx - 68 * s + i * 28 * s, sy - 96 * s);
        ctx.lineTo(sx - 82 * s + i * 28 * s, sy - 80 * s);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 4; i++) {
        ellipse(ctx, sx - 48 * s + i * 32 * s, sy - 12 * s, 15 * s, 13 * s,
          ['#e08a2e', '#c9503c', '#ffc857', '#7a4a8c'][i]);
      }
      break;
    }
    default:
      break;
  }
}

function drawLandmarkLabels(ctx, state, view) {
  if (state.screen === 'title') return;
  ctx.textAlign = 'center';
  for (const place of LANDMARKS) {
    const dist = Math.hypot(place.x - state.player.x, place.y - state.player.y);
    if (dist > 640) continue;
    const sx = view.x(place.x);
    const sy = view.y(place.y) + 52 * view.s;
    if (sx < 90 || sy < 76) continue;
    ctx.font = 'bold 15px Georgia, serif';
    const w = ctx.measureText(place.name).width + 22;
    roundedRect(ctx, sx - w / 2, sy, w, 26, 13, 'rgba(255,243,214,0.88)');
    ctx.strokeStyle = 'rgba(124,83,39,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - w / 2, sy, w, 26, 13);
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(place.name, sx, sy + 18);
  }
}

// The courier: teal cloak, ember scarf, wide hat, satchel and the lantern
// that is both tool and weapon. `seated` draws the upper body for the cart.
export function drawCourier(ctx, state, view, wx, wy, seated) {
  const player = state.player;
  const sx = view.x(wx);
  const sy = view.y(wy);
  const s = view.s * 1.12;
  const moving = player.speedNow > 12 && !seated;
  const bob = moving ? Math.abs(Math.sin(player.walkPhase)) * 5 * s : Math.sin(state.time * 2) * 1.6 * s;
  const flip = player.facing < 0 ? -1 : 1;
  if (!seated) ellipse(ctx, sx, sy + 6 * s, 26 * s, 9 * s, 'rgba(40,40,50,0.32)');
  if (player.hurtT > 0 && Math.floor(state.time * 16) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.scale(flip, 1);
  if (!seated) {
    // Legs and boots, scissoring with the stride.
    const stride = moving ? Math.sin(player.walkPhase) * 13 * s : 0;
    ctx.strokeStyle = '#4a3b5c';
    ctx.lineWidth = 10 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5 * s, -26 * s);
    ctx.lineTo((-6 + stride / s) * s, -2 * s);
    ctx.moveTo(7 * s, -26 * s);
    ctx.lineTo((8 - stride / s) * s, -2 * s);
    ctx.stroke();
    ctx.fillStyle = '#5c4033';
    ellipse(ctx, (-4 + stride / s) * s, 0, 9 * s, 5 * s, '#5c4033');
    ellipse(ctx, (10 - stride / s) * s, 0, 9 * s, 5 * s, '#5c4033');
  }
  const baseY = seated ? -6 * s : -24 * s;
  // Cloak.
  ctx.fillStyle = COLORS.teal;
  ctx.beginPath();
  ctx.moveTo(-19 * s, baseY);
  ctx.quadraticCurveTo(-24 * s, baseY - 44 * s, -12 * s, baseY - 58 * s);
  ctx.lineTo(14 * s, baseY - 58 * s);
  ctx.quadraticCurveTo(24 * s, baseY - 40 * s, 20 * s, baseY);
  ctx.quadraticCurveTo(0, baseY + 8 * s, -19 * s, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.tealDeep;
  ctx.beginPath();
  ctx.moveTo(4 * s, baseY - 58 * s);
  ctx.lineTo(14 * s, baseY - 58 * s);
  ctx.quadraticCurveTo(24 * s, baseY - 40 * s, 20 * s, baseY);
  ctx.quadraticCurveTo(10 * s, baseY + 5 * s, 4 * s, baseY);
  ctx.closePath();
  ctx.fill();
  // Belt, satchel and parcel strap.
  ctx.fillStyle = '#7c5327';
  ctx.fillRect(-18 * s, baseY - 26 * s, 37 * s, 8 * s);
  ellipse(ctx, 2 * s, baseY - 22 * s, 5 * s, 5 * s, COLORS.gold);
  ctx.strokeStyle = '#8a5f36';
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(-12 * s, baseY - 56 * s);
  ctx.lineTo(14 * s, baseY - 24 * s);
  ctx.stroke();
  roundedRect(ctx, 8 * s, baseY - 30 * s, 24 * s, 22 * s, 5 * s, '#b07f4c');
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(13 * s, baseY - 38 * s, 15 * s, 11 * s);
  // Scarf streaming behind.
  const flutter = Math.sin(state.time * 7) * 5 * s;
  ctx.fillStyle = COLORS.ember;
  ctx.beginPath();
  ctx.moveTo(-8 * s, baseY - 56 * s);
  ctx.quadraticCurveTo(-34 * s, baseY - 50 * s + flutter, -46 * s, baseY - 34 * s + flutter * 1.6);
  ctx.quadraticCurveTo(-28 * s, baseY - 36 * s, -10 * s, baseY - 42 * s);
  ctx.closePath();
  ctx.fill();
  // Head and wide courier hat with a feather.
  ellipse(ctx, 2 * s, baseY - 72 * s, 15 * s, 16 * s, '#f2c49b');
  ellipse(ctx, 8 * s, baseY - 70 * s, 2.6 * s, 3.4 * s, COLORS.ink);
  ctx.strokeStyle = '#b97a52';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.arc(9 * s, baseY - 63 * s, 5 * s, 0.2, 1.5);
  ctx.stroke();
  ellipse(ctx, 1 * s, baseY - 84 * s, 27 * s, 8 * s, '#e08a2e');
  ctx.fillStyle = '#c9741f';
  ctx.beginPath();
  ctx.arc(1 * s, baseY - 84 * s, 16 * s, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(-15 * s, baseY - 90 * s, 32 * s, 7 * s);
  ctx.strokeStyle = '#37d0c0';
  ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.moveTo(-12 * s, baseY - 92 * s);
  ctx.quadraticCurveTo(-26 * s, baseY - 108 * s, -34 * s, baseY - 104 * s);
  ctx.stroke();
  // Arm and lantern; the swing sweeps a bright arc.
  const swing = player.swingT > 0 ? Math.sin((0.24 - player.swingT) / 0.24 * Math.PI) : 0;
  const armAngle = 0.7 - swing * 1.7 + (moving ? Math.sin(player.walkPhase) * 0.25 : 0);
  const handX = 16 * s + Math.sin(armAngle) * 26 * s;
  const handY = baseY - 48 * s + Math.cos(armAngle) * 26 * s;
  ctx.strokeStyle = COLORS.tealDeep;
  ctx.lineWidth = 10 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14 * s, baseY - 50 * s);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ellipse(ctx, handX, handY, 6 * s, 6 * s, '#f2c49b');
  drawLantern(ctx, handX + 4 * s, handY + 16 * s, 0.95 * s, state.time);
  if (player.swingT > 0) {
    ctx.save();
    ctx.translate(6 * s, baseY - 40 * s);
    ctx.rotate(-0.9 + swing * 1.9);
    const arc = ctx.createRadialGradient(0, 0, 20 * s, 0, 0, 104 * s);
    arc.addColorStop(0, 'rgba(255,210,110,0)');
    arc.addColorStop(0.75, 'rgba(255,190,80,0.45)');
    arc.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = arc;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 104 * s, -0.55, 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// The sail-cart: the vale's beloved vehicle, part wagon, part little ship.
function drawCart(ctx, state, view) {
  const cart = state.cart;
  const sx = view.x(cart.x);
  const sy = view.y(cart.y);
  const s = view.s;
  const flip = Math.cos(cart.angle) < 0 ? -1 : 1;
  ellipse(ctx, sx, sy + 14 * s, 84 * s, 22 * s, 'rgba(50,42,36,0.34)');
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(flip, 1);
  // Wheels with spokes, turning with travel.
  for (const [dx, r] of [[-52, 30], [54, 34]]) {
    ctx.save();
    ctx.translate(dx * s, -r * s + 12 * s);
    ctx.rotate(cart.wheel * flip);
    ellipse(ctx, 0, 0, r * s, r * s, '#6b4a2f');
    ellipse(ctx, 0, 0, r * 0.78 * s, r * 0.78 * s, '#a37444');
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5 * s;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-r * 0.74 * s, 0);
      ctx.lineTo(r * 0.74 * s, 0);
      ctx.stroke();
    }
    ellipse(ctx, 0, 0, 8 * s, 8 * s, COLORS.gold);
    ctx.restore();
  }
  // Hull-bed with plank lines and a curled prow.
  ctx.fillStyle = '#9a6a3f';
  ctx.beginPath();
  ctx.moveTo(-84 * s, -58 * s);
  ctx.lineTo(78 * s, -58 * s);
  ctx.quadraticCurveTo(104 * s, -66 * s, 108 * s, -92 * s);
  ctx.quadraticCurveTo(92 * s, -40 * s, 62 * s, -22 * s);
  ctx.lineTo(-58 * s, -22 * s);
  ctx.quadraticCurveTo(-84 * s, -34 * s, -84 * s, -58 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(92,64,38,0.8)';
  ctx.lineWidth = 4 * s;
  for (const dy of [-46, -34]) {
    ctx.beginPath();
    ctx.moveTo(-80 * s, dy * s);
    ctx.lineTo(74 * s, dy * s);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(-86 * s, -68 * s, 168 * s, 12 * s);
  // Cargo: flour sacks and a crate, plus the courier when driving.
  ellipse(ctx, -48 * s, -76 * s, 24 * s, 19 * s, '#f3e6cf');
  ellipse(ctx, -16 * s, -80 * s, 22 * s, 18 * s, '#e8d9ba');
  ctx.strokeStyle = '#b8a67e';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(-48 * s, -94 * s);
  ctx.lineTo(-48 * s, -60 * s);
  ctx.stroke();
  if (state.player.mounted) {
    ctx.save();
    ctx.translate(38 * s, -52 * s);
    ctx.scale(1 / s, 1 / s);
    const fakeView = { x: () => 0, y: () => 0, s };
    drawCourier(ctx, state, fakeView, 0, 0, true);
    ctx.restore();
  }
  // Mast and sail, belly full of wind when moving.
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.moveTo(-4 * s, -58 * s);
  ctx.lineTo(-4 * s, -216 * s);
  ctx.stroke();
  const billow = 16 + Math.min(46, Math.abs(cart.speed) * 0.09) + Math.sin(state.time * 3) * 4;
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(2 * s, -212 * s);
  ctx.quadraticCurveTo((52 + billow) * s, -150 * s, 2 * s, -84 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,120,70,0.75)';
  ctx.lineWidth = 3.5 * s;
  ctx.stroke();
  // Ember emblem on the sail.
  ellipse(ctx, (30 + billow * 0.4) * s, -148 * s, 17 * s, 21 * s, COLORS.ember);
  ellipse(ctx, (30 + billow * 0.4) * s, -140 * s, 8 * s, 11 * s, '#ffd98a');
  // Pennant.
  ctx.fillStyle = '#c9503c';
  ctx.beginPath();
  ctx.moveTo(-4 * s, -218 * s);
  ctx.quadraticCurveTo(26 * s, -226 * s + Math.sin(state.time * 8) * 4 * s, 44 * s, -214 * s);
  ctx.quadraticCurveTo(22 * s, -208 * s, -4 * s, -204 * s);
  ctx.closePath();
  ctx.fill();
  // Lanterns fore and aft.
  drawLantern(ctx, 96 * s, -104 * s, 0.8 * s, state.time);
  drawLantern(ctx, -84 * s, -84 * s, 0.75 * s, state.time + 2);
  ctx.restore();
}

function drawNpc(ctx, state, view, npc) {
  const sx = view.x(npc.x);
  const sy = view.y(npc.y);
  const s = view.s;
  const bob = npc.moving ? Math.abs(Math.sin(npc.walkPhase)) * 4 * s : Math.sin(state.time * 2 + npc.x) * 1.4 * s;
  ellipse(ctx, sx, sy + 5 * s, 22 * s, 8 * s, 'rgba(40,40,50,0.3)');
  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.scale(npc.facing < 0 ? -1 : 1, 1);
  ctx.strokeStyle = '#4a3b5c';
  ctx.lineWidth = 9 * s;
  ctx.lineCap = 'round';
  const stride = npc.moving ? Math.sin(npc.walkPhase) * 10 * s : 0;
  ctx.beginPath();
  ctx.moveTo(-4 * s, -24 * s);
  ctx.lineTo((-5 + stride / s) * s, -2 * s);
  ctx.moveTo(6 * s, -24 * s);
  ctx.lineTo((7 - stride / s) * s, -2 * s);
  ctx.stroke();
  ctx.fillStyle = npc.coat;
  ctx.beginPath();
  ctx.moveTo(-17 * s, -22 * s);
  ctx.quadraticCurveTo(-20 * s, -56 * s, -10 * s, -66 * s);
  ctx.lineTo(12 * s, -66 * s);
  ctx.quadraticCurveTo(20 * s, -50 * s, 17 * s, -22 * s);
  ctx.quadraticCurveTo(0, -15 * s, -17 * s, -22 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(-6 * s, -66 * s);
  ctx.lineTo(8 * s, -66 * s);
  ctx.lineTo(1 * s, -48 * s);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, 1 * s, -79 * s, 14 * s, 15 * s, npc.skin);
  ellipse(ctx, 7 * s, -77 * s, 2.4 * s, 3.2 * s, COLORS.ink);
  ellipse(ctx, 0, -90 * s, 23 * s, 7 * s, npc.hat);
  ctx.fillStyle = npc.hat;
  ctx.beginPath();
  ctx.arc(0, -90 * s, 14 * s, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Name plate, and a bobbing mark when they have quest business.
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(npc.name).width + 18;
  roundedRect(ctx, sx - w / 2, sy - 128 * s, w, 23, 11, 'rgba(43,33,53,0.72)');
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(npc.name, sx, sy - 128 * s + 16);
  if (state.objective && state.objective.npc === npc.id) {
    const bounce = Math.sin(state.time * 4) * 5;
    ellipse(ctx, sx, sy - 148 * s + bounce, 13, 13, COLORS.gold);
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText('!', sx, sy - 148 * s + bounce + 6);
  }
}

function drawSprite(ctx, state, view, sprite) {
  const sx = view.x(sprite.x);
  const sy = view.y(sprite.y) + Math.sin(state.time * 3.4 + sprite.seed) * 8 * view.s;
  const s = view.s * (sprite.flash > 0 ? 1.14 : 1);
  ellipse(ctx, sx, view.y(sprite.y) + 16 * s, 24 * s, 8 * s, 'rgba(90,40,20,0.32)');
  ellipse(ctx, sx, sy - 34 * s, 46 * s, 46 * s, 'rgba(255,122,45,0.22)');
  const wobble = Math.sin(state.time * 9 + sprite.seed) * 4 * s;
  ctx.fillStyle = sprite.flash > 0 ? '#ffe3b3' : '#e4572e';
  ctx.beginPath();
  ctx.moveTo(sx - 24 * s, sy - 6 * s);
  ctx.quadraticCurveTo(sx - 30 * s, sy - 44 * s, sx - 8 * s + wobble, sy - 66 * s);
  ctx.quadraticCurveTo(sx + 2 * s, sy - 92 * s, sx + 12 * s - wobble, sy - 64 * s);
  ctx.quadraticCurveTo(sx + 30 * s, sy - 40 * s, sx + 24 * s, sy - 6 * s);
  ctx.quadraticCurveTo(sx, sy + 8 * s, sx - 24 * s, sy - 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath();
  ctx.moveTo(sx - 15 * s, sy - 8 * s);
  ctx.quadraticCurveTo(sx - 16 * s, sy - 40 * s, sx, sy - 62 * s);
  ctx.quadraticCurveTo(sx + 16 * s, sy - 38 * s, sx + 15 * s, sy - 8 * s);
  ctx.quadraticCurveTo(sx, sy + 2 * s, sx - 15 * s, sy - 8 * s);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, sx, sy - 24 * s, 8 * s, 12 * s, '#ffd98a');
  // Cross little eyes.
  ctx.strokeStyle = '#5c2410';
  ctx.lineWidth = 3.4 * s;
  ctx.lineCap = 'round';
  for (const dx of [-11, 11]) {
    ctx.beginPath();
    ctx.moveTo(sx + (dx - 5) * s, sy - 44 * s);
    ctx.lineTo(sx + (dx + 5) * s, sy - 36 * s);
    ctx.moveTo(sx + (dx + 5) * s, sy - 44 * s);
    ctx.lineTo(sx + (dx - 5) * s, sy - 36 * s);
    ctx.stroke();
  }
  if (sprite.hp < sprite.maxHp) {
    roundedRect(ctx, sx - 26 * s, sy - 104 * s, 52 * s, 8 * s, 4 * s, 'rgba(43,33,53,0.7)');
    roundedRect(ctx, sx - 24 * s, sy - 102 * s, 48 * s * clamp(sprite.hp / sprite.maxHp, 0, 1), 4 * s, 2 * s, '#ff8a3d');
  }
}

function drawAnimal(ctx, state, view, animal) {
  const sx = view.x(animal.x);
  const sy = view.y(animal.y);
  const s = view.s;
  const flip = animal.facing < 0 ? -1 : 1;
  ellipse(ctx, sx, sy + 4 * s, 26 * s, 8 * s, 'rgba(40,60,40,0.3)');
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(flip, 1);
  if (animal.kind === 'deer') {
    const gait = animal.moving ? Math.sin(animal.phase) * 8 * s : 0;
    ctx.strokeStyle = '#8c5a36';
    ctx.lineWidth = 6 * s;
    ctx.lineCap = 'round';
    for (const [dx, ph] of [[-20, 0], [-12, 1], [18, 1], [26, 0]]) {
      ctx.beginPath();
      ctx.moveTo(dx * s, -26 * s);
      ctx.lineTo((dx + (ph ? gait / s : -gait / s)) * s, -2 * s);
      ctx.stroke();
    }
    ellipse(ctx, 0, -40 * s, 36 * s, 20 * s, '#b97a52');
    ellipse(ctx, -6 * s, -46 * s, 22 * s, 13 * s, '#c98d63');
    ctx.fillStyle = '#fff3d6';
    for (let i = 0; i < 5; i++) ellipse(ctx, (-20 + i * 11) * s, (-44 + (i % 2) * 8) * s, 3.4 * s, 3.4 * s, '#fff3d6');
    ctx.strokeStyle = '#b97a52';
    ctx.lineWidth = 11 * s;
    ctx.beginPath();
    ctx.moveTo(28 * s, -48 * s);
    ctx.lineTo(44 * s, -72 * s);
    ctx.stroke();
    ellipse(ctx, 50 * s, -76 * s, 13 * s, 10 * s, '#c98d63');
    ellipse(ctx, 61 * s, -72 * s, 4 * s, 3.4 * s, '#5c4033');
    ellipse(ctx, 52 * s, -79 * s, 2.6 * s, 3 * s, COLORS.ink);
    ctx.strokeStyle = '#7c5327';
    ctx.lineWidth = 3.6 * s;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(44 * s, -84 * s);
      ctx.quadraticCurveTo((40 + dir * 8) * s, -104 * s, (34 + dir * 16) * s, -112 * s);
      ctx.stroke();
    }
    ellipse(ctx, -38 * s, -48 * s, 8 * s, 6 * s, '#fff3d6');
  } else {
    // Rabbit: round body, long ears, white tail, happy hops.
    const hop = animal.moving ? Math.abs(Math.sin(animal.phase * 1.6)) * 14 * s : 0;
    ctx.translate(0, -hop);
    ellipse(ctx, 0, -14 * s, 20 * s, 14 * s, '#cfc8b8');
    ellipse(ctx, 16 * s, -24 * s, 11 * s, 10 * s, '#e3dcc9');
    for (const dx of [10, 20]) {
      ctx.save();
      ctx.translate(dx * s, -32 * s);
      ctx.rotate(-0.24 + Math.sin(state.time * 3 + dx) * 0.08);
      ellipse(ctx, 0, -14 * s, 5 * s, 16 * s, '#cfc8b8');
      ellipse(ctx, 0, -14 * s, 2.4 * s, 11 * s, '#ff8fab');
      ctx.restore();
    }
    ellipse(ctx, 20 * s, -26 * s, 2.4 * s, 2.8 * s, COLORS.ink);
    ellipse(ctx, -20 * s, -18 * s, 7 * s, 7 * s, '#ffffff');
    ellipse(ctx, 8 * s, -3 * s, 11 * s, 4.6 * s, '#b8b09c');
  }
  ctx.restore();
}

function drawBirds(ctx, state, view, width) {
  ctx.strokeStyle = 'rgba(43,33,53,0.75)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const bird of state.birds) {
    const sx = view.x(bird.x);
    const sy = view.y(bird.y) - bird.height * view.s;
    if (sx < -60 || sx > width + 60) continue;
    const flap = Math.sin(state.time * 9 + bird.seed) * 9;
    ctx.beginPath();
    ctx.moveTo(sx - 17, sy + flap * 0.4);
    ctx.quadraticCurveTo(sx - 7, sy - 7 - flap, sx, sy);
    ctx.quadraticCurveTo(sx + 7, sy - 7 - flap, sx + 17, sy + flap * 0.4);
    ctx.stroke();
  }
}

function drawParticles(ctx, state, view) {
  for (const particle of state.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ellipse(ctx, view.x(particle.x), view.y(particle.y) - (particle.z || 0) * view.s,
      particle.size * view.s, particle.size * view.s, particle.color);
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx, state, view) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px system-ui, sans-serif';
  for (const text of state.floaters) {
    const alpha = clamp(text.life / text.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    const sx = view.x(text.x);
    const sy = view.y(text.y) - text.rise;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(43,33,53,0.8)';
    ctx.strokeText(text.text, sx, sy);
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, sx, sy);
  }
  ctx.globalAlpha = 1;
}

// Dusk and night tint, lantern glow, rain, and a soft vignette.
function drawLightAndWeather(ctx, state, view, width, height) {
  const darkness = clamp(1 - state.daylight, 0, 0.72);
  if (darkness > 0.03) {
    ctx.fillStyle = `rgba(24,28,64,${darkness * 0.78})`;
    ctx.fillRect(0, 0, width, height);
    if (state.duskGlow > 0.03) {
      ctx.fillStyle = `rgba(232,120,60,${state.duskGlow * 0.16})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glowAt = (wx, wy, r, strength) => {
      const sx = view.x(wx);
      const sy = view.y(wy);
      const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, r * view.s);
      grad.addColorStop(0, `rgba(255,190,90,${strength * darkness})`);
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx - r * view.s, sy - r * view.s, r * 2 * view.s, r * 2 * view.s);
    };
    glowAt(state.player.x, state.player.y - 30, 300, 0.55);
    for (const place of LANDMARKS) {
      if (state.beaconsLit.has(place.id)) glowAt(place.x, place.y - 160, 420, 0.5);
    }
    if (state.heartPlaced) glowAt(1720, 210, 520, 0.6);
    ctx.restore();
  }
  if (state.raining) {
    ctx.strokeStyle = 'rgba(190,225,250,0.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173 + state.time * 620) % (width + 80)) - 40;
      const y = ((i * 291 + state.time * 980) % (height + 60)) - 30;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,90,120,0.14)';
    ctx.fillRect(0, 0, width, height);
  }
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42,
    width / 2, height / 2, Math.max(width, height) * 0.78);
  vignette.addColorStop(0, 'rgba(30,20,40,0)');
  vignette.addColorStop(1, 'rgba(30,20,40,0.26)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}
