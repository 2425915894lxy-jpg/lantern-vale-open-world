// Lantern Vale — Courier of the Ember Road.
// The game loop and rules: movement on foot and by sail-cart, the six
// chapter quest route, ember-sprite combat, discovery, day and weather,
// saving, and the screens (title, play, pause, game over, ending).
// Drawing lives in render.js and hud.js; geography in world.js; story in
// quests.js; sound in audio.js; keys and mouse in input.js.

import { WORLD, PLAYER, CAMERA, DAY, SAVE_KEY } from './config.js';
import { LANDMARKS, landmarkById, scatterProps, buildColliders, paintTerrain, isWater } from './world.js';
import { QUESTS, NPCS, QUEST_DIALOGUE, POSTCARDS, SHARDS, SPRITE_NESTS, BEACONS } from './quests.js';
import { Input } from './input.js';
import { ValeAudio } from './audio.js';
import { drawScene } from './render.js';
import { drawHud, drawTitle } from './hud.js';
import { applyShot } from './shots.js';
import { clamp, distance, angleLerp, makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const audio = new ValeAudio();

let width = 1280;
let height = 720;
let dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
}
window.addEventListener('resize', resize);
resize();

const rng = makeRng(4242);

function freshPlayer() {
  return {
    x: 820, y: 1360, angle: -Math.PI / 2, facing: 1,
    health: PLAYER.maxHealth, stamina: PLAYER.maxStamina,
    coins: 12, xp: 0, level: 1, shards: 0, postcards: 0, tonics: 2,
    mounted: false, walkPhase: 0, speedNow: 0,
    swingT: 0, swingCooldown: 0, hurtT: 0, stepT: 0,
  };
}

const state = {
  screen: 'title',
  showHelp: false,
  showMap: false,
  titleChoice: 0,
  hasSave: Boolean(localStorage.getItem(SAVE_KEY)),
  time: 0,
  dayPhase: DAY.startPhase,
  daylight: 1,
  duskGlow: 0,
  raining: false,
  rainT: 150,
  terrain: paintTerrain(),
  props: scatterProps(),
  player: freshPlayer(),
  cart: { x: 1280, y: 920, angle: 0.6, speed: 0, wheel: 0 },
  camera: { camX: 900, camY: 1150, zoom: 0.92 },
  npcs: NPCS.map((npc) => ({ ...npc, tx: npc.x, ty: npc.y, wait: rng() * 3, moving: false, walkPhase: 0, facing: 1 })),
  sprites: [],
  animals: [],
  birds: [],
  pickups: [],
  particles: [],
  floaters: [],
  discovered: new Set(),
  beaconsLit: new Set(),
  heartPlaced: false,
  questIndex: 0,
  questStep: 0,
  questProgress: 0,
  objective: null,
  dialogue: null,
  toast: null,
  interactLabel: null,
  interactAction: null,
  currentPlace: 'Emberwick Town',
  endingT: 0,
  fireworkT: 0,
  saveT: 0,
};
state.colliders = buildColliders(state.props);

function spawnSprites() {
  state.sprites = [];
  for (const nest of SPRITE_NESTS) {
    for (let i = 0; i < nest.count; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * nest.spread;
      state.sprites.push({
        x: nest.x + Math.cos(a) * d,
        y: nest.y + Math.sin(a) * d * 0.8,
        homeX: nest.x, homeY: nest.y,
        hp: 3, maxHp: 3, alive: true, flash: 0, seed: rng() * 100,
        vx: 0, vy: 0, touchT: 0, respawnT: 0,
      });
    }
  }
}

function spawnPickups() {
  state.pickups = [];
  for (const [x, y] of SHARDS) state.pickups.push({ kind: 'shard', x, y, taken: false });
  for (const [x, y] of POSTCARDS) state.pickups.push({ kind: 'postcard', x, y, taken: false });
  state.pickups.push({ kind: 'heart', x: 2280, y: 1490, taken: true });
}

function spawnWildlife() {
  state.animals = [];
  const deerSpots = [[520, 900], [1500, 1300], [1050, 600], [2400, 900], [700, 1750]];
  const rabbitSpots = [[980, 1000], [1600, 900], [560, 1500], [2100, 1750], [1300, 1650], [2550, 1300]];
  for (const [x, y] of deerSpots) {
    state.animals.push({ kind: 'deer', x, y, tx: x, ty: y, wait: rng() * 4, moving: false, phase: 0, facing: 1 });
  }
  for (const [x, y] of rabbitSpots) {
    state.animals.push({ kind: 'rabbit', x, y, tx: x, ty: y, wait: rng() * 3, moving: false, phase: 0, facing: 1 });
  }
  state.birds = [];
  for (let i = 0; i < 9; i++) {
    state.birds.push({
      x: rng() * WORLD.width, y: rng() * WORLD.height,
      vx: 40 + rng() * 50, height: 260 + rng() * 160, seed: rng() * 100,
    });
  }
}

spawnSprites();
spawnPickups();
spawnWildlife();

