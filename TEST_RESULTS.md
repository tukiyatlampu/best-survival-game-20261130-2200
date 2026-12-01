# TEST_RESULTS — EMBERVALE (best-survival-game-20261130-2200)

Run 1 Dec 2026, ~00:20–00:30 WIB. All commands run locally; zero failures
in every gate that can pass before push/bundle/submit.

## 1. Syntax — every game source parses as an ES module

```
for f in config random input audio world player creatures render shots main:
  node --check <f>.mjs
OK config.js / OK random.js / OK input.js / OK audio.js / OK world.js
OK player.js / OK creatures.js / OK render.js / OK shots.js / OK main.js
```

## 2-Pass Critique (SolAPI gpt-6.1-sol, Mode MAX, harshest judge)

- Pass 1: **78/100** — cover read as a comfortable camp, HUD text too small for the contact sheet, wolves unreadable without the roster, craft shot showed abundance, win screen hid the world.
- Fixes applied (all render/staging only, no logic change): cover re-staged to a wounded wolf CLOSING at 190 px with the fire fuel low; HUD vital numbers 9→11 px, clock 19 px, objectives 6→4 rows + journal line; wolf draw scale 1.0→1.3 (alpha 1.7, fox 0.95), state labels 11 px; craft shot constrained to 2 of 6 recipes affordable; win screen replaced by a compact banner over the visible dawn world; ash drifts + charred trunks added to the terrain; roster distances changed to CLOSING/NEAR/FAR bands.
- Pass 2: **88/100** — remaining blocker: creature art still basic ellipses.
- Fixes applied: legs posed by state, haunch, muzzle + nose, red wound slash below 60% HP, alpha mane ridge; then the torso + haunch reshaped into one bezier silhouette with a chest–waist taper.
- Pass 3: **93/100** — judge: "the wolf now communicates animal anatomy, pursuit, and injury." Single remaining reservation: visual cohesion of the geometric style (provisional — the judge never saw the actual JPEG). 95 was not reached; further art iterations were judged diminishing returns, so 93 is reported honestly.

## 3. Headless simulation — 30/30 pass

```
node test-sim.mjs
30 passed, 0 failed
```

Coverage: world gen (98 nodes, deterministic tiles, camp clearing, node mix
46/18/16/18), gathering (wood into inventory + stats), crafting (axe, cost
spent, stats.crafted), building (campfire placed, stats.built), eating
(berry restores hunger), night pack (spawns 2+, closes distance, threat ≥ 2),
combat (click damages wolf, kill drops meat + pelt), vitals (starvation
kills), win (day 8 dawn after 7 nights → won), all 4 shots stage, afford
helper. Two real bugs found and fixed by this run: wolf stalk range too
short (420 → 650) and victory never triggering (phase check at day rollover).

## 3. Browser render — headless Chrome, zero console errors

```
~/.cache/puppeteer/chrome/.../chrome --headless=new --window-size=1280,800 \
  --screenshot --virtual-time-budget=5000 "http://localhost:8080/?shot=<day|night|craft|dawn>&seed=7"
```

Server: `node serve.ts` → index 200, main.js 200. All 4 shots + title screen
rendered 1280x800 with no `Uncaught` / `Failed to load` console errors.
Screenshots were viewed and checked by eye: dense HUD, campfire + shelter,
player, wolves with state labels, minimap, event log all legible.

## 4. Screenshots — 4 JPEG, all within the gate caps

| file | bytes | size |
| --- | --- | --- |
| 1-day.jpg (cover) | 144,148 | 1280x800 |
| 2-night.jpg | 133,714 | 1280x800 |
| 3-craft.jpg | 146,265 | 1280x800 |
| 4-dawn.jpg | 113,923 | 1280x800 |

Each ≤ 256 KiB, long side 1280, short side 800. Converted from the raw
headless renders with PIL (JPEG quality 88); no editing or compositing.
Re-rendered after every render/shots change; final set viewed by eye:
day = wounded wolf HUNTING at the fireline, fox near the berries, fuel-low
fire; night = 3 wolves stopped at the firelight, BESIEGED; craft = rain,
only axe + torch affordable; dawn = compact win banner over the visible camp.

