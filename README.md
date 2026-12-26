# lantern-vale-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/2425915894lxy-jpg/lantern-vale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/2425915894lxy-jpg/lantern-vale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Vale — Courier of the Ember Road** is an original open-world game
that runs in a desktop browser from static files, with no network requests
and no dependencies. You are the vale's courier: cross a living valley on
foot and by sail-cart, deliver parcels along the Ember Road, gather fallen
lantern shards, light three guide-beacons, quiet the ember sprites in the
Sunken Choir Ruins, and carry the Heart Lantern home to the Sky Shrine.

## The world

- One continuous vale (3400 × 2500) with twelve named places to discover:
  Emberwick Town, Old Saffron Mill, Whisperpine Wood, Gullcry Harbor,
  Tidecall Light, Mirror Lake, Crystal Hollow, the Sunken Choir Ruins,
  the Astronomer Tower, Emberpeak, the Amber Dunes and the Sky Shrine.
- Roads that match the parchment map, a dotted courier route to your
  objective, a compass, a circular minimap and a full map (M).
- A six-chapter quest route that walks you across the whole map, townsfolk
  with dialogue, ember-sprite combat, deer, rabbits and birds, a day/night
  cycle with lantern glow, passing rain, and twelve hidden postcards.
- Travel on foot (sprint, stamina) or drive the sail-cart: steer, drift,
  raise dust and bump sprites aside on the long roads.
- Procedural WebAudio sound — chimes, swings, birdsong, crickets, wind —
  with no audio files. Progress saves to localStorage.

## Controls

| Action | Keys |
| --- | --- |
| Move | W A S D / arrow keys |
| Sprint | Shift |
| Talk / light beacon / drive | E |
| Swing lantern | F, Space, or mouse click (mouse aims) |
| Drink tonic | Q |
| Map | M |
| Zoom | Mouse wheel |
| Pause / mute | Esc or P / N |

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`. Node 22.18+ runs the entry hand-in program:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; everything it loads is under `game/`
- `game/src/main.js` — game loop, rules, quests, combat, saving
- `game/src/world.js` — geography, landmarks, roads, painted terrain
- `game/src/render.js` — oblique-projection drawing of the vale
- `game/src/hud.js` — status, compass, minimap, full map, dialogue, title
- `game/src/quests.js` — the six chapters, townsfolk and their lines
- `game/src/input.js`, `audio.js`, `config.js`, `random.js`, `shots.js`
- `main.ts` — copies `game/` and `screenshots/` to the output and writes
  `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (`?shot=cover|cart|map|night`
  stages each moment in the game's own code)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