// ---- daylight ------------------------------------------------------------
// dayPhase 0 = dawn, 0.5 = dusk, 1 = next dawn; daylight is a smooth arch.
state.updateDaylight = function updateDaylight() {
  const sun = Math.sin(state.dayPhase * Math.PI * 2);
  state.daylight = clamp(0.14 + sun * 0.98, 0.06, 1);
  state.duskGlow = clamp(1 - Math.abs(sun) * 2.6, 0, 1);
};

// ---- objectives ----------------------------------------------------------
function currentStep() {
  const quest = QUESTS[state.questIndex];
  return quest ? quest.steps[state.questStep] : null;
}

state.refreshObjective = function refreshObjective() {
  const step = currentStep();
  if (!step) {
    state.objective = null;
    return;
  }
  if (step.type === 'talk') {
    const npc = state.npcs.find((n) => n.id === step.npc);
    state.objective = { x: npc.x, y: npc.y, npc: npc.id };
  } else if (step.type === 'reach') {
    state.objective = { x: step.x, y: step.y };
  } else if (step.type === 'mount') {
    state.objective = { x: state.cart.x, y: state.cart.y };
  } else if (step.type === 'collect' && step.item === 'shard') {
    const shard = state.pickups.find((p) => p.kind === 'shard' && !p.taken);
    const forest = landmarkById('forest');
    state.objective = shard ? { x: shard.x, y: shard.y } : { x: forest.x, y: forest.y };
  } else if (step.type === 'collect' && step.item === 'heart') {
    state.objective = { x: 2280, y: 1490 };
  } else if (step.type === 'beacon') {
    const beacon = BEACONS.find((b) => b.id === step.beacon);
    state.objective = { x: beacon.x, y: beacon.y };
  } else if (step.type === 'defeat') {
    const ruins = landmarkById('ruins');
    state.objective = { x: ruins.x, y: ruins.y };
  }
};

function toast(title, sub = '', seconds = 4) {
  state.toast = { title, sub, life: seconds, maxLife: seconds };
  statusLine.textContent = sub ? `${title}. ${sub}` : title;
}

function say(speaker, text, onDone = null) {
  state.dialogue = { speaker, text, chars: 0, onDone };
  audio.dialogue();
}

function burst(x, y, color, count = 16, speed = 130, size = 5) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    state.particles.push({
      x, y, z: 30 + rng() * 40,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7,
      life: 0.55 + rng() * 0.6, maxLife: 1.1,
      color, size: size * (0.6 + rng() * 0.9),
    });
  }
}

function floater(x, y, text, color = '#ffd98a') {
  state.floaters.push({ x, y, text, color, life: 1.5, maxLife: 1.5, rise: 60 });
}

function gainXp(amount) {
  const player = state.player;
  player.xp += amount;
  const needed = player.level * 90;
  if (player.xp >= needed) {
    player.xp -= needed;
    player.level += 1;
    player.health = PLAYER.maxHealth;
    toast(`✦ Level ${player.level}!`, 'The road feels shorter already', 3.6);
    burst(player.x, player.y - 40, '#ffc857', 30, 170, 6);
    audio.questDone();
  }
}

function completeQuest() {
  const quest = QUESTS[state.questIndex];
  if (!quest) return;
  state.player.coins += quest.reward.coins;
  gainXp(quest.reward.xp);
  audio.questDone();
  burst(state.player.x, state.player.y - 30, '#ffc857', 36, 200, 6);
  state.questIndex += 1;
  state.questStep = 0;
  state.questProgress = 0;
  const next = QUESTS[state.questIndex];
  if (next) {
    toast(`✓ ${quest.title} complete`, `+${quest.reward.coins} coins · Next: ${next.title}`, 5);
  }
  state.refreshObjective();
  saveGame();
}

function advanceStep() {
  const quest = QUESTS[state.questIndex];
  if (!quest) return;
  state.questStep += 1;
  state.questProgress = 0;
  if (state.questStep >= quest.steps.length) completeQuest();
  else state.refreshObjective();
}

// ---- saving --------------------------------------------------------------
function saveGame() {
  if (state.screen === 'title') return;
  const player = state.player;
  const data = {
    x: player.x, y: player.y, coins: player.coins, xp: player.xp,
    level: player.level, shards: player.shards, postcards: player.postcards,
    tonics: player.tonics, health: player.health,
    cartX: state.cart.x, cartY: state.cart.y,
    questIndex: state.questIndex, questStep: state.questStep,
    questProgress: state.questProgress,
    discovered: [...state.discovered], beaconsLit: [...state.beaconsLit],
    heartPlaced: state.heartPlaced,
    takenPickups: state.pickups.map((p) => p.taken),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    state.hasSave = true;
  } catch {
    // Storage may be unavailable; the game simply plays unsaved.
  }
}