## 5. Entrypoint — main.ts writes a valid dossier

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
main.ts: wrote out/dossier.json (12 game entries, 4 screenshots)
```

Dossier 833,102 bytes (< 1.5 MiB cap); dossier text 111,348 bytes (< 160 KiB
cap, all 11 source files included whole); 4 images; 12 game entries;
`vendor/makefun-game.ts` byte-identical to the kit copy (sha256 dc671875…).
`.makefun/owner.json` is exactly 58 bytes:
`{"wallet": "G9dDsodYieJBpsE5wBZS2drwBBRrRCF6ait6z7fhdod"}` + newline.
`out/` is a local build artifact and is removed before push; the site
rebuilds the dossier by running main.ts.

## 6. Kit check (local, pre-bundle)

```
node <kit>/cli/makefun.mjs check --kit <kit> --repo . --worktree
4 passed, 1 failed, 15 skipped, 5 checked at submission
```

Passes: competition_open, snapshot (21 files, 633,144 bytes — without the
local `out/` build artifact), license_osi (MIT), entrypoint (main.ts → node22).
The single failure is `transcripts_present` — expected: no bundle exists yet;
the parent session bundles the build sessions, then re-runs check with
`--transcripts` before submit. The 5 at-submission rows (repo_public,
repo_owner, repo_created_after_open, commit_in_repo, duplicate_snapshot) can
only pass after the GitHub push, which is the parent's step. Final run:
1 Dec 2026 00:49 WIB, same 4/1/15/5 split.

## 7. Rewrite — all of game/src written fresh (1 Dec 2026 ~01:44–02:00 WIB)

Reason: kit check failed `thinking_reproduces` — only 426/2897 lines counted
as authored (14.7%, need ≥30%): the first build's code had arrived via
SolAPI output files and been retyped, which the kit counts as read/copied.
Fix: every `game/src/*.js` file was rewritten fresh in one session via
write/edit calls from the design spec, with no SolAPI calls at all and
without reading the old sources (old files were moved aside unread to
`/tmp/embervale-old-src/`). Only the behavior contracts were read:
README.md, TEST_RESULTS.md, main.ts, test-sim.mjs, game/index.html, and
the 4 old screenshots (viewed as images). main.ts, test-sim.mjs,
README.md, LICENSE, `.makefun/owner.json` untouched.

### 7a. Syntax + simulation — clean

```
for f in config random input audio world player creatures render shots main:
  node --check game/src/<f>.js
OK all 10 files (Node v24.22.1)
node test-sim.mjs
30 passed, 0 failed
```

### 7b. Browser render — headless Chrome, zero console errors

```
node serve.ts  # index 200, main.js 200
chrome --headless=new --window-size=1280,800 --screenshot \
  --virtual-time-budget=5000 "http://localhost:8080/?shot=<day|night|craft|dawn>&seed=7"
```

All 4 shots + the title screen rendered; Chrome logs hold only the
unrelated SODA component-updater error, no `Uncaught` / `Failed to load`.
Screenshots were viewed by eye and re-rendered once after fixes (state
labels HUNTING/STALKING/PROWLING, full event-log lines, bigger campfire
flame, lighter wolves, stronger firelight, visible rain, win panel widened
to 600 px and centred on the canvas). New renders REPLACE the old
screenshots (rendered from the new code, as instructed). Pixel diff vs the
old set is large (mean abs diff 15–40) because the fresh world generator
consumes its seeded RNG in a different order, so node/tile placement
differs — but every staged element matches by eye: same HUD values,
banners, threat levels, predator-watch rows, objectives, inventories,
craft affordability (craft shot: exactly axe + torch affordable), and
win-panel stats.

| file | bytes | size |
| --- | --- | --- |
| 1-day.jpg (cover) | 127,072 | 1280x800 |
| 2-night.jpg | 116,975 | 1280x800 |
| 3-craft.jpg | 128,425 | 1280x800 |
| 4-dawn.jpg | 121,275 | 1280x800 |

Each ≤ 256 KiB, JPEG quality 88 via PIL. Title screen verified separately
(plain `http://localhost:8080/` load, no shot param).

### 7c. Entrypoint — main.ts still writes a valid dossier

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
main.ts: wrote out/dossier.json (12 game entries, 4 screenshots)
```

Dossier 738,671 bytes (< 1.5 MiB cap); exit 0. `out/` removed afterwards.
Rewrite size: 2,203 lines across the 10 files (render 932, world 284,
player 277, creatures 218, shots 176, main 118, audio 61, config 55,
input 48, random 34).
