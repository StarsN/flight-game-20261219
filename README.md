# flight-game-20261219

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/StarsN/flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/StarsN/flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**SKYLANE ATLAS — 12 Routes · 6 Aircraft · 18 Missions · 40 Sky Rings.** A complete
browser flight game over an 8-island archipelago: chase and cockpit cameras with lit
instruments (speed/altitude tapes, heading compass, artificial horizon, six-pack gauges,
atlas minimap), ring courses, parachute cargo drops, photo-beacon surveys and graded
runway landings — with throttle/stall/fuel/hull discipline, storm gusts, golden-hour,
night-mail aurora and procedural engine/wind audio. Zero dependencies, zero network:
plain canvas + ES modules under `game/`, deterministic seeded world.

## Run it

```sh
node serve.ts
# open http://localhost:8080 — autopilot flies the demo, ENTER takes the controls
```

Hand in / verify the dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

Cover: golden-hour ring threading in the Viper V-9. Then the Night Owl cockpit on a
lantern-lit night approach, a storm slalom in the Albatross, and a gear-down final
approach to Coral Cay — all real renders of `game/` (`?shot=cover|cockpit|storm|landing`).

## Controls

- **W / S** throttle · **↑ / ↓** climb / descend · **A D / ← →** bank · mouse drag steers
- **G** gear · **V** flaps · **X** air brake · **B** drop cargo · **F** photograph beacon
- **C** chase/cockpit camera · **H** hangar (1–6 choose aircraft) · **Tab** next mission
- **P** pause · **R** restart · **M** mute

## The atlas

- **6 aircraft** — Kestrel K-2 trainer, Albatross A-7 courier, Viper V-9 jet, Mule M-4
  cargo hauler, Dart D-1 racer, Night Owl N-3 night-mail jet, each with its own speed,
  turn, climb, fuel, hull and stall numbers.
- **12 routes / 18 missions** — ring slaloms, cargo lifts, photo surveys, crosswind and
  night landings, and the Atlas Championship, across clear, golden, storm and night
  weather with par-time gold/silver/bronze medals and combo scoring.
- **8 islands** with heightfield terrain, beaches, forests, towns with lit windows,
  runways with centreline, threshold, edge and PAPI lights, traffic and contrails.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