function loadGame() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!data) return false;
    Object.assign(state.player, {
      x: data.x, y: data.y, coins: data.coins, xp: data.xp, level: data.level,
      shards: data.shards, postcards: data.postcards, tonics: data.tonics,
      health: Math.max(30, data.health),
    });
    state.cart.x = data.cartX;
    state.cart.y = data.cartY;
    state.questIndex = data.questIndex;
    state.questStep = data.questStep;
    state.questProgress = data.questProgress || 0;
    state.discovered = new Set(data.discovered);
    state.beaconsLit = new Set(data.beaconsLit);
    state.heartPlaced = data.heartPlaced;
    data.takenPickups.forEach((taken, i) => {
      if (state.pickups[i]) state.pickups[i].taken = taken;
    });
    state.camera.camX = state.player.x;
    state.camera.camY = state.player.y;
    state.refreshObjective();
    return true;
  } catch {
    return false;
  }
}

function newJourney() {
  state.player = freshPlayer();
  state.cart = { x: 1280, y: 920, angle: 0.6, speed: 0, wheel: 0 };
  state.questIndex = 0;
  state.questStep = 0;
  state.questProgress = 0;
  state.discovered = new Set(['town']);
  state.beaconsLit = new Set();
  state.heartPlaced = false;
  state.dayPhase = DAY.startPhase;
  spawnSprites();
  spawnPickups();
  state.camera.camX = state.player.x;
  state.camera.camY = state.player.y - 60;
  state.camera.zoom = 0.95;
  state.refreshObjective();
  state.screen = 'play';
  toast('✦ Emberwick Town', 'Mira the postmistress is waiting by the fountain', 5);
}

// ---- movement and collision ---------------------------------------------
function tryMove(entity, dx, dy, radius, canSwim = false) {
  const nx = clamp(entity.x + dx, WORLD.edgeMargin, WORLD.width - WORLD.edgeMargin);
  const ny = clamp(entity.y + dy, WORLD.edgeMargin, WORLD.height - 130);
  const blocked = (x, y) => {
    if (!canSwim && isWater(x, y)) return true;
    for (const circle of state.colliders) {
      if (distance(x, y, circle.x, circle.y) < circle.r + radius - 6) return true;
    }
    return false;
  };
  if (!blocked(nx, ny)) {
    entity.x = nx;
    entity.y = ny;
    return true;
  }
  if (!blocked(nx, entity.y)) {
    entity.x = nx;
    return true;
  }
  if (!blocked(entity.x, ny)) {
    entity.y = ny;
    return true;
  }
  return false;
}

function updatePlayer(dt) {
  const player = state.player;
  player.swingT = Math.max(0, player.swingT - dt);
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  if (state.dialogue || state.showMap) {
    player.speedNow = 0;
    return;
  }
  if (player.mounted) {
    updateCartDriving(dt);
    player.x = state.cart.x;
    player.y = state.cart.y;
    player.angle = state.cart.angle;
    player.facing = Math.cos(state.cart.angle) < 0 ? -1 : 1;
    player.speedNow = Math.abs(state.cart.speed);
    player.stamina = Math.min(PLAYER.maxStamina, player.stamina + dt * 16);
    return;
  }
  const axis = input.axis();
  const length = Math.hypot(axis.x, axis.y);
  const wantSprint = input.sprinting() && length > 0 && player.stamina > 1;
  const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (wantSprint) player.stamina = Math.max(0, player.stamina - dt * 24);
  else player.stamina = Math.min(PLAYER.maxStamina, player.stamina + dt * 15);
  if (length > 0) {
    const dx = axis.x / length * speed * dt;
    const dy = axis.y / length * speed * dt;
    const beforeX = player.x;
    const beforeY = player.y;
    tryMove(player, dx, dy, PLAYER.radius);
    player.speedNow = distance(beforeX, beforeY, player.x, player.y) / Math.max(dt, 0.001);
    player.walkPhase += dt * (wantSprint ? 13 : 9.5);
    player.angle = Math.atan2(axis.y, axis.x);
    if (axis.x !== 0) player.facing = axis.x < 0 ? -1 : 1;
    player.stepT -= dt;
    if (player.stepT <= 0 && player.speedNow > 30) {
      player.stepT = wantSprint ? 0.24 : 0.34;
      state.particles.push({
        x: player.x + (rng() - 0.5) * 22, y: player.y + 8, z: 2,
        vx: (rng() - 0.5) * 26, vy: -8,
        life: 0.5, maxLife: 0.5, color: 'rgba(230,215,180,0.8)', size: 4,
      });
    }
  } else {
    player.speedNow = 0;
  }
  // Mouse aim: the courier faces the pointer when it is far from centre.
  const aimX = input.mouse.x - width / 2;
  const aimY = (input.mouse.y - height / 2) / WORLD.ySquash;
  if (Math.hypot(aimX, aimY) > 130 && input.mouse.down) {
    player.angle = Math.atan2(aimY, aimX);
    player.facing = aimX < 0 ? -1 : 1;
  }
}

