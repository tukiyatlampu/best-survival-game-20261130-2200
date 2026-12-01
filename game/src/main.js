import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, GATHER_RANGE } from './config.js';
import {
  createWorld, updateWorld, isNight, lightLevel, threatLevel, addLog,
  addBanner, nearestNode, nearestStructure,
} from './world.js';
import { createPlayer, updatePlayer, damagePlayer } from './player.js';
import { spawnNightPack, spawnFox, updateCreatures } from './creatures.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { Input } from './input.js';
import { sfx } from './audio.js';

const GAME_W = VIEW_W - 300;
const STEP = 1 / 60;
const runningGames = new WeakMap();
const KEY_NAMES = {
  enter: ['enter', 'Enter', 'NumpadEnter'],
  restart: ['r', 'R', 'KeyR'],
  pause: ['p', 'P', 'KeyP'],
  mute: ['m', 'M', 'KeyM'],
  escape: ['escape', 'Escape', 'Esc'],
};

function options() {
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const params = new URLSearchParams(search);
  const supplied = params.get('seed');
  const number = supplied === null || supplied.trim() === '' ? 7 : Number(supplied);
  const seed = Number.isFinite(number) ? Math.trunc(number) : 7;
  const shot = params.get('shot');
  return { seed, shot: ['day', 'night', 'craft', 'dawn'].includes(shot) ? shot : null };
}

function status(value) {
  if (typeof document === 'undefined') return;
  const element = document.getElementById('status');
  if (element) element.textContent = value;
}

function pressed(game, action) {
  const { input } = game;
  let held = false;
  let reported = false;
  for (const name of KEY_NAMES[action]) {
    if (typeof input.isDown === 'function') held = Boolean(input.isDown(name)) || held;
    else if (typeof input.keys?.has === 'function') held = input.keys.has(name) || held;
    else held = Boolean(input.keys?.[name]) || held;
    if (typeof input.pressed === 'function') reported = Boolean(input.pressed(name)) || reported;
    else if (typeof input.pressed?.has === 'function') reported = input.pressed.has(name) || reported;
    else reported = Boolean(input.pressed?.[name]) || reported;
  }
  const active = held || reported;
  const result = active && !game.keyLatch[action];
  game.keyLatch[action] = active;
  return result;
}

function clearTransientInput(input) {
  const edges = input.pressed;
  if (edges && typeof edges.clear === 'function') edges.clear();
  else if (edges && typeof edges === 'object') {
    for (const name of Object.keys(edges)) delete edges[name];
  }
  input.mouse.clicked = false;
}

function followCamera(game) {
  game.camera.x = Math.max(0, Math.min(WORLD_W - GAME_W, game.player.x - GAME_W / 2));
  game.camera.y = Math.max(0, Math.min(WORLD_H - VIEW_H, game.player.y - VIEW_H / 2));
}

function syncPointer(game) {
  game.input.mouse.wx = game.camera.x + game.input.mouse.x;
  game.input.mouse.wy = game.camera.y + game.input.mouse.y;
}

function makeView(game) {
  return {
    screen: game.screen,
    camera: game.camera,
    hoverNode: game.screen === 'play'
      ? nearestNode(game.world, game.player.x, game.player.y, GATHER_RANGE)
      : null,
    time: game.time,
    placeGhost: game.screen === 'play' ? game.player.placeGhost : null,
    mouse: game.input.mouse,
    paused: game.paused,
    light: lightLevel(game.world),
    threat: threatLevel(game.world),
  };
}

function restart(game) {
  const world = createWorld(game.world.seed + 1);
  const player = createPlayer(world);
  world.player = player;
  Object.assign(game, {
    world, player, screen: 'play', paused: false, last: 0, acc: 0,
    time: 0, nightSpawnedDay: 0, foxDay: 0, outcomePlayed: false,
  });
  followCamera(game);
  syncPointer(game);
  sfx.ensure();
  sfx.ui();
  status('A new journey begins. Survive seven nights.');
}

function controls(game) {
  const actions = {};
  for (const action of Object.keys(KEY_NAMES)) actions[action] = pressed(game, action);
  if (actions.mute) {
    game.muted = !game.muted;
    sfx.setMuted(game.muted);
  }
  if (game.screen === 'title' && (actions.enter || game.input.mouse.clicked)) {
    game.input.consumeClick();
    game.input.mouse.down = false;
    game.screen = 'play';
    game.acc = 0;
    sfx.ensure();
    sfx.ui();
    clearTransientInput(game.input);
    status('Journey started. WASD to move. Hold E to gather. C opens crafting.');
  } else if ((game.screen === 'dead' || game.screen === 'win') && actions.restart) {
    restart(game);
    clearTransientInput(game.input);
  }
  if (game.screen !== 'play') return;
  if (actions.pause) {
    game.paused = !game.paused;
    game.acc = 0;
    status(game.paused ? 'Game paused. Press P to resume.' : 'Journey resumed.');
  }
  if (actions.escape) {
    game.player.placeGhost = null;
    game.player.craftOpen = false;
  }
}

