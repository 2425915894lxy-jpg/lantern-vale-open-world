// Everything drawn over the world: status bars, quest tracker, compass,
// minimap, the full parchment map, dialogue, toasts, title and pause.
// Text is sized to stay readable when a screenshot is shrunk to a thumbnail.

import { WORLD, COLORS, PLAYER } from './config.js';
import { LANDMARKS } from './world.js';
import { QUESTS } from './quests.js';
import { clamp } from './random.js';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(255,243,214,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(124,83,39,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function darkPanel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(43,33,53,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,87,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, fraction, fill, label) {
  ctx.fillStyle = 'rgba(43,33,53,0.75)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, Math.max(0, (w - 6) * clamp(fraction, 0, 1)), h - 6, (h - 6) / 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h - 6);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawHud(ctx, state, width, height) {
  if (state.screen === 'title') return;
  const player = state.player;
  // Status cluster, top left.
  darkPanel(ctx, 16, 14, 300, 118);
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Courier · Lv ${player.level}`, 32, 42);
  ctx.textAlign = 'right';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(`◉ ${player.coins}`, 300, 42);
  bar(ctx, 32, 52, 268, 24, player.health / PLAYER.maxHealth, '#e4572e',
    `${Math.ceil(player.health)} / ${PLAYER.maxHealth}`);
  bar(ctx, 32, 84, 268, 20, player.stamina / PLAYER.maxStamina, '#37d0c0',
    player.mounted ? 'SAIL-CART' : 'stamina');
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(`✦ ${player.shards} shards   ✉ ${player.postcards}/12   ⚗ ${player.tonics} tonics (Q)`, 32, 124);
  drawCompass(ctx, state, width);
  drawMinimap(ctx, state, width);
  drawQuestTracker(ctx, state);
  // Controls reminder, bottom left; clock and weather, bottom right.
  ctx.font = 'bold 14.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const hint = player.mounted
    ? 'W/S drive · A/D steer · E step down · M map · wheel zoom'
    : 'WASD move · Shift sprint · E talk / cart · F or click swing · M map';
  const hintW = ctx.measureText(hint).width + 28;
  darkPanel(ctx, 16, height - 48, hintW, 34, 17);
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(hint, 30, height - 26);
  const clock = state.raining ? '☂ rain over the vale' : state.daylight > 0.6 ? '☀ fair weather'
    : state.daylight > 0.3 ? '◐ golden hour' : '☾ lantern hours';
  ctx.textAlign = 'right';
  const clockW = ctx.measureText(clock).width + 28;
  darkPanel(ctx, width - clockW - 16, height - 48, clockW, 34, 17);
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(clock, width - 30, height - 26);
  if (state.toast) drawToast(ctx, state, width);
  if (state.interactLabel && !state.dialogue) drawInteractPrompt(ctx, state, width, height);
  if (state.dialogue) drawDialogue(ctx, state, width, height);
  if (state.showMap) drawFullMap(ctx, state, width, height);
  if (state.screen === 'pause') drawPause(ctx, width, height);
  if (state.screen === 'over') drawGameOver(ctx, width, height);
  if (state.screen === 'won') drawEnding(ctx, state, width, height);
}

function drawCompass(ctx, state, width) {
  const w = 430;
  const x = width / 2 - w / 2;
  darkPanel(ctx, x, 14, w, 42, 21);
  const heading = state.player.mounted ? state.cart.angle : state.player.angle;
  // Compass bearing: 0 = north, clockwise. The strip scrolls under a needle.
  const bearing = ((heading + Math.PI / 2) * 180 / Math.PI % 360 + 360) % 360;
  const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 8, 16, w - 16, 38, 19);
  ctx.clip();
  ctx.textAlign = 'center';
  for (const [deg, label] of points) {
    let diff = deg - bearing;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    const sx = width / 2 + diff * 2.1;
    ctx.fillStyle = label === 'N' ? COLORS.ember : COLORS.parchment;
    ctx.font = `bold ${label.length === 1 ? 20 : 15}px Georgia, serif`;
    ctx.fillText(label, sx, 43);
  }
  // Objective diamond on the compass.
  if (state.objective) {
    const dx = state.objective.x - state.player.x;
    const dy = state.objective.y - state.player.y;
    const objBearing = ((Math.atan2(dx, -dy) * 180 / Math.PI) % 360 + 360) % 360;
    let diff = objBearing - bearing;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    const sx = width / 2 + clamp(diff, -95, 95) * 2.1;
    ctx.save();
    ctx.translate(sx, 35);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, 14);
  ctx.lineTo(width / 2 + 8, 14);
  ctx.lineTo(width / 2, 26);
  ctx.closePath();
  ctx.fill();
}

function drawMinimap(ctx, state, width) {
  const r = 104;
  const cx = width - r - 22;
  const cy = r + 22;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  // The painted terrain itself, so the minimap always matches the world.
  const viewW = 1500;
  const viewH = viewW * (r * 2) / (r * 2);
  const srcX = (state.player.x - viewW / 2) * 0.5;
  const srcY = (state.player.y - viewH / 2) * 0.5;
  ctx.fillStyle = '#7ec8e3';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.drawImage(state.terrain, srcX, srcY, viewW * 0.5, viewH * 0.5, cx - r, cy - r, r * 2, r * 2);
  const toMap = (wx, wy) => [
    cx + (wx - state.player.x) / viewW * r * 2,
    cy + (wy - state.player.y) / viewH * r * 2,
  ];
  for (const place of LANDMARKS) {
    const [mx, my] = toMap(place.x, place.y);
    if (Math.hypot(mx - cx, my - cy) > r - 8) continue;
    ctx.fillStyle = state.discovered.has(place.id) ? '#fff3d6' : 'rgba(255,243,214,0.55)';
    ctx.beginPath();
    ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,53,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  const [cartX, cartY] = toMap(state.cart.x, state.cart.y);
  if (Math.hypot(cartX - cx, cartY - cy) < r - 10 && !state.player.mounted) {
    ctx.fillStyle = '#1f7a72';
    ctx.fillRect(cartX - 6, cartY - 5, 12, 10);
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.moveTo(cartX, cartY - 14);
    ctx.lineTo(cartX + 8, cartY - 4);
    ctx.lineTo(cartX, cartY - 4);
    ctx.closePath();
    ctx.fill();
  }
  if (state.objective) {
    let [ox, oy] = toMap(state.objective.x, state.objective.y);
    const d = Math.hypot(ox - cx, oy - cy);
    if (d > r - 16) {
      ox = cx + (ox - cx) / d * (r - 16);
      oy = cy + (oy - cy) / d * (r - 16);
    }
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(Math.PI / 4);
    const pulse = 8 + Math.sin(state.time * 4) * 1.6;
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(-pulse, -pulse, pulse * 2, pulse * 2);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(-pulse, -pulse, pulse * 2, pulse * 2);
    ctx.restore();
  }
  // Player arrow.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((state.player.mounted ? state.cart.angle : state.player.angle) + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = COLORS.parchmentEdge;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  const place = state.currentPlace || 'The Ember Road';
  const w = ctx.measureText(place).width + 24;
  darkPanel(ctx, cx - w / 2, cy + r + 12, w, 30, 15);
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(place, cx, cy + r + 32);
}

function drawQuestTracker(ctx, state) {
  const quest = QUESTS[state.questIndex];
  const x = 16;
  const y = 146;
  const w = 348;
  if (!quest) {
    panel(ctx, x, y, w, 86);
    ctx.fillStyle = COLORS.tealDeep;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('✦ The vale is lit — free roam', x + 18, y + 34);
    ctx.fillStyle = COLORS.ink;
    ctx.font = '15.5px system-ui, sans-serif';
    ctx.fillText(`Postcards ${state.player.postcards}/12 · places found ${state.discovered.size}/${LANDMARKS.length}`, x + 18, y + 60);
    return;
  }
  const step = quest.steps[state.questStep];
  panel(ctx, x, y, w, 118);
  ctx.fillStyle = COLORS.emberDeep;
  ctx.font = 'bold 14.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(quest.chapter.toUpperCase(), x + 18, y + 28);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(quest.title, x + 18, y + 55);
  ctx.font = '16px system-ui, sans-serif';
  const label = step ? step.label : '';
  const lines = wrapText(ctx, `◆ ${label}`, w - 36);
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, x + 18, y + 80 + i * 21));
  if (state.objective) {
    const dist = Math.round(Math.hypot(state.objective.x - state.player.x, state.objective.y - state.player.y) / 10);
    ctx.fillStyle = COLORS.tealDeep;
    ctx.font = 'bold 14.5px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${dist} m`, x + w - 16, y + 28);
  }
}