function updateCartDriving(dt) {
  const cart = state.cart;
  const axis = input.axis();
  const throttle = -axis.y; // W drives forward, S brakes and reverses
  const steer = axis.x;
  const accel = throttle > 0 ? 330 : throttle < 0 ? -260 : 0;
  cart.speed += accel * dt;
  cart.speed -= cart.speed * (throttle === 0 ? 0.9 : 0.22) * dt;
  cart.speed = clamp(cart.speed, -PLAYER.cartReverse, PLAYER.cartSpeed);
  if (Math.abs(cart.speed) > 6) {
    const turnRate = 1.55 * clamp(Math.abs(cart.speed) / 260, 0.35, 1);
    cart.angle += steer * turnRate * dt * Math.sign(cart.speed);
  }
  const dx = Math.cos(cart.angle) * cart.speed * dt;
  const dy = Math.sin(cart.angle) * cart.speed * dt;
  const moved = tryMove(cart, dx, dy, 44);
  if (!moved) cart.speed *= 0.35;
  cart.wheel += cart.speed * dt / 32;
  if (Math.abs(cart.speed) > 190 && rng() < 0.65) {
    state.particles.push({
      x: cart.x - Math.cos(cart.angle) * 70 + (rng() - 0.5) * 40,
      y: cart.y - Math.sin(cart.angle) * 50 + 14, z: 4,
      vx: -Math.cos(cart.angle) * 60, vy: -14,
      life: 0.8, maxLife: 0.8, color: 'rgba(232,207,156,0.85)', size: 7,
    });
  }
  // The cart cheerfully bumps sprites aside.
  for (const sprite of state.sprites) {
    if (sprite.alive && Math.abs(cart.speed) > 160
      && distance(cart.x, cart.y, sprite.x, sprite.y) < 96) {
      hurtSprite(sprite, 2, cart.angle);
    }
  }
}

function swingLantern() {
  const player = state.player;
  if (player.mounted || player.swingCooldown > 0 || state.dialogue) return;
  player.swingT = 0.24;
  player.swingCooldown = PLAYER.swingCooldown;
  audio.swing();
  const aimX = input.mouse.x - width / 2;
  const aimY = (input.mouse.y - height / 2) / WORLD.ySquash;
  if (Math.hypot(aimX, aimY) > 60) {
    player.angle = Math.atan2(aimY, aimX);
    player.facing = aimX < 0 ? -1 : 1;
  }
  for (const sprite of state.sprites) {
    if (!sprite.alive) continue;
    const d = distance(player.x, player.y, sprite.x, sprite.y);
    if (d > PLAYER.swingReach + 26) continue;
    const toSprite = Math.atan2(sprite.y - player.y, sprite.x - player.x);
    let diff = Math.abs(toSprite - player.angle) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < PLAYER.swingArc / 2 || d < 52) hurtSprite(sprite, 1, toSprite);
  }
}

function hurtSprite(sprite, damage, angle) {
  sprite.hp -= damage;
  sprite.flash = 0.16;
  sprite.vx += Math.cos(angle) * 340;
  sprite.vy += Math.sin(angle) * 260;
  audio.hit();
  burst(sprite.x, sprite.y - 30, '#ff8a3d', 12, 150, 5);
  if (sprite.hp <= 0 && sprite.alive) {
    sprite.alive = false;
    sprite.respawnT = 45;
    burst(sprite.x, sprite.y - 30, '#ffc857', 30, 220, 6);
    floater(sprite.x, sprite.y - 70, 'sprite scattered!');
    const coins = 6 + Math.floor(rng() * 9);
    state.player.coins += coins;
    floater(sprite.x, sprite.y - 40, `+${coins} coins`, '#ffe9a8');
    audio.coin();
    gainXp(14);
    const step = currentStep();
    if (step && step.type === 'defeat') {
      state.questProgress += 1;
      if (state.questProgress >= step.count) {
        const heart = state.pickups.find((p) => p.kind === 'heart');
        if (heart) heart.taken = false;
        const dialogue = QUEST_DIALOGUE['choir:done'];
        say(dialogue.speaker, dialogue.text, () => advanceStep());
      } else {
        toast(`Ember sprites driven off: ${state.questProgress} / ${step.count}`, '', 2.4);
      }
    }
  }
}

function hurtPlayer(damage, fromX, fromY) {
  const player = state.player;
  if (player.hurtT > 0 || player.mounted) return;
  player.health -= damage;
  player.hurtT = PLAYER.hurtInvulnerable;
  audio.hurt();
  burst(player.x, player.y - 40, '#e4572e', 14, 160, 5);
  const angle = Math.atan2(player.y - fromY, player.x - fromX);
  tryMove(player, Math.cos(angle) * 54, Math.sin(angle) * 40, PLAYER.radius);
  if (player.health <= 0) {
    player.health = 0;
    state.screen = 'over';
  }
}