function pickupDrops(game) {
  const { world, player } = game;
  for (let i = world.drops.length - 1; i >= 0; i -= 1) {
    const drop = world.drops[i];
    if (Math.hypot(drop.x - player.x, drop.y - player.y) > 26) continue;
    const amount = Number(drop.n);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    player.inv[drop.kind] = (player.inv[drop.kind] || 0) + amount;
    world.stats.gathered[drop.kind] = (world.stats.gathered[drop.kind] || 0) + amount;
    world.drops.splice(i, 1);
    sfx.pickup();
  }
}

function finishIfOver(game) {
  if (!game.world.over) return;
  game.screen = game.world.won ? 'win' : 'dead';
  game.paused = false;
  if (game.outcomePlayed) return;
  game.outcomePlayed = true;
  if (game.world.won) {
    sfx.win();
    status('Seven nights survived. Press R to play again.');
  } else {
    sfx.lose();
    status(`Rin has fallen. ${game.world.deathCause || ''} Press R to try again.`);
  }
}

function simulate(game) {
  const { world, player, input } = game;
  updateWorld(world, STEP);
  syncPointer(game);
  if (!world.over) updatePlayer(world, player, input, STEP);
  if (!world.over) updateCreatures(world, STEP);
  if (!world.over) {
    if (isNight(world) && game.nightSpawnedDay !== world.day) {
      spawnNightPack(world);
      game.nightSpawnedDay = world.day;
    }
    if (world.phase === 'day' && game.foxDay !== world.day) {
      game.foxDay = world.day;
      if (world.rng() < 0.6) spawnFox(world);
    }
    pickupDrops(game);
  }
  followCamera(game);
  syncPointer(game);
  finishIfOver(game);
}

export function createGame(canvas) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('createGame requires a canvas.');
  }
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable.');
  const settings = options();
  const world = createWorld(settings.seed);
  const player = createPlayer(world);
  world.player = player;
  const input = new Input(canvas);
  const game = {
    canvas, ctx, world, player, input,
    screen: 'title', camera: { x: 0, y: 0 }, paused: false,
    last: 0, acc: 0, raf: 0, shotMode: null, time: 0,
    nightSpawnedDay: 0, foxDay: 0, destroyed: false,
    muted: false, outcomePlayed: false, keyLatch: {},
    shotName: null, shotFrames: 0,
    destroy() {
      if (game.destroyed) return;
      game.destroyed = true;
      if (game.raf) cancelAnimationFrame(game.raf);
      game.raf = 0;
      if (typeof input.detach === 'function') input.detach();
      if (runningGames.get(canvas) === game) runningGames.delete(canvas);
    },
  };
  if (settings.shot) {
    game.screen = stageShot(settings.shot, world, player).screen;
    game.shotMode = true;
    game.shotName = settings.shot;
  }
  followCamera(game);
  syncPointer(game);
  if (typeof window !== 'undefined') {
    window.__game = game;
    window.__shotReady = false;
  }
  return game;
}

export function startGame(canvas) {
  const previous = runningGames.get(canvas);
  if (previous) previous.destroy();
  const game = createGame(canvas);
  runningGames.set(canvas, game);
  if (game.shotMode) {
    updateWorld(game.world, 0);
    updateWorld(game.world, 0);
    if (typeof document !== 'undefined') {
      document.title = `Embervale — ${game.shotName} shot`;
    }
    const shotFrame = () => {
      if (game.destroyed) return;
      followCamera(game);
      syncPointer(game);
      render(game.ctx, game.world, makeView(game));
      game.shotFrames += 1;
      if (game.shotFrames < 2) game.raf = requestAnimationFrame(shotFrame);
      else {
        game.raf = 0;
        if (typeof window !== 'undefined') window.__shotReady = true;
        status(`${game.shotName} scene ready.`);
      }
    };
    game.raf = requestAnimationFrame(shotFrame);
    return game;
  }
  status('Embervale. Click or press Enter to begin.');
  const frame = (now) => {
    if (game.destroyed) return;
    const delta = game.last ? Math.max(0, Math.min(0.25, (now - game.last) / 1000)) : 0;
    game.last = now;
    game.time += delta;
    syncPointer(game);
    controls(game);
    if (game.screen === 'play' && !game.paused) {
      game.acc = Math.min(game.acc + delta, STEP * 5);
      let steps = 0;
      while (game.acc + 1e-10 >= STEP && steps < 5 && game.screen === 'play') {
        simulate(game);
        clearTransientInput(game.input);
        game.acc = Math.max(0, game.acc - STEP);
        steps += 1;
      }
    } else {
      game.acc = 0;
      clearTransientInput(game.input);
    }
    followCamera(game);
    syncPointer(game);
    render(game.ctx, game.world, makeView(game));
    game.raf = requestAnimationFrame(frame);
  };
  game.raf = requestAnimationFrame(frame);
  return game;
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  if (canvas) startGame(canvas);
}
