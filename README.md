[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/tukiyatlampu/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/tukiyatlampu/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# EMBERVALE — Survive 7 Nights in the Ashenwood Vale

A complete original 2D top-down survival game. Rin, the last warden, wakes in
the Ashenwood Vale with nothing but an axe-hand and a cold sky. Gather what the
forest gives, build a fire before dark, and hold back the pack for 7 nights.

## The game

- **7 nights to win** — 120-second days (dawn / day / dusk / night), clock, weather
  (clear / rain / fog) that changes what is safe.
- **3 vitals with numbers** — HP, hunger, warmth (+ stamina). Hunger drains
  always; warmth drains at night and in rain; a lit warden fire restores both.
- **4 gatherables, 98 nodes** — pine (wood), flint boulder (stone + flint),
  emberberry bush (food), flax tuft (fiber). Nodes regrow after 45 s.
- **6 recipes** — Warden Fire, Bough Shelter, Stone Axe, Vale Spear, Resin Torch,
  Flax Bandage. Fire and shelter are placed in the world; tools change gather
  speed, damage, and cold resistance.
- **3 predators** — Grey Wolf (packs of 2–5 each night, alpha from night 3),
  Ember Fox (steals food by day). Wolves avoid firelight, hunt below 40 HP,
  flee at dawn. Predator watch lists each one with state, distance, and HP.
- **Dense HUD** — stats, threat ladder (CALM / WARY / HUNTED / BESIEGED),
  6 objectives, 8-slot inventory, crafting list with costs, event log, vale
  minimap, and a measured end-of-run debrief (days, gathers, builds, kills,
  damage taken, rank stamp).

## Play

WASD / arrows move · Shift sprint · hold E gather · click attack / place ·
C craft, 1–6 choose recipe · Q eat · B bandage · P pause · M mute · R restart.
Click or press Enter on the title screen to begin.

## Run it

```sh
node serve.ts        # http://localhost:8080
node test-sim.mjs    # headless simulation tests, no browser needed
```

No build step, no network requests, no libraries. All art is drawn in code
(canvas 2D); all sound is synthesized (WebAudio). Static files under `game/`.

## Files

- `main.ts` — Node 22 entrypoint: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/index.html` + `game/src/*.js` — the game, one job per file:
  `config`, `random`, `input`, `audio`, `world`, `player`, `creatures`,
  `render`, `shots`, `main`.
- `screenshots/` — 4 real headless-Chrome renders of the game's own code
  (day / night / craft / win debrief). First by name is the cover.
- `test-sim.mjs` — 30 headless simulation checks (world gen, gathering,
  crafting, building, eating, wolf packs, combat, vitals, win/lose, shots).

Made for the make.fun bounty `best-survival-game-20261130-2200`. MIT license.