// ---- world simulation ----------------------------------------------------
function updateNpcs(dt) {
  for (const npc of state.npcs) {
    const step = currentStep();
    const isObjective = step && step.type === 'talk' && step.npc === npc.id;
    const nearPlayer = distance(npc.x, npc.y, state.player.x, state.player.y) < 150;
    if (isObjective || nearPlayer || state.dialogue) {
      npc.moving = false;
      if (nearPlayer) npc.facing = state.player.x < npc.x ? -1 : 1;
      continue;
    }
    npc.wait -= dt;
    if (npc.wait <= 0) {
      npc.tx = npc.home[0] + (rng() - 0.5) * npc.wander * 2;
      npc.ty = npc.home[1] + (rng() - 0.5) * npc.wander * 1.4;
      npc.wait = 2.5 + rng() * 4;
    }
    const d = distance(npc.x, npc.y, npc.tx, npc.ty);
    if (d > 12) {
      npc.moving = true;
      npc.walkPhase += dt * 8;
      const vx = (npc.tx - npc.x) / d * 62 * dt;
      const vy = (npc.ty - npc.y) / d * 62 * dt;
      npc.x += vx;
      npc.y += vy;
      if (Math.abs(vx) > 0.1) npc.facing = vx < 0 ? -1 : 1;
    } else {
      npc.moving = false;
    }
  }
  if (state.objective && state.objective.npc) state.refreshObjective();
}

function updateSprites(dt) {
  const player = state.player;
  for (const sprite of state.sprites) {
    sprite.flash = Math.max(0, sprite.flash - dt);
    if (!sprite.alive) {
      sprite.respawnT -= dt;
      if (sprite.respawnT <= 0 && !(currentStep() && currentStep().type === 'defeat')) {
        sprite.alive = true;
        sprite.hp = sprite.maxHp;
        sprite.x = sprite.homeX + (rng() - 0.5) * 300;
        sprite.y = sprite.homeY + (rng() - 0.5) * 220;
      }
      continue;
    }
    const d = distance(sprite.x, sprite.y, player.x, player.y);
    let vx = sprite.vx;
    let vy = sprite.vy;
    sprite.vx *= Math.pow(0.0018, dt);
    sprite.vy *= Math.pow(0.0018, dt);
    if (d < 430 && state.screen === 'play') {
      const speed = d < 90 ? 150 : 118;
      vx += (player.x - sprite.x) / Math.max(d, 1) * speed;
      vy += (player.y - sprite.y) / Math.max(d, 1) * speed;
    } else {
      const wander = Math.sin(state.time * 0.7 + sprite.seed);
      vx += Math.cos(wander * 2 + sprite.seed) * 34;
      vy += Math.sin(wander * 2) * 26;
      const homeD = distance(sprite.x, sprite.y, sprite.homeX, sprite.homeY);
      if (homeD > 380) {
        vx += (sprite.homeX - sprite.x) / homeD * 70;
        vy += (sprite.homeY - sprite.y) / homeD * 70;
      }
    }
    sprite.x = clamp(sprite.x + vx * dt, 80, WORLD.width - 80);
    sprite.y = clamp(sprite.y + vy * dt, 80, WORLD.height - 160);
    sprite.touchT = Math.max(0, sprite.touchT - dt);
    if (d < 56 && sprite.touchT <= 0 && !player.mounted) {
      sprite.touchT = 0.8;
      hurtPlayer(9, sprite.x, sprite.y);
    }
    if (rng() < 0.24) {
      state.particles.push({
        x: sprite.x + (rng() - 0.5) * 26, y: sprite.y - 16, z: 26 + rng() * 30,
        vx: (rng() - 0.5) * 30, vy: -26,
        life: 0.6, maxLife: 0.6, color: 'rgba(255,150,60,0.85)', size: 4,
      });
    }
  }
}

function updateWildlife(dt) {
  for (const animal of state.animals) {
    const playerD = distance(animal.x, animal.y, state.player.x, state.player.y);
    animal.wait -= dt;
    if (playerD < 190) {
      animal.tx = animal.x + (animal.x - state.player.x) * 2.4;
      animal.ty = animal.y + (animal.y - state.player.y) * 2.4;
      animal.wait = 1.2;
    } else if (animal.wait <= 0) {
      animal.tx = clamp(animal.x + (rng() - 0.5) * 520, 120, WORLD.width - 120);
      animal.ty = clamp(animal.y + (rng() - 0.5) * 380, 120, WORLD.height - 260);
      animal.wait = 3 + rng() * 5;
    }
    const d = distance(animal.x, animal.y, animal.tx, animal.ty);
    const speed = animal.kind === 'deer' ? (playerD < 190 ? 250 : 84) : (playerD < 190 ? 215 : 70);
    if (d > 16 && !isWater(animal.tx, animal.ty)) {
      animal.moving = true;
      animal.phase += dt * (animal.kind === 'deer' ? 11 : 13);
      animal.x += (animal.tx - animal.x) / d * speed * dt;
      animal.y += (animal.ty - animal.y) / d * speed * dt;
      animal.facing = animal.tx < animal.x ? -1 : 1;
    } else {
      animal.moving = false;
      animal.phase += dt * 2;
    }
  }
  for (const bird of state.birds) {
    bird.x += bird.vx * dt;
    bird.y += Math.sin(state.time * 0.5 + bird.seed) * 22 * dt;
    if (bird.x > WORLD.width + 120) {
      bird.x = -120;
      bird.y = rng() * WORLD.height;
    }
  }
}

