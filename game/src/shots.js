// EMBERVALE — deterministic staging for the four screenshots.
// Each shot sets the exact world/player state the render shows; the live
// game never calls this. Fresh rewrite from the screenshot targets.

import { addStructure, addLog, addBanner, clockString } from './world.js';
import { createCreature } from './creatures.js';

function resetStage(world, player) {
  world.structures = [];
  world.creatures = [];
  world.drops = [];
  world.log = [];
  world.banners = [];
  world.over = false;
  world.won = false;
  world.lost = false;
  world.paused = false;
  player.dead = false;
  player.craftOpen = false;
  player.placeGhost = null;
  player.tools = { axe: false, spear: false, torch: false };
  player.hurtT = 0;
  player.gatherNode = null;
  // Camp structures every shot shares.
  addStructure(world, 'campfire', world.camp.x + 64, world.camp.y + 40);
  addStructure(world, 'shelter', world.camp.x - 80, world.camp.y + 10);
  player.x = world.camp.x + 10;
  player.y = world.camp.y + 30;
  player.facing = { x: 1, y: 0 };
}

function setClock(world, hh, mm) {
  const minutes = hh * 60 + mm;
  world.timeOfDay = (((minutes - 360) % 1440) + 1440) % 1440 / 1440;
}

function stageDay(world, player) {
  world.day = 2;
  setClock(world, 9, 50);
  world.weather = 'clear';
  world.screen = 'play';
  player.hp = 78;
  player.hunger = 64;
  player.warmth = 88;
  player.stamina = 88;
  player.inv = { wood: 24, stone: 12, berry: 8, fiber: 10, meat: 2, pelt: 1, flint: 2, bandage: 1 };
  player.tools.axe = true;
  world.stats.gathered = { wood: 14, stone: 12, berry: 8, fiber: 10 };
  world.stats.crafted = 1;
  world.stats.built = 2;
  world.stats.kills = 0;
  world.stats.nightsSurvived = 0;
  world.stats.eaten = 3;
  world.stats.damageTaken = 12;
  const fire = world.structures.find((s) => s.kind === 'campfire');
  if (fire) fire.fuel = 22;
  // A wounded wolf closing at the fireline, a fox prowling the berries.
  const wolf = createCreature(world, 'wolf', player.x + 185, player.y + 45);
  wolf.hp = 24;
  wolf.state = 'hunt';
  world.creatures.push(wolf);
  const fox = createCreature(world, 'fox', player.x - 220, player.y + 150);
  fox.state = 'prowl';
  world.creatures.push(fox);
  world.log = [
    { day: 2, clock: '09:50', text: 'Gathered pine wood — 3 stumps felled' },
    { day: 2, clock: '09:50', text: 'Wolf closing on the camp — feed the fire' },
    { day: 2, clock: '09:50', text: 'An ember fox eyes the berry stores' },
  ];
  addBanner(world, 'DAY 2 — THE VALE WAKES', 'Wolf at the fireline · fuel low · axe in hand');
  return { screen: 'play' };
}

function stageNight(world, player) {
  world.day = 2;
  setClock(world, 0, 43);
  world.weather = 'clear';
  world.screen = 'play';
  player.hp = 72;
  player.hunger = 41;
  player.warmth = 55;
  player.stamina = 60;
  player.inv = { wood: 18, stone: 9, berry: 8, fiber: 8, meat: 3, pelt: 2, flint: 1, bandage: 2 };
  player.tools.axe = true;
  world.stats.gathered = { wood: 10, stone: 9, berry: 8, fiber: 8 };
  world.stats.crafted = 1;
  world.stats.built = 2;
  world.stats.kills = 1;
  world.stats.nightsSurvived = 0;
  world.stats.eaten = 5;
  world.stats.damageTaken = 28;
  // Three wolves stopped at the firelight.
  const w1 = createCreature(world, 'wolf', player.x - 95, player.y + 165);
  w1.state = 'hunt';
  const w2 = createCreature(world, 'wolf', player.x + 170, player.y - 200);
  w2.state = 'hunt';
  const w3 = createCreature(world, 'wolf', player.x + 255, player.y + 75);
  w3.state = 'stalk';
  world.creatures.push(w1, w2, w3);
  world.log = [
    { day: 2, clock: '00:43', text: 'Night falls' },
    { day: 2, clock: '00:43', text: 'The wolves stop at the firelight — it holds' },
    { day: 2, clock: '00:43', text: 'Warmth is falling — stay by the fire' },
  ];
  addBanner(world, 'NIGHT 2 — THE PACK CLOSES IN', 'Warmth falls · the fire is your wall');
  return { screen: 'play' };
}

function stageCraft(world, player) {
  world.day = 3;
  setClock(world, 8, 52);
  world.weather = 'rain';
  world.screen = 'play';
  player.hp = 90;
  player.hunger = 78;
  player.warmth = 70;
  player.stamina = 100;
  // Exactly two recipes affordable: axe (4W 3S 2F) and torch (3W 2F).
  player.inv = { wood: 6, stone: 3, berry: 2, fiber: 2, meat: 0, pelt: 0, flint: 1, bandage: 0 };
  player.craftOpen = true;
  world.stats.gathered = { wood: 6, stone: 3, berry: 2, fiber: 2 };
  world.stats.crafted = 1;
  world.stats.built = 2;
  world.stats.kills = 0;
  world.stats.nightsSurvived = 0;
  world.stats.eaten = 4;
  world.stats.damageTaken = 8;
  const f1 = createCreature(world, 'wolf', player.x + 430, player.y - 140);
  f1.state = 'prowl';
  const f2 = createCreature(world, 'wolf', player.x - 400, player.y + 220);
  f2.state = 'prowl';
  world.creatures.push(f1, f2);
  world.log = [
    { day: 3, clock: '08:52', text: 'Rain soaks the vale' },
    { day: 3, clock: '08:52', text: 'Wood for one tool only — choose' },
    { day: 3, clock: '08:52', text: 'Shelter holds against the rain' },
  ];
  addBanner(world, 'CRAFT — ONE CHOICE, THEN DARK', 'Axe or torch — wood for one, not both');
  return { screen: 'play' };
}

function stageDawn(world, player) {
  world.day = 8;
  setClock(world, 6, 0);
  world.weather = 'clear';
  world.screen = 'win';
  world.won = true;
  world.over = true;
  player.hp = 64;
  player.hunger = 58;
  player.warmth = 88;
  player.stamina = 100;
  player.inv = { wood: 6, stone: 4, berry: 5, fiber: 5, meat: 1, pelt: 1, flint: 1, bandage: 1 };
  player.tools.axe = true;
  player.tools.spear = true;
  player.tools.torch = true;
  world.stats.gathered = { wood: 96, stone: 40, berry: 22, fiber: 31 };
  world.stats.crafted = 8;
  world.stats.built = 5;
  world.stats.kills = 6;
  world.stats.nightsSurvived = 7;
  world.stats.eaten = 11;
  world.stats.damageTaken = 63;
  world.log = [];
  addBanner(world, 'SEVEN NIGHTS SURVIVED', 'The vale lets Rin go. The fire will remember.');
  return { screen: 'win' };
}

export function stageShot(name, world, player) {
  resetStage(world, player);
  if (name === 'day') return stageDay(world, player);
  if (name === 'night') return stageNight(world, player);
  if (name === 'craft') return stageCraft(world, player);
  if (name === 'dawn') return stageDawn(world, player);
  throw new Error(`unknown shot: ${name}`);
}
