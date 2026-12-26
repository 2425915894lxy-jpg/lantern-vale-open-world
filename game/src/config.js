// Lantern Vale — shared tuning constants for the whole game.
// One clear job: every magic number the other modules agree on lives here.

export const WORLD = {
  width: 3400,          // world units, west to east
  height: 2500,         // world units, north to south
  ySquash: 0.74,        // oblique projection: ground depth is compressed
  edgeMargin: 70,       // how close the courier may walk to the world rim
};

export const PLAYER = {
  radius: 20,
  walkSpeed: 235,
  sprintSpeed: 355,
  cartSpeed: 560,
  cartReverse: 190,
  maxHealth: 100,
  maxStamina: 100,
  swingReach: 92,
  swingArc: 1.9,        // radians of lantern swing coverage
  swingCooldown: 0.34,
  hurtInvulnerable: 0.9,
};

export const CAMERA = {
  defaultZoom: 1.0,
  minZoom: 0.62,
  maxZoom: 1.55,
  followLerp: 5.2,      // per-second exponential follow rate
  lookAhead: 90,        // pixels the camera leans toward travel
};

export const DAY = {
  cycleSeconds: 420,    // a full dawn-to-dawn day in seven minutes
  startPhase: 0.18,     // begin mid-morning, golden and readable
};

export const COLORS = {
  ink: '#2b2135',
  parchment: '#fff3d6',
  parchmentEdge: '#d9a75f',
  ember: '#ff8a3d',
  emberDeep: '#e4572e',
  teal: '#1f7a72',
  tealDeep: '#14524d',
  gold: '#ffc857',
  skyTop: '#8fd0e8',
  night: '#1c2340',
};

export const SAVE_KEY = 'lantern-vale-save-v1';