function updatePickups() {
  const player = state.player;
  for (const pickup of state.pickups) {
    if (pickup.taken) continue;
    if (distance(player.x, player.y, pickup.x, pickup.y) > 58) continue;
    pickup.taken = true;
    burst(pickup.x, pickup.y - 24, pickup.kind === 'shard' ? '#37d0c0' : '#ffc857', 20, 160, 5);
    if (pickup.kind === 'shard') {
      player.shards += 1;
      audio.pickup();
      const step = currentStep();
      if (step && step.type === 'collect' && step.item === 'shard') {
        state.questProgress += 1;
        toast(`✦ Lantern shard ${state.questProgress} / ${step.count}`, 'It hums a soft teal note', 2.6);
        if (state.questProgress >= step.count) advanceStep();
        else state.refreshObjective();
      } else {
        floater(pickup.x, pickup.y - 60, 'lantern shard');
      }
    } else if (pickup.kind === 'postcard') {
      player.postcards += 1;
      player.coins += 15;
      audio.pickup();
      toast(`✉ Postcard found — ${player.postcards} / 12`, 'A painted view of the vale · +15 coins', 3.6);
      gainXp(18);
    } else if (pickup.kind === 'heart') {
      audio.beaconLit();
      toast('♥ The Heart Lantern', 'Carry it north to the Sky Shrine', 4.4);
      const step = currentStep();
      if (step && step.type === 'collect' && step.item === 'heart') advanceStep();
    } else if (pickup.kind === 'coin') {
      player.coins += 8;
      audio.coin();
    } else if (pickup.kind === 'tonic') {
      player.tonics += 1;
      audio.pickup();
      floater(pickup.x, pickup.y - 60, '+1 tonic', '#ff9a8a');
    }
    saveGame();
  }
}

function updateDiscovery() {
  let nearest = null;
  let nearestD = Infinity;
  for (const place of LANDMARKS) {
    const d = distance(state.player.x, state.player.y, place.x, place.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = place;
    }
    if (d < place.r && !state.discovered.has(place.id)) {
      state.discovered.add(place.id);
      toast(`✦ ${place.name} discovered`, `${state.discovered.size} of ${LANDMARKS.length} places found`, 4);
      audio.discover();
      gainXp(16);
      saveGame();
    }
  }
  state.currentPlace = nearest && nearestD < nearest.r + 190 ? nearest.name : 'The Ember Road';
}

function updateQuestTriggers() {
  const step = currentStep();
  if (!step || state.dialogue) return;
  const player = state.player;
  if (step.type === 'reach' && distance(player.x, player.y, step.x, step.y) < step.r) {
    const quest = QUESTS[state.questIndex];
    if (quest.id === 'shrine') {
      state.heartPlaced = true;
      audio.beaconLit();
      burst(1720, 300, '#ffc857', 70, 300, 7);
      const dialogue = QUEST_DIALOGUE['shrine:done'];
      say(dialogue.speaker, dialogue.text, () => {
        completeQuest();
        state.screen = 'won';
        state.endingT = 0;
      });
    } else {
      toast('◆ Arrived', step.label, 2.6);
      audio.pickup();
      advanceStep();
    }
  }
}

// ---- interaction ---------------------------------------------------------
function computeInteraction() {
  state.interactLabel = null;
  state.interactAction = null;
  if (state.screen !== 'play' || state.dialogue || state.showMap) return;
  const player = state.player;
  const step = currentStep();
  // Beacons first: they are the chapter goal when unlit.
  for (const beacon of BEACONS) {
    if (!state.beaconsLit.has(beacon.id)
      && distance(player.x, player.y, beacon.x, beacon.y) < 190) {
      state.interactLabel = `[E] Light ${beacon.label}`;
      state.interactAction = () => lightBeacon(beacon);
      return;
    }
  }
  if (player.mounted) {
    if (Math.abs(state.cart.speed) < 130) {
      state.interactLabel = '[E] Step down from the sail-cart';
      state.interactAction = () => {
        player.mounted = false;
        player.x = state.cart.x + 70;
        player.y = state.cart.y + 34;
        audio.splash();
      };
    }
    return;
  }
  for (const npc of state.npcs) {
    if (distance(player.x, player.y, npc.x, npc.y) < 118) {
      state.interactLabel = `[E] Talk to ${npc.name}`;
      state.interactAction = () => talkTo(npc);
      return;
    }
  }
  if (distance(player.x, player.y, state.cart.x, state.cart.y) < 132) {
    state.interactLabel = '[E] Climb into the sail-cart';
    state.interactAction = () => {
      player.mounted = true;
      state.cart.speed = 0;
      audio.pickup();
      toast('⛵ Sail-cart', 'W/S drive · A/D steer · the wind does the rest', 3.2);
      if (step && step.type === 'mount') advanceStep();
    };
    return;
  }
  const shrine = landmarkById('shrine');
  if (distance(player.x, player.y, shrine.x, shrine.y) < 190) {
    state.interactLabel = '[E] Read the shrine inscription';
    state.interactAction = () => say('Sky Shrine inscription',
      '“Here the first light was hung, so that no courier walks the Ember Road in darkness. Town, mill, harbor, tower, peak — one road, one light, carried hand to hand.”');
  }
}

