// EMBERVALE — browser entrypoint: game loop, camera, screens, shot mode.
// Loads as an ES module from game/index.html. Fresh rewrite.

import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld, phaseOf, nearestNode } from './world.js';
import { createPlayer, updatePlayer } from './player.js';
import { createCreature, spawnNightPack, updateCreatures } from './creatures.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const input = createInput(canvas);
const audio = createAudio();

let world = createWorld(seed);
let player = createPlayer(world);
world.player = player;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function restart() {
  world = createWorld(seed);
  player = createPlayer(world);
  world.player = player;
  world.screen = 'play';
}

const cam = { x: 0, y: 0 };
let last = performance.now();
let frameCount = 0;
const shotMode = Boolean(shotName);
if (shotMode) {
  const res = stageShot(shotName, world, player);
  world.screen = res.screen;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  frameCount++;
  const w = canvas.width;
  const h = canvas.height;
  const viewW = w - 330;

  // Camera follows the player, clamped to the world.
  cam.x = clamp(player.x - viewW / 2, 0, Math.max(0, world.width - viewW));
  cam.y = clamp(player.y - h / 2, 0, Math.max(0, world.height - h));
  input.mouse.wx = input.mouse.x + cam.x;
  input.mouse.wy = input.mouse.y + cam.y;

  if (!shotMode) {
    if (input.down.size > 0 || input.mouse.down) audio.ensure();
    if (input.pressed('KeyM')) audio.toggleMute();
    if (input.pressed('KeyR') && world.screen !== 'title') restart();
    if (world.screen === 'title') {
      if (input.pressed('Enter') || input.consumeClick()) {
        world.screen = 'play';
        audio.ensure();
        audio.click();
      }
    } else if (world.screen === 'play' && !world.paused) {
      if (input.pressed('KeyP')) world.paused = !world.paused;
      const prevPhase = world.phase;
      updateWorld(world, dt);
      // The pack comes once each night.
      if (world.phase === 'night' && prevPhase !== 'night' && world.lastPackDay !== world.day) {
        const n = spawnNightPack(world);
        world.lastPackDay = world.day;
        if (n > 0) audio.howl();
      }
      // One ember fox prowls the vale by day.
      if (
        (world.phase === 'day' || world.phase === 'dawn') &&
        world.foxT <= 0 &&
        !world.creatures.some((c) => c.kind === 'fox')
      ) {
        const bush = nearestNode(world, player.x, player.y, 'berry');
        if (bush) world.creatures.push(createCreature(world, 'fox', bush.x + 20, bush.y));
        world.foxT = 45 + Math.random() * 30;
      }
      if (!world.over) updatePlayer(world, player, input, dt);
      if (!world.over) updateCreatures(world, dt);
      if (world.screen === 'win') audio.win();
    } else if (world.screen === 'play' && world.paused) {
      if (input.pressed('KeyP')) world.paused = false;
    }
  }

  // Shot mode freezes the staged scene; a fixed time keeps the render
  // deterministic frame to frame.
  const ui = { w, h, cam, time: shotMode ? 2.5 : world.time };
  render(ctx, world, player, ui);

  if (statusEl && frameCount % 60 === 0) {
    statusEl.textContent =
      `Day ${world.day}, ${phaseOf(world)}, HP ${Math.round(player.hp)}, ` +
      `hunger ${Math.round(player.hunger)}, warmth ${Math.round(player.warmth)}`;
  }
}

requestAnimationFrame(frame);
