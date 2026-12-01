import { WORLD_W, WORLD_H, NODE_KINDS } from './config.js';
import { addStructure, addLog, addBanner, isBlocked } from './world.js';
import { createCreature } from './creatures.js';

const TAU = Math.PI * 2;
const SHOTS = ['day', 'night', 'craft', 'dawn'];

function topUp(player, inventory) {
  for (const kind of Object.keys(player.inv)) {
    player.inv[kind] = 0;
  }
  Object.assign(player.inv, inventory);
}

function ensureStructure(world, kind, x, y) {
  return world.structures.find((structure) => structure.kind === kind &&
    Math.hypot(structure.x - x, structure.y - y) < 8) ||
    addStructure(world, kind, x, y) || null;
}

function spawn(world, player, type, state, distance, angle = null) {
  let x = player.x;
  let y = player.y;
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const a = angle === null ? world.rng() * TAU : angle;
    x = player.x + Math.cos(a) * distance;
    y = player.y + Math.sin(a) * distance;
    if (x >= 30 && y >= 30 && x <= WORLD_W - 30 && y <= WORLD_H - 30 &&
      !isBlocked(world, x, y, 18)) {
      break;
    }
    if (angle !== null) break;
  }
  x = Math.max(30, Math.min(WORLD_W - 30, x));
  y = Math.max(30, Math.min(WORLD_H - 30, y));
  const creature = createCreature(world, type, x, y);
  if (creature) {
    creature.state = state;
    if (!world.creatures.includes(creature)) world.creatures.push(creature);
  }
  return creature;
}

function isPine(node) {
  if (node.kind === 'pine') return true;
  const definition = NODE_KINDS.pine ?? NODE_KINDS.PINE;
  return definition !== undefined && (node.kind === definition ||
    (definition && typeof definition === 'object' && node.kind === definition.id));
}

function banner(world, title, subtitle) {
  addBanner(world, title, subtitle);
  const entry = world.banners[world.banners.length - 1];
  if (entry && entry.dur > 0) {
    entry.t = entry.dur * 0.65;
  }
}

export function stageShot(name, world, player) {
  if (!SHOTS.includes(name)) throw new RangeError(`Unknown shot: ${name}`);
  world.player = player;
  world.creatures.length = 0;
  world.banners.length = 0;
  world.over = false;
  world.won = false;
  world.deathCause = '';
  world.weather = 'clear';
  world.weatherT = 1000000;
  player.x = world.camp.x + 8;
  player.y = world.camp.y + 14;
  player.dead = false;
  player.craftOpen = false;
  player.placeGhost = null;
  player.gatherT = 0;
  player.attackT = 0;
  player.hurtT = 0;
  player.moving = false;
  player.facing = { x: 1, y: 0 };
  Object.assign(player.tools, { axe: false, spear: false, torch: false });
  const fire = ensureStructure(world, 'campfire', world.camp.x + 60, world.camp.y + 40);
  ensureStructure(world, 'shelter', world.camp.x - 90, world.camp.y + 50);
  if (fire) {
    fire.lit = true;
    fire.fuel = 18;
  }

  if (name === 'day') {
    world.day = 2;
    world.timeOfDay = 0.16;
    world.phase = 'day';
    topUp(player, { wood: 24, stone: 12, berry: 8, fiber: 10, meat: 2, pelt: 1, flint: 2, bandage: 1 });
    Object.assign(player, { hp: 78, hunger: 64, warmth: 88, stamina: 88 });
    Object.assign(world.stats.gathered, { wood: 24, stone: 12, berry: 8, fiber: 10, flint: 2 });
    world.stats.crafted = 1;
    player.tools.axe = true;
    world.nodes.filter((node) => node.alive && isPine(node))
      .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
      .slice(0, 3).forEach((node) => {
        node.hp = 0;
        node.alive = false;
      });
    // One readable decision: a wounded wolf is closing on the camp while the fire runs low.
    const closingWolf = spawn(world, player, 'wolf', 'hunt', 190, 0.5);
    if (closingWolf) closingWolf.hp = Math.round(closingWolf.maxHp * 0.55);
    spawn(world, player, 'fox', 'prowl', 300, 2.6);
    addLog(world, 'Gathered pine wood · 3 stumps felled');
    addLog(world, 'Wolf closing on the camp — feed the fire');
    addLog(world, 'An ember fox eyes the berry stores');
    banner(world, 'DAY 2 — THE VALE WAKES', 'Wolf at the fireline · fuel low · axe in hand');
  } else if (name === 'night') {
    world.day = 2;
    world.timeOfDay = 0.78;
    world.phase = 'night';
    topUp(player, { wood: 18, stone: 9, berry: 5, fiber: 8, meat: 3, pelt: 2, flint: 1, bandage: 2 });
    Object.assign(player, { hp: 72, hunger: 41, warmth: 55, stamina: 60 });
    Object.assign(world.stats.gathered, { wood: 18, stone: 9, berry: 5, fiber: 8, flint: 1, meat: 3, pelt: 2 });
    world.stats.crafted = 3;
    Object.assign(player.tools, { axe: true, spear: true, torch: true });
    spawn(world, player, 'wolf', 'hunt', 200, 2.2);
    spawn(world, player, 'wolf', 'hunt', 230, -0.9);
    spawn(world, player, 'wolf', 'stalk', 280, 0.2);
    addLog(world, 'Night 2 falls');
    addLog(world, 'The wolves stop at the firelight — it holds');
    addLog(world, 'Warmth is falling — stay by the fire');
    banner(world, 'NIGHT 2 — THE PACK CLOSES IN', 'Warmth falls · the fire is your wall');
  } else if (name === 'craft') {
    world.day = 3;
    world.timeOfDay = 0.12;
    world.phase = 'day';
    world.weather = 'rain';
    player.craftOpen = true;
    // Constrained choice: wood for one tool only — axe and torch are affordable, the rest are not.
    topUp(player, { wood: 6, stone: 3, berry: 2, fiber: 2, flint: 1 });
    Object.assign(player, { hp: 90, hunger: 78, warmth: 70, stamina: 100 });
    Object.assign(world.stats.gathered, { wood: 6, stone: 3, berry: 2, fiber: 2, flint: 1 });
    world.stats.crafted = 1;
    player.tools.axe = true;
    spawn(world, player, 'wolf', 'prowl', 600);
    spawn(world, player, 'wolf', 'prowl', 600);
    addLog(world, 'Rain soaks the vale');
    addLog(world, 'Wood for one tool only — choose');
    addLog(world, 'Shelter holds against the rain');
    banner(world, 'CRAFT — ONE CHOICE, THEN DARK', 'Axe or torch — wood for one, not both');
  } else {
    world.day = 8;
    world.timeOfDay = 0;
    world.phase = 'dawn';
    world.won = true;
    world.over = true;
    Object.assign(world.stats.gathered, { wood: 96, stone: 54, berry: 41, fiber: 58, flint: 6, meat: 9, pelt: 5 });
    Object.assign(world.stats, {
      crafted: 8, built: 5, kills: 6, eaten: 11,
      nightsSurvived: 7, damageTaken: 63,
    });
    for (const objective of world.objectives) {
      objective.done = true;
      objective.have = objective.need;
    }
    Object.assign(player, { hp: 64, hunger: 58, warmth: 88, stamina: 100 });
    topUp(player, { wood: 6, stone: 4, berry: 3, fiber: 5, meat: 1, pelt: 1, flint: 1, bandage: 1 });
    banner(world, 'SEVEN NIGHTS SURVIVED', 'The vale lets Rin go');
  }
  return { screen: name === 'dawn' ? 'win' : 'play' };
}
