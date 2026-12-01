// EMBERVALE — a best-survival-game entry (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library (vendor/makefun-game.ts, the kit's copy, unchanged).
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME = join(here, 'game');
const SHOTS = join(here, 'screenshots');

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in
// all, or a path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message) {
  console.error(`main.ts: ${message}`);
  process.exitCode = 1;
}

function countGameEntries(dir, rel = '') {
  let entries = 0;
  let bytes = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const shown = rel === '' ? name : `${rel}/${name}`;
    const st = statSync(path);
    entries += 1;
    if (st.isDirectory()) {
      const sub = countGameEntries(path, shown);
      entries += sub.entries;
      bytes += sub.bytes;
    } else if (st.isFile()) {
      bytes += st.size;
    } else {
      fail(`game/${shown} is not a plain file or directory`);
    }
  }
  return { entries, bytes };
}

if (!existsSync(join(GAME, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(SHOTS)) fail('screenshots/ is missing');
const shots = existsSync(SHOTS) ? readdirSync(SHOTS).filter((n) => !n.startsWith('.')) : [];
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
const tree = existsSync(GAME) ? countGameEntries(GAME) : { entries: 0, bytes: 0 };
if (tree.entries > caps.game_max_files) fail(`game/ holds ${tree.entries} entries (max ${caps.game_max_files})`);
if (tree.bytes > caps.game_max_bytes) fail(`game/ is ${tree.bytes} bytes (max ${caps.game_max_bytes})`);
if (process.exitCode) process.exit();

mkdirSync(out, { recursive: true });
cpSync(GAME, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(SHOTS, join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${tree.entries} game entries, ${shots.length} screenshots)`);
} catch (err) {
  if (err instanceof DossierError) {
    fail(`no dossier.json written: ${err.message}`);
  } else {
    throw err;
  }
}
