// The story of the vale: a six-chapter courier route that walks the player
// across the whole map — on foot first, then by sail-cart — plus the people
// who live along it and what they say.

export const QUESTS = [
  {
    id: 'parcel',
    chapter: 'Chapter 1 · First Delivery',
    title: 'A parcel for the miller',
    giver: 'mira',
    brief: 'Mira the postmistress has a parcel of saffron seed for Old Tomas at the windmill, north-east up the Ember Road.',
    steps: [
      { type: 'talk', npc: 'mira', label: 'Speak with Mira in Emberwick Town' },
      { type: 'reach', x: 1420, y: 880, r: 130, label: 'Carry the parcel to Old Saffron Mill' },
      { type: 'talk', npc: 'tomas', label: 'Hand the parcel to Old Tomas' },
    ],
    reward: { coins: 30, xp: 40 },
  },
  {
    id: 'shards',
    chapter: 'Chapter 2 · Whisperpine',
    title: 'Five fallen lanterns',
    giver: 'tomas',
    brief: 'Last night\'s wind shook five lantern shards loose in Whisperpine Wood. Gather them before the ember sprites do.',
    steps: [
      { type: 'collect', item: 'shard', count: 5, label: 'Gather lantern shards in Whisperpine Wood' },
      { type: 'talk', npc: 'tomas', label: 'Bring the shards back to Old Tomas' },
    ],
    reward: { coins: 45, xp: 60 },
  },
  {
    id: 'crates',
    chapter: 'Chapter 3 · The Long Road South',
    title: 'Crates for Gullcry',
    giver: 'tomas',
    brief: 'The mill\'s flour must reach Gullcry Harbor before the tide turns. Take the sail-cart — the road south is long on foot.',
    steps: [
      { type: 'mount', label: 'Climb into the sail-cart by the mill (E)' },
      { type: 'reach', x: 1180, y: 2050, r: 190, label: 'Drive the flour to Gullcry Harbor' },
      { type: 'talk', npc: 'bea', label: 'Report to Captain Bea' },
    ],
    reward: { coins: 70, xp: 80 },
  },
  {
    id: 'beacons',
    chapter: 'Chapter 4 · Three Lights',
    title: 'Light the way home',
    giver: 'bea',
    brief: 'A storm is coming off the sea. Light the three guide-beacons — Tidecall Light, the Astronomer Tower and Emberpeak — so every boat and cart finds home.',
    steps: [
      { type: 'beacon', beacon: 'lighthouse', label: 'Light Tidecall Light (west shore)' },
      { type: 'beacon', beacon: 'tower', label: 'Light the Astronomer Tower (north-east)' },
      { type: 'beacon', beacon: 'peak', label: 'Light the Emberpeak beacon' },
    ],
    reward: { coins: 90, xp: 110 },
  },
  {
    id: 'choir',
    chapter: 'Chapter 5 · The Sunken Choir',
    title: 'Quiet the ember sprites',
    giver: 'bea',
    brief: 'Ember sprites have nested in the Sunken Choir Ruins and scatter every traveller on the east road. Swing your lantern (F or click) and drive off six of them.',
    steps: [
      { type: 'defeat', count: 6, label: 'Drive off ember sprites at the ruins' },
      { type: 'collect', item: 'heart', count: 1, label: 'Take the Heart Lantern from the choir stone' },
    ],
    reward: { coins: 110, xp: 140 },
  },
  {
    id: 'shrine',
    chapter: 'Chapter 6 · The Ember Road\'s End',
    title: 'Carry the Heart home',
    giver: null,
    brief: 'The Heart Lantern belongs in the Sky Shrine above the mill, where its light can be seen from every road in the vale.',
    steps: [
      { type: 'reach', x: 1720, y: 400, r: 150, label: 'Carry the Heart Lantern to the Sky Shrine' },
    ],
    reward: { coins: 200, xp: 220 },
  },
];