function talkTo(npc) {
  const quest = QUESTS[state.questIndex];
  const step = currentStep();
  if (quest && step && step.type === 'talk' && step.npc === npc.id) {
    const key = `${quest.id}:${state.questStep}`;
    const dialogue = QUEST_DIALOGUE[key];
    if (dialogue) {
      say(dialogue.speaker, dialogue.text, () => advanceStep());
      return;
    }
    say(`${npc.name} · ${npc.role}`, 'Safe roads, courier. The ◆ marker knows the way.', () => advanceStep());
    return;
  }
  const line = npc.lines[Math.floor(rng() * npc.lines.length)];
  say(`${npc.name} · ${npc.role}`, line);
}

function lightBeacon(beacon) {
  state.beaconsLit.add(beacon.id);
  audio.beaconLit();
  burst(beacon.x, beacon.y - 200, '#ffc857', 56, 280, 7);
  toast(`🔥 ${beacon.label} lit`, `${state.beaconsLit.size} of 3 beacons burning`, 4.2);
  gainXp(30);
  const step = currentStep();
  if (step && step.type === 'beacon' && step.beacon === beacon.id) {
    if (state.beaconsLit.size >= 3) {
      const dialogue = QUEST_DIALOGUE['beacons:done'];
      say(dialogue.speaker, dialogue.text, () => advanceStep());
    } else {
      advanceStep();
    }
  }
  saveGame();
}

// ---- camera --------------------------------------------------------------
function updateCamera(dt) {
  const player = state.player;
  if (input.wheel !== 0) {
    state.camera.zoom = clamp(state.camera.zoom * (input.wheel > 0 ? 0.9 : 1.11), CAMERA.minZoom, CAMERA.maxZoom);
  }
  const target = player.mounted ? state.cart : player;
  const lead = player.mounted ? clamp(state.cart.speed * 0.32, -70, 150) : 34;
  const goalX = target.x + Math.cos(player.angle) * lead;
  const goalY = target.y + Math.sin(player.angle) * lead * 0.7 - 36;
  const t = 1 - Math.exp(-CAMERA.followLerp * dt);
  state.camera.camX += (goalX - state.camera.camX) * t;
  state.camera.camY += (goalY - state.camera.camY) * t;
}

// ---- screens and input handling -----------------------------------------
function handleTitleInput() {
  const items = state.hasSave ? 3 : 2;
  if (input.wasPressed('w', 'arrowup')) {
    state.titleChoice = (state.titleChoice + items - 1) % items;
    audio.dialogue();
  }
  if (input.wasPressed('s', 'arrowdown')) {
    state.titleChoice = (state.titleChoice + 1) % items;
    audio.dialogue();
  }
  const confirm = input.wasPressed('enter', 'e', ' ') || input.mouse.clicked;
  if (state.showHelp) {
    if (confirm || input.wasPressed('escape')) state.showHelp = false;
    return;
  }
  if (!confirm) return;
  audio.ensure();
  if (state.hasSave && state.titleChoice === 0) {
    if (loadGame()) {
      state.screen = 'play';
      toast('✦ Welcome back, courier', 'The route resumes where you left it', 3.6);
    } else {
      newJourney();
    }
  } else if (state.titleChoice === items - 1) {
    state.showHelp = true;
  } else {
    newJourney();
  }
}

function handlePlayInput() {
  if (input.wasPressed('n')) {
    const muted = audio.toggleMute();
    toast(muted ? 'Sound off' : 'Sound on', '', 1.8);
  }
  if (input.wasPressed('m')) {
    state.showMap = !state.showMap;
    audio.dialogue();
    return;
  }
  if (state.showMap) {
    if (input.wasPressed('escape', 'e') || input.mouse.clicked) state.showMap = false;
    return;
  }
  if (input.wasPressed('escape', 'p')) {
    state.screen = 'pause';
    return;
  }
  if (state.dialogue) {
    if (input.wasPressed('e', 'enter', ' ') || input.mouse.clicked) {
      const dialogue = state.dialogue;
      if (dialogue.chars < dialogue.text.length) {
        dialogue.chars = dialogue.text.length;
      } else {
        state.dialogue = null;
        if (dialogue.onDone) dialogue.onDone();
      }
    }
    return;
  }
  if (input.wasPressed('e') && state.interactAction) {
    audio.ensure();
    state.interactAction();
    return;
  }
  if (input.wasPressed('f', ' ') || input.mouse.clicked) {
    audio.ensure();
    swingLantern();
  }
  if (input.wasPressed('q')) {
    const player = state.player;
    if (player.tonics > 0 && player.health < PLAYER.maxHealth) {
      player.tonics -= 1;
      player.health = Math.min(PLAYER.maxHealth, player.health + 45);
      audio.pickup();
      burst(player.x, player.y - 40, '#ff9a8a', 18, 130, 5);
      floater(player.x, player.y - 80, '+45 health', '#ffb3a3');
    } else {
      toast(player.tonics > 0 ? 'Already at full health' : 'No tonics left', 'Sprites sometimes drop supplies', 2.2);
    }
  }
}