function drawToast(ctx, state, width) {
  const toast = state.toast;
  const alpha = clamp(Math.min(toast.life, toast.maxLife - toast.life) / 0.4, 0, 1);
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 21px Georgia, serif';
  const w = Math.min(width - 80, ctx.measureText(toast.title).width + 90);
  const x = width / 2 - w / 2;
  panel(ctx, x, 72, w, toast.sub ? 76 : 54, 16);
  ctx.fillStyle = COLORS.tealDeep;
  ctx.textAlign = 'center';
  ctx.fillText(toast.title, width / 2, 106);
  if (toast.sub) {
    ctx.fillStyle = COLORS.ink;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(toast.sub, width / 2, 132);
  }
  ctx.globalAlpha = 1;
}

function drawInteractPrompt(ctx, state, width, height) {
  ctx.font = 'bold 18px system-ui, sans-serif';
  const w = ctx.measureText(state.interactLabel).width + 44;
  darkPanel(ctx, width / 2 - w / 2, height - 118, w, 42, 21);
  ctx.fillStyle = COLORS.parchment;
  ctx.textAlign = 'center';
  ctx.fillText(state.interactLabel, width / 2, height - 91);
}

function drawDialogue(ctx, state, width, height) {
  const dialogue = state.dialogue;
  const w = Math.min(920, width - 90);
  const x = width / 2 - w / 2;
  const y = height - 196;
  panel(ctx, x, y, w, 150, 18);
  // Portrait medallion with the speaker's initial.
  ctx.fillStyle = COLORS.teal;
  ctx.beginPath();
  ctx.arc(x + 62, y + 66, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.parchmentEdge;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(dialogue.speaker.charAt(0), x + 62, y + 80);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.emberDeep;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(dialogue.speaker, x + 124, y + 42);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '18.5px system-ui, sans-serif';
  const shown = dialogue.text.slice(0, Math.floor(dialogue.chars));
  wrapText(ctx, shown, w - 160).slice(0, 3).forEach((line, i) => {
    ctx.fillText(line, x + 124, y + 72 + i * 26);
  });
  ctx.fillStyle = COLORS.tealDeep;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('E / click ▸', x + w - 22, y + 132);
}

// The full parchment map: the whole vale, every landmark named, the route
// to the objective drawn as a dotted courier line.
export function drawFullMap(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(28,22,38,0.62)';
  ctx.fillRect(0, 0, width, height);
  const mapW = Math.min(width - 110, 1080, (height - 176) * WORLD.width / WORLD.height);
  const mapH = mapW * WORLD.height / WORLD.width;
  const x = width / 2 - mapW / 2;
  const y = height / 2 - mapH / 2 - 16;
  panel(ctx, x - 22, y - 58, mapW + 44, mapH + 108, 20);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦  Lantern Vale  ✦', width / 2, y - 20);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, mapW, mapH, 12);
  ctx.clip();
  ctx.drawImage(state.terrain, x, y, mapW, mapH);
  const toMap = (wx, wy) => [x + wx / WORLD.width * mapW, y + wy / WORLD.height * mapH];
  if (state.objective) {
    const [px, py] = toMap(state.player.x, state.player.y);
    const [ox, oy] = toMap(state.objective.x, state.objective.y);
    ctx.strokeStyle = 'rgba(228,87,46,0.95)';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([2, 13]);
    ctx.lineCap = 'round';
    ctx.lineDashOffset = -state.time * 40;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo((px + ox) / 2, Math.min(py, oy) - 34, ox, oy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const place of LANDMARKS) {
    const [mx, my] = toMap(place.x, place.y);
    const found = state.discovered.has(place.id);
    ctx.fillStyle = found ? COLORS.ember : 'rgba(255,243,214,0.85)';
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 15.5px Georgia, serif';
    ctx.textAlign = 'center';
    const label = found ? place.name : '? ? ?';
    const tw = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(255,243,214,0.88)';
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2, my + 11, tw, 23, 11);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(label, mx, my + 27);
  }
  const [cartX, cartY] = toMap(state.cart.x, state.cart.y);
  ctx.fillStyle = COLORS.teal;
  ctx.fillRect(cartX - 8, cartY - 7, 16, 13);
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.moveTo(cartX, cartY - 20);
  ctx.lineTo(cartX + 11, cartY - 7);
  ctx.lineTo(cartX, cartY - 7);
  ctx.closePath();
  ctx.fill();
  if (state.objective) {
    const [ox, oy] = toMap(state.objective.x, state.objective.y);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(-11, -11, 22, 22);
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
  }
  const [px, py] = toMap(state.player.x, state.player.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((state.player.mounted ? state.cart.angle : state.player.angle) + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 11);
  ctx.lineTo(0, 6);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(124,83,39,0.9)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(x, y, mapW, mapH, 12);
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const quest = QUESTS[state.questIndex];
  const foot = quest
    ? `${quest.chapter} — ${quest.title}   ·   ◆ objective   ·   M / Esc close`
    : 'Free roam — every road is yours   ·   M / Esc close';
  ctx.fillText(foot, width / 2, y + mapH + 34);
}

export function drawTitle(ctx, state, width, height) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(28,22,52,0.30)');
  grad.addColorStop(0.6, 'rgba(28,22,52,0.08)');
  grad.addColorStop(1, 'rgba(28,22,52,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('✦  A  C O U R I E R  S T O R Y  ✦', width / 2, height * 0.16);
  ctx.font = 'bold 92px Georgia, serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(43,33,53,0.85)';
  ctx.strokeText('Lantern Vale', width / 2, height * 0.16 + 86);
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('Lantern Vale', width / 2, height * 0.16 + 86);
  ctx.font = 'italic bold 27px Georgia, serif';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('Courier of the Ember Road', width / 2, height * 0.16 + 128);
  ctx.font = '18.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,0.95)';
  ctx.fillText('Cross a living vale on foot and by sail-cart: deliver parcels, light three beacons,', width / 2, height * 0.16 + 166);
  ctx.fillText('quiet the ember sprites, and carry the Heart Lantern home to the Sky Shrine.', width / 2, height * 0.16 + 192);
  const menuY = height * 0.66;
  const items = state.hasSave
    ? ['▶  Continue the route', '✦  New journey', '☰  How to play']
    : ['▶  Begin the route', '☰  How to play'];
  items.forEach((item, i) => {
    const selected = state.titleChoice === i;
    const w = 380;
    const x = width / 2 - w / 2;
    const y = menuY + i * 62;
    if (selected) panel(ctx, x, y, w, 50, 25);
    else darkPanel(ctx, x, y, w, 50, 25);
    ctx.fillStyle = selected ? COLORS.ink : COLORS.parchment;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(item, width / 2, y + 34);
  });
  ctx.font = 'bold 15.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,0.9)';
  ctx.fillText('WASD / arrows move · mouse aims · click or F swings the lantern · E talks & drives · M map', width / 2, height - 34);
  if (state.showHelp) drawHelp(ctx, width, height);
}

function drawHelp(ctx, width, height) {
  ctx.fillStyle = 'rgba(28,22,38,0.66)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(760, width - 80);
  const h = 520;
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 20);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('How to play', width / 2, y + 54);
  const rows = [
    ['Move', 'W A S D or arrow keys'],
    ['Sprint', 'Hold Shift (drains stamina)'],
    ['Talk / read / drive', 'E near a person, beacon or the sail-cart'],
    ['Swing lantern', 'F, Space, or mouse click — sprites dislike it'],
    ['Drink tonic', 'Q (+45 health)'],
    ['Map', 'M — the dotted line is your courier route'],
    ['Zoom', 'Mouse wheel'],
    ['Pause / mute', 'Esc or P · N'],
    ['The job', 'Follow the ◆ marker through six chapters'],
    ['Hidden things', '12 postcards, 12 places to discover'],
  ];
  ctx.font = '18px system-ui, sans-serif';
  rows.forEach(([key, value], i) => {
    const ry = y + 104 + i * 38;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.emberDeep;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(key, x + w * 0.36, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(value, x + w * 0.4, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.tealDeep;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Press Esc or click to close', width / 2, y + h - 26);
}

function drawPause(ctx, width, height) {
  ctx.fillStyle = 'rgba(28,22,38,0.55)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, width / 2 - 240, height / 2 - 150, 480, 300, 20);
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Paused', width / 2, height / 2 - 84);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('The vale holds its breath.', width / 2, height / 2 - 48);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = COLORS.tealDeep;
  ctx.fillText('Esc / P — resume', width / 2, height / 2 + 6);
  ctx.fillText('M — map        N — sound on/off', width / 2, height / 2 + 44);
  ctx.fillText('R — restart from Emberwick', width / 2, height / 2 + 82);
}

function drawGameOver(ctx, width, height) {
  ctx.fillStyle = 'rgba(40,18,28,0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('The lantern gutters…', width / 2, height / 2 - 40);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Mira finds you on the road and carries you back to Emberwick.', width / 2, height / 2 + 6);
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Press E or click to wake up', width / 2, height / 2 + 58);
}

function drawEnding(ctx, state, width, height) {
  const alpha = clamp(state.endingT / 1.2, 0, 1);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = 'bold 66px Georgia, serif';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(43,33,53,0.85)';
  ctx.strokeText('✦ The Vale Is Lit ✦', width / 2, height * 0.24);
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('✦ The Vale Is Lit ✦', width / 2, height * 0.24);
  ctx.font = 'italic bold 24px Georgia, serif';
  ctx.fillStyle = COLORS.gold;
  ctx.fillText('Every road home, shining. Thank you for carrying the light, courier.', width / 2, height * 0.24 + 46);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(`Postcards ${state.player.postcards}/12 · Places ${state.discovered.size}/${LANDMARKS.length} · Coins ${state.player.coins} · Level ${state.player.level}`, width / 2, height * 0.24 + 88);
  if (state.endingT > 2.4) {
    ctx.fillText('Press E to keep roaming the vale', width / 2, height - 54);
  }
  ctx.globalAlpha = 1;
}
