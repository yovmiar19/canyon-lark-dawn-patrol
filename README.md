# Canyon Lark — Dawn Patrol

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/yovmiar19/canyon-lark-dawn-patrol/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/yovmiar19/canyon-lark-dawn-patrol/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A golden-hour biplane flight game for the browser. Thread **eight golden
rings** down a turquoise river winding through layered red mesas — past a
lamplit village, under a suspension bridge, around striped balloons and a
turning windmill — then put the Lark down on the lamplit plateau strip before
the fuel runs dry.

![Cover: the Lark chasing the first golden ring](screenshots/1-cover.jpg)

## Fly

- **W / S** pitch · **A / D** bank and turn · **Shift / Ctrl** (or mouse
  wheel) throttle · **mouse** steers gently
- **C** cockpit with lit gauges · **R** reset · **P** pause
- Bank-to-turn physics, a real stall with wing-rock, crosswind gusts off the
  mesas, fuel burn that punishes full throttle, hull damage from mesa walls,
  balloons and rough ground, and a landing judged on alignment, descent
  rate, speed and bank.
- Chase and cockpit cameras, compass strip, river-chart minimap, ring
  direction arrow, procedural WebAudio engine/wind/chimes — no audio files,
  no network requests, everything vendored under `game/`.

## Run

```sh
node serve.ts        # play at http://localhost:8123
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in build
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` via the kit's
`vendor/makefun-game.ts`. Three.js r158 is vendored at
`game/vendor/three.min.js` (MIT).

## Layout

- `game/src/world.js` — canyon terrain, river, mesas, village, bridge,
  balloons, rings, plateau runway
- `game/src/aircraft.js` — the red-and-cream biplane and its pilot
- `game/src/flight.js` — flight model, stall, fuel, ground contact
- `game/src/hud.js` — HUD readouts, compass, minimap, cockpit gauges
- `game/src/audio.js` — procedural engine, wind and chimes
- `game/src/main.js` — boot, cameras, mission logic, screenshot poses

MIT licensed. Built for the make.fun best-flight-game bounty.