function update(dt) {
  state.time += dt;
  if (state.toast) {
    state.toast.life -= dt;
    if (state.toast.life <= 0) state.toast = null;
  }
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z = Math.max(0, (particle.z || 0) + 36 * dt);
    particle.vx *= Math.pow(0.02, dt);
    particle.vy *= Math.pow(0.02, dt);
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const floaterItem of state.floaters) {
    floaterItem.life -= dt;
    floaterItem.rise += 42 * dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.screen === 'title') {
    // A slow establishing pan over Emberwick behind the title.
    state.camera.camX = 950 + Math.sin(state.time * 0.07) * 260;
    state.camera.camY = 1120 + Math.cos(state.time * 0.05) * 130;
    state.camera.zoom = 0.8;
    state.dayPhase = DAY.startPhase;
    state.updateDaylight();
    updateNpcs(dt);
    updateWildlife(dt);
    handleTitleInput();
    return;
  }
  if (state.screen === 'pause') {
    if (input.wasPressed('escape', 'p', 'e')) state.screen = 'play';
    if (input.wasPressed('m')) {
      state.screen = 'play';
      state.showMap = true;
    }
    if (input.wasPressed('r')) {
      state.player.x = 820;
      state.player.y = 1360;
      state.player.mounted = false;
      state.screen = 'play';
      toast('✦ Emberwick Town', 'Back at the fountain', 2.6);
    }
    return;
  }
  if (state.screen === 'over') {
    if (input.wasPressed('e', 'enter', ' ') || input.mouse.clicked) {
      state.player.health = PLAYER.maxHealth;
      state.player.x = 820;
      state.player.y = 1360;
      state.player.mounted = false;
      state.player.coins = Math.max(0, state.player.coins - 15);
      state.screen = 'play';
      toast('✦ Emberwick Town', 'Mira patched you up (−15 coins)', 3.6);
      saveGame();
    }
    return;
  }
  if (state.screen === 'won') {
    state.endingT += dt;
    state.fireworkT -= dt;
    if (state.fireworkT <= 0) {
      state.fireworkT = 0.55;
      const colors = ['#ffc857', '#37d0c0', '#ff8fab', '#ff8a3d', '#c39bd3'];
      burst(state.player.x + (rng() - 0.5) * 900, state.player.y - 260 - rng() * 200,
        colors[Math.floor(rng() * colors.length)], 42, 300, 6);
      audio.coin();
    }
    updatePlayer(dt);
    updateNpcs(dt);
    updateWildlife(dt);
    updateCamera(dt);
    if (state.endingT > 2.4 && (input.wasPressed('e', 'enter') || input.mouse.clicked)) {
      state.screen = 'play';
      toast('✦ Free roam', 'Postcards and places still wait to be found', 4);
    }
    return;
  }
  // Play.
  state.dayPhase = (state.dayPhase + dt / DAY.cycleSeconds) % 1;
  state.updateDaylight();
  state.rainT -= dt;
  if (state.rainT <= 0) {
    state.raining = !state.raining && rng() < 0.45;
    state.rainT = state.raining ? 55 + rng() * 50 : 130 + rng() * 160;
    if (state.raining) toast('☂ Rain over the vale', 'The roads shine; the cart sails faster', 3.4);
  }
  if (state.dialogue) state.dialogue.chars += dt * 68;
  handlePlayInput();
  if (state.screen !== 'play') return;
  updatePlayer(dt);
  updateNpcs(dt);
  updateSprites(dt);
  updateWildlife(dt);
  updatePickups();
  updateDiscovery();
  updateQuestTriggers();
  computeInteraction();
  updateCamera(dt);
  audio.ambient(dt, state.daylight);
  state.saveT -= dt;
  if (state.saveT <= 0) {
    state.saveT = 12;
    saveGame();
  }
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, state, width, height);
  if (state.screen === 'title') drawTitle(ctx, state, width, height);
  else drawHud(ctx, state, width, height);
}

// Screenshot staging hook (see shots.js); inert in normal play.
const shotParam = new URLSearchParams(window.location.search).get('shot');
state.refreshObjective();
state.updateDaylight();
if (shotParam) {
  state.discovered.add('town');
  applyShot(state, shotParam);
  // Freeze the staged moment: render a few frames for particles and smoke,
  // then hold still so the capture is sharp.
  state.time = 12.5;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotParam) update(dt);
  else {
    state.time += dt * 0.12;
    if (state.dialogue) state.dialogue.chars += dt * 68;
    updateWildlife(dt * 0.4);
    computeInteraction();
  }
  draw();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