export const NPCS = [
  {
    id: 'mira', name: 'Mira', role: 'Postmistress of Emberwick',
    x: 830, y: 1210, home: [830, 1210], wander: 90,
    coat: '#c9503c', hat: '#7a2e22', skin: '#f2c49b',
    lines: [
      'Every road in the vale starts at my counter, courier.',
      'The Ember Road runs north to the mill, south to the harbor, east to the ruins. Mind the sprites.',
      'Press M for your map — I drew the route myself.',
    ],
  },
  {
    id: 'tomas', name: 'Old Tomas', role: 'Miller of Saffron Mill',
    x: 1330, y: 850, home: [1330, 850], wander: 80,
    coat: '#2e6f9e', hat: '#e8cf9c', skin: '#e0aa7e',
    lines: [
      'Saffron seed! The mill sails will smell of spice all spring.',
      'The sail-cart by the fence is yours whenever the road is long. E to climb in.',
      'Shards glow teal in the pines. Follow the sparkle, not the whispering.',
    ],
  },
  {
    id: 'bea', name: 'Captain Bea', role: 'Harbor master of Gullcry',
    x: 1180, y: 2110, home: [1180, 2110], wander: 110,
    coat: '#1f7a72', hat: '#14524d', skin: '#b97a52',
    lines: [
      'Tide, wind and gossip — I keep all three on schedule.',
      'Tidecall Light west, the tower north-east, Emberpeak beyond. Three lights, one safe vale.',
      'Sprites hate a swung lantern. F, or click, and mean it.',
    ],
  },
  {
    id: 'pip', name: 'Pip', role: 'Townsfolk & kite enthusiast',
    x: 720, y: 1330, home: [720, 1330], wander: 170,
    coat: '#e08a2e', hat: '#c9503c', skin: '#f2c49b',
    lines: [
      'I found a postcard by Mirror Lake! There are twelve hidden in the vale.',
      'Sprint with Shift, but watch your breath. Q drinks a tonic.',
      'The crystal hollow sings when the wind is right. East, past the bridge.',
    ],
  },
  {
    id: 'sana', name: 'Sana', role: 'Astronomer\'s apprentice',
    x: 2520, y: 700, home: [2520, 700], wander: 120,
    coat: '#7a4a8c', hat: '#4a2e5c', skin: '#e0aa7e',
    lines: [
      'From the tower you can see the whole vale: lake, dunes, even the shrine.',
      'Beacons first, stargazing after. That is the rule.',
      'Emberpeak ash makes the best ink. Do not tell the peak I said so.',
    ],
  },
  {
    id: 'odo', name: 'Odo', role: 'Dune trader',
    x: 2650, y: 1880, home: [2650, 1880], wander: 130,
    coat: '#b07f4c', hat: '#f6e3c2', skin: '#8c5a36',
    lines: [
      'Amber, dates, and directions. The directions are free.',
      'The east road loops back by the lake shore. A fine drive at dusk.',
      'Cacti bloom after rain. Everything here waits for rain.',
    ],
  },
];

// Dialogue shown when a quest step turns on talking to someone.
export const QUEST_DIALOGUE = {
  'parcel:0': {
    speaker: 'Mira · Postmistress',
    text: 'There you are, courier! A parcel of saffron seed for Old Tomas at the windmill, north-east up the Ember Road. Follow the dotted route on your map (M) — and take the long way home if the vale is showing off.',
  },
  'parcel:2': {
    speaker: 'Old Tomas · Miller',
    text: 'Saffron seed, delivered warm from the road! You have the courier\'s stride. Listen — last night\'s wind shook five lantern shards loose in Whisperpine Wood, north-west of here. Gather them before the ember sprites nest in the glow.',
  },
  'shards:1': {
    speaker: 'Old Tomas · Miller',
    text: 'Five shards, still humming. The mill owes you. One more favour: three sacks of flour must reach Captain Bea at Gullcry Harbor, far south, before the tide turns. Take my sail-cart by the fence — E to climb in, and hold on when the sail catches.',
  },
  'crates:2': {
    speaker: 'Captain Bea · Harbor master',
    text: 'Flour, on time, and the cart still has both wheels. But look at that sky, courier — a storm is coming off the sea. Light the three guide-beacons: Tidecall Light on the west shore, the Astronomer Tower north-east, and Emberpeak beyond it. Every boat and cart home safe, that is the job.',
  },
  'beacons:done': {
    speaker: 'Captain Bea · Harbor master',
    text: 'Three lights burning over the vale — beautiful work. One last trouble: ember sprites have nested in the Sunken Choir Ruins on the east road and scatter every traveller. Drive off six with your lantern, and bring me word of what they were guarding.',
  },
  'choir:done': {
    speaker: 'The Choir Stone',
    text: 'Where the last sprite fled, something warm remains: the Heart Lantern, first light of the vale. It belongs in the Sky Shrine above the mill, where every road can see it. Carry it home, courier.',
  },
  'shrine:done': {
    speaker: 'Sky Shrine',
    text: 'The Heart Lantern takes its place, and the whole vale answers — town, harbor, tower and peak, light calling to light along the Ember Road. The route is yours now, courier. Free roam: find the twelve postcards, or simply drive into the dusk.',
  },
};

// Hidden postcards: twelve painted views scattered off the beaten road.
export const POSTCARDS = [
  [420, 420], [980, 420], [1500, 520], [2180, 420], [2920, 900], [3080, 1500],
  [2860, 2220], [2140, 2260], [1420, 2260], [380, 1760], [380, 980], [2380, 1240],
];

// Lantern shards for chapter 2, glowing among the pines.
export const SHARDS = [
  [480, 430], [660, 380], [790, 560], [540, 660], [720, 720],
];

// Ember sprite nests: the ruins host the chapter fight, the hollow and the
// dunes keep a few strays for free-roam travellers.
export const SPRITE_NESTS = [
  { x: 2280, y: 1580, count: 8, spread: 260 },
  { x: 2050, y: 1020, count: 3, spread: 200 },
  { x: 2720, y: 1960, count: 3, spread: 240 },
  { x: 620, y: 520, count: 2, spread: 220 },
];

export const BEACONS = [
  { id: 'lighthouse', x: 560, y: 2180, label: 'Tidecall Light' },
  { id: 'tower', x: 2620, y: 620, label: 'Astronomer Tower' },
  { id: 'peak', x: 3050, y: 420, label: 'Emberpeak' },
];
