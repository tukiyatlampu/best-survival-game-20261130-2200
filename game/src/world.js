import {
  WORLD_W,
  WORLD_H,
  TILE,
  TILE_KINDS,
  NODE_KINDS,
  DAY_LENGTH_S,
  WIN_DAYS,
  TUNING,
  WEATHERS,
} from './config.js';
import { mulberry32, rngRange, rngInt, rngPick } from './random.js';

const NODE_RULES = {
  pine: { count: 46, hp: 4, yielded: 'wood', amount: 3 },
  boulder: { count: 18, hp: 6, yielded: 'stone', amount: 3 },
  berry: { count: 16, hp: 2, yielded: 'berry', amount: 3 },
  flax: { count: 18, hp: 2, yielded: 'fiber', amount: 3 },
};

const RESOURCE_NAMES = [
  'wood', 'stone', 'berry', 'fiber', 'flint', 'meat', 'pelt',
];

const NODE_DISTANCE = 70;
const CAMP_DISTANCE = 120;
const NODE_RESPAWN_S = 45;
const STRUCTURE_RADIUS = 26;
const STRUCTURE_DISTANCE = 60;
const EPSILON = 1e-8;

const NIGHT_START = clamp(TUNING.nightStart ?? 0.66, 0, 1);
const NIGHT_END = clamp(TUNING.nightEnd ?? 0.97, NIGHT_START, 1);
const DUSK_END = Math.min(NIGHT_START + 0.06, NIGHT_END);

export const THREAT_NAMES = ['CALM', 'WARY', 'HUNTED', 'BESIEGED'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function distanceSquared(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function smoothStep(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export function createWorld(seed) {
  const world = {
    seed,
    rng: mulberry32(seed),
    cols: WORLD_W / TILE,
    rows: WORLD_H / TILE,
    tiles: new Uint8Array((WORLD_W / TILE) * (WORLD_H / TILE)),
    nodes: [],
    structures: [],
    creatures: [],
    player: null,
    day: 1,
    timeOfDay: 0.08,
    phase: 'day',
    weather: 'clear',
    weatherT: 0,
    log: [],
    stats: {
      gathered: {
        wood: 0,
        stone: 0,
        berry: 0,
        fiber: 0,
        flint: 0,
        meat: 0,
        pelt: 0,
      },
      crafted: 0,
      built: 0,
      kills: 0,
      eaten: 0,
      nightsSurvived: 0,
      damageTaken: 0,
      wolvesDrivenOff: 0,
    },
    objectives: [
      { id: 'gather-wood', text: 'Gather 10 wood', done: false, have: 0, need: 10 },
      { id: 'build-fire', text: 'Build a warden fire before night 1', done: false, have: 0, need: 1 },
      { id: 'craft-axe', text: 'Craft any tool', done: false, have: 0, need: 1 },
      { id: 'survive-night', text: 'Survive night 1', done: false, have: 0, need: 1 },
      { id: 'gather-total', text: 'Gather 30 resources', done: false, have: 0, need: 30 },
      { id: 'survive-seven', text: 'Survive 7 nights', done: false, have: 0, need: 7 },
    ],
    banners: [],
    floaters: [],
    drops: [],
    over: false,
    won: false,
    deathCause: '',
    elapsed: 0,
    camp: { x: WORLD_W / 2, y: WORLD_H / 2 },
  };

  world.tiles.fill(TILE_KINDS.GRASS);
  generateTerrain(world);
  generateNodes(world);
  return world;
}

function paintEllipse(world, cx, cy, rx, ry, kind, keepBlocked = false) {
  const minCol = Math.max(0, Math.floor(cx - rx));
  const maxCol = Math.min(world.cols - 1, Math.ceil(cx + rx));
  const minRow = Math.max(0, Math.floor(cy - ry));
  const maxRow = Math.min(world.rows - 1, Math.ceil(cy + ry));

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const dx = (col + 0.5 - cx) / rx;
      const dy = (row + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) {
        continue;
      }

      const index = row * world.cols + col;
      const old = world.tiles[index];
      if (keepBlocked && (old === TILE_KINDS.WATER || old === TILE_KINDS.ROCK)) {
        continue;
      }

      const campDistance = distanceSquared(
        (col + 0.5) * TILE,
        (row + 0.5) * TILE,
        world.camp.x,
        world.camp.y,
      );
      if (kind === TILE_KINDS.ROCK && campDistance < (4 * TILE) ** 2) {
        continue;
      }

      world.tiles[index] = kind;
    }
  }
}

function generateTerrain(world) {
  const rng = world.rng;
  const campCol = world.camp.x / TILE;
  const campRow = world.camp.y / TILE;
  const pondRX = rngInt(rng, 4, 6);
  const pondRY = rngInt(rng, 4, 6);
  const pondSites = [];
  const pondCampGap = Math.max(pondRX, pondRY) + 5;

  for (let row = pondRY + 1; row < world.rows - pondRY - 1; row += 1) {
    for (let col = pondRX + 1; col < world.cols - pondRX - 1; col += 1) {
      const x = col + 0.5;
      const y = row + 0.5;
      if (distanceSquared(x, y, campCol, campRow) >= pondCampGap ** 2) {
        pondSites.push({ x, y });
      }
    }
  }

  if (pondSites.length === 0) {
    throw new RangeError('World is too small for a pond away from camp.');
  }

  const pond = rngPick(rng, pondSites);
  paintEllipse(world, pond.x, pond.y, pondRX, pondRY, TILE_KINDS.WATER);

  const ridgeX = world.cols - pond.x;
  const ridgeY = world.rows - pond.y;
  const ridgeAngle = rngPick(rng, [0, Math.PI / 4, Math.PI / 2, -Math.PI / 4]);
  const ridgeLength = rngInt(rng, 9, 14);
  const ridgeDX = Math.cos(ridgeAngle);
  const ridgeDY = Math.sin(ridgeAngle);

  for (let step = -ridgeLength / 2; step <= ridgeLength / 2; step += 0.5) {
    const radius = rngRange(rng, 0.8, 1.4);
    paintEllipse(
      world,
      ridgeX + ridgeDX * step,
      ridgeY + ridgeDY * step,
      radius,
      radius,
      TILE_KINDS.ROCK,
      true,
    );
  }

  for (let patch = 0; patch < 5; patch += 1) {
    const radius = rngInt(rng, 3, 5);
    let forestX = campCol;
    let forestY = campRow;

    for (let attempt = 0; attempt < 48; attempt += 1) {
      const x = rngRange(rng, radius, world.cols - radius);
      const y = rngRange(rng, radius, world.rows - radius);
      if (!tileBlocked(world, x * TILE, y * TILE)) {
        forestX = x;
        forestY = y;
        break;
      }
    }

    paintEllipse(
      world, forestX, forestY, radius, radius, TILE_KINDS.FOREST, true,
    );
  }

  paintEllipse(world, campCol, campRow, 3, 3, TILE_KINDS.CLEARING);
}

function chooseNodeSites(world, count) {
  const candidates = [];

  for (let row = 0; row < world.rows; row += 1) {
    for (let col = 0; col < world.cols; col += 1) {
      const x = (col + 0.5) * TILE;
      const y = (row + 0.5) * TILE;
      if (x < 24 || y < 24 || x > WORLD_W - 24 || y > WORLD_H - 24) {
        continue;
      }
      if (tileBlocked(world, x, y)) {
        continue;
      }
      if (distanceSquared(x, y, world.camp.x, world.camp.y) < CAMP_DISTANCE ** 2) {
        continue;
      }
      candidates.push({ x, y });
    }
  }

  for (let attempt = 0; attempt < 32; attempt += 1) {
    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const other = rngInt(world.rng, 0, index);
      const saved = candidates[index];
      candidates[index] = candidates[other];
      candidates[other] = saved;
    }

    const sites = [];
    for (const candidate of candidates) {
      const separated = sites.every((site) => distanceSquared(
        candidate.x, candidate.y, site.x, site.y,
      ) >= NODE_DISTANCE ** 2);

      if (separated) {
        sites.push(candidate);
        if (sites.length === count) {
          return sites;
        }
      }
    }
  }

  throw new RangeError(`World cannot place ${count} nodes with the required spacing.`);
}

function generateNodes(world) {
  const count = Object.values(NODE_RULES).reduce((sum, rule) => sum + rule.count, 0);
  const sites = chooseNodeSites(world, count);
  let index = 0;

  for (const [kind, rule] of Object.entries(NODE_RULES)) {
    const definition = NODE_KINDS[kind] ?? NODE_KINDS[kind.toUpperCase()] ?? {};
    const configuredHp = definition.maxHp ?? definition.hp;
    const maxHp = Number.isFinite(configuredHp) && configuredHp > 0
      ? configuredHp
      : rule.hp;

    for (let number = 0; number < rule.count; number += 1) {
      const site = sites[index];
      world.nodes.push({
        id: index + 1,
        kind,
        x: site.x,
        y: site.y,
        hp: maxHp,
        maxHp,
        alive: true,
      });
      index += 1;
    }
  }
}

export function tileAt(world, px, py) {
  if (!Number.isFinite(px) || !Number.isFinite(py)) {
    return TILE_KINDS.WATER;
  }
  if (px < 0 || py < 0 || px >= WORLD_W || py >= WORLD_H) {
    return TILE_KINDS.WATER;
  }
  const col = Math.floor(px / TILE);
  const row = Math.floor(py / TILE);
  return world.tiles[row * world.cols + col];
}

export function tileBlocked(world, px, py) {
  const tile = tileAt(world, px, py);
  return tile === TILE_KINDS.WATER || tile === TILE_KINDS.ROCK;
}

export function isBlocked(world, x, y, r = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r)) {
    return true;
  }
  const radius = Math.max(0, r);
  if (x - radius < 24 || y - radius < 24) {
    return true;
  }
  if (x + radius > WORLD_W - 24 || y + radius > WORLD_H - 24) {
    return true;
  }

  const minCol = Math.max(0, Math.floor((x - radius) / TILE));
  const maxCol = Math.min(world.cols - 1, Math.floor((x + radius) / TILE));
  const minRow = Math.max(0, Math.floor((y - radius) / TILE));
  const maxRow = Math.min(world.rows - 1, Math.floor((y + radius) / TILE));

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const tile = world.tiles[row * world.cols + col];
      if (tile !== TILE_KINDS.WATER && tile !== TILE_KINDS.ROCK) {
        continue;
      }
      const nearestX = clamp(x, col * TILE, (col + 1) * TILE);
      const nearestY = clamp(y, row * TILE, (row + 1) * TILE);
      if (distanceSquared(x, y, nearestX, nearestY) <= radius ** 2) {
        return true;
      }
    }
  }

  return world.structures.some((structure) => distanceSquared(
    x, y, structure.x, structure.y,
  ) <= (radius + STRUCTURE_RADIUS) ** 2);
}

export function nearestNode(world, x, y, maxDist = Infinity) {
  let nearest = null;
  let bestDistance = maxDist * maxDist;
  if (maxDist < 0 || Number.isNaN(maxDist)) {
    return null;
  }

  for (const node of world.nodes) {
    if (!node.alive) {
      continue;
    }
    const distance = distanceSquared(x, y, node.x, node.y);
    if (distance <= bestDistance && (nearest === null || distance < bestDistance)) {
      nearest = node;
      bestDistance = distance;
    }
  }
  return nearest;
}

export function damageNode(world, node, dmg) {
  if (!node || !node.alive || !Number.isFinite(dmg) || dmg <= 0) {
    return { yielded: null };
  }
  const rule = NODE_RULES[node.kind];
  if (!rule) {
    return { yielded: null };
  }

  node.hp = Math.max(0, node.hp - dmg);
  if (node.hp > 0) {
    return { yielded: null };
  }

  node.alive = false;
  node.respawnT = NODE_RESPAWN_S;
  world.stats.gathered[rule.yielded] += rule.amount;
  let bonus = null;
  if (node.kind === 'boulder' && world.rng() < 0.35) {
    world.stats.gathered.flint += 1;
    bonus = { yielded: 'flint', amount: 1 };
  }
  updateObjectives(world);
  return { yielded: rule.yielded, amount: rule.amount, bonus };
}

export function addStructure(world, kind, x, y) {
  if (kind !== 'campfire' && kind !== 'shelter') {
    return null;
  }
  if (isBlocked(world, x, y, STRUCTURE_RADIUS)) {
    return null;
  }
  const overlaps = world.structures.some((structure) => distanceSquared(
    x, y, structure.x, structure.y,
  ) < STRUCTURE_DISTANCE ** 2);
  if (overlaps) {
    return null;
  }

  const id = world.structures.reduce((max, structure) => Math.max(max, structure.id), 0) + 1;
  const structure = {
    id,
    kind,
    x,
    y,
    hp: 100,
    lit: kind === 'campfire',
    fuel: kind === 'campfire' ? 100 : 0,
  };
  world.structures.push(structure);
  world.stats.built += 1;
  updateObjectives(world);
  return structure;
}

export function nearestStructure(world, kind, x, y, maxDist = Infinity) {
  let nearest = null;
  let bestDistance = maxDist * maxDist;
  if (maxDist < 0 || Number.isNaN(maxDist)) {
    return null;
  }

  for (const structure of world.structures) {
    if (structure.kind !== kind) {
      continue;
    }
    const distance = distanceSquared(x, y, structure.x, structure.y);
    if (distance <= bestDistance && (nearest === null || distance < bestDistance)) {
      nearest = structure;
      bestDistance = distance;
    }
  }
  return nearest;
}

export function addLog(world, text) {
  world.log.push({ day: world.day, clock: clockString(world), text: String(text) });
  if (world.log.length > 40) {
    world.log.splice(0, world.log.length - 40);
  }
}

export function addBanner(world, text, sub = '') {
  world.banners.push({ text: String(text), sub: String(sub), t: 0, dur: 4 });
}

export function phaseOf(t) {
  if (t < NIGHT_START) {
    return 'day';
  }
  if (t < DUSK_END) {
    return 'dusk';
  }
  if (t < NIGHT_END) {
    return 'night';
  }
  return 'dawn';
}

export function clockString(world) {
  const rawMinutes = Math.floor(world.timeOfDay * 1440) + 360;
  const minutes = ((rawMinutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  const remainder = String(minutes % 60).padStart(2, '0');
  return `${hours}:${remainder}`;
}

export function isNight(world) {
  // The configured hostile night window includes dusk.
  return world.timeOfDay >= NIGHT_START && world.timeOfDay < NIGHT_END;
}

export function lightLevel(world) {
  const t = clamp(world.timeOfDay, 0, 1);
  let light = 1;

  if (t >= NIGHT_START && t < DUSK_END) {
    light = 1 - 0.65 * smoothStep((t - NIGHT_START) / (DUSK_END - NIGHT_START));
  } else if (t >= DUSK_END && t < NIGHT_END) {
    light = 0.35;
  } else if (t >= NIGHT_END) {
    const dawnProgress = NIGHT_END < 1 ? (t - NIGHT_END) / (1 - NIGHT_END) : 1;
    light = 0.35 + 0.65 * smoothStep(dawnProgress);
  }

  if (world.weather === 'fog') {
    light -= 0.1;
  } else if (world.weather === 'rain') {
    light -= 0.05;
  }
  return clamp(light, 0, 1);
}

function rollWeather(world) {
  const roll = world.rng();
  world.weather = roll < 0.55 ? 'clear' : roll < 0.8 ? 'rain' : 'fog';
  world.weatherT = rngRange(world.rng, 25, 50);
}

function updateObjectives(world) {
  const stats = world.stats;
  const total = RESOURCE_NAMES.reduce((sum, name) => sum + stats.gathered[name], 0);
  const counts = {
    'gather-wood': stats.gathered.wood,
    'build-fire': stats.built,
    'craft-axe': stats.crafted,
    'survive-night': stats.nightsSurvived,
    'gather-total': total,
    'survive-seven': stats.nightsSurvived,
  };

  for (const objective of world.objectives) {
    objective.have = counts[objective.id] ?? 0;
    objective.done = objective.have >= objective.need;
  }
}

function updateTimers(world, dt) {
  for (const node of world.nodes) {
    if (node.alive) {
      continue;
    }
    node.respawnT = Math.max(0, (node.respawnT ?? NODE_RESPAWN_S) - dt);
    if (node.respawnT <= EPSILON) {
      node.respawnT = 0;
      node.hp = node.maxHp;
      node.alive = true;
    }
  }

  for (const structure of world.structures) {
    if (structure.kind !== 'campfire' || !structure.lit) {
      continue;
    }
    structure.fuel = Math.max(0, structure.fuel - dt * (100 / 240));
    if (structure.fuel <= EPSILON) {
      structure.fuel = 0;
      structure.lit = false;
      addLog(world, 'The warden fire dies');
    }
  }

  for (const banner of world.banners) {
    banner.t += dt;
  }
  world.banners = world.banners.filter((banner) => banner.t <= banner.dur);

  for (const floater of world.floaters) {
    floater.t += dt;
    floater.y -= 22 * dt;
  }
  world.floaters = world.floaters.filter((floater) => floater.t <= 1.1);
}

function nextPhaseTime(t) {
  if (t < NIGHT_START) {
    return NIGHT_START;
  }
  if (t < DUSK_END) {
    return DUSK_END;
  }
  if (t < NIGHT_END) {
    return NIGHT_END;
  }
  return 1;
}

function startNextDay(world) {
  world.day += 1;
  world.timeOfDay = 0;
  world.phase = phaseOf(0);
  world.stats.nightsSurvived += 1;
  rollWeather(world);
  addLog(world, `Dawn of day ${world.day}`);
}

function checkVictory(world) {
  // Surviving 7 nights means reaching the dawn of day 8: the day counter
  // increments exactly as the seventh night ends, so day > WIN_DAYS is the win.
  if (!world.over && world.day > WIN_DAYS) {
    world.won = true;
    world.over = true;
    addBanner(world, 'You survived', `${WIN_DAYS} nights in the wilds.`);
  }
}

export function updateWorld(world, dt) {
  if (!Number.isFinite(dt) || dt < 0) {
    return;
  }

  world.elapsed += dt;
  world.phase = phaseOf(world.timeOfDay);
  updateObjectives(world);
  checkVictory(world);
  let remaining = dt;

  // Split at phase, day, and weather boundaries so long frames keep every event.
  while (remaining > 0) {
    if (world.timeOfDay >= 1) {
      startNextDay(world);
    }
    if (world.weatherT <= EPSILON) {
      rollWeather(world);
    }

    const wasNight = isNight(world);
    const boundary = nextPhaseTime(world.timeOfDay);
    const untilBoundary = (boundary - world.timeOfDay) * DAY_LENGTH_S;
    const step = Math.min(remaining, untilBoundary, world.weatherT);

    world.timeOfDay = step === untilBoundary
      ? boundary
      : Math.min(boundary, world.timeOfDay + step / DAY_LENGTH_S);
    world.weatherT -= step;
    remaining = Math.max(0, remaining - step);

    if (world.timeOfDay >= 1) {
      startNextDay(world);
    }
    world.phase = phaseOf(world.timeOfDay);
    updateTimers(world, step);

    if (!wasNight && isNight(world)) {
      addLog(world, `Night ${world.day} falls`);
    }
    if (world.weatherT <= EPSILON) {
      rollWeather(world);
    }

    updateObjectives(world);
    checkVictory(world);
  }
}

export function threatLevel(world) {
  let wolves = 0;
  let foxPresent = false;

  for (const creature of world.creatures) {
    if (creature.hp <= 0 || creature.alive === false || creature.state === 'dead') {
      continue;
    }
    if (creature.type === 'alpha') {
      return 3;
    }
    if (creature.type === 'wolf') {
      wolves += 1;
    } else if (creature.type === 'fox') {
      foxPresent = true;
    }
  }

  if (wolves >= 3) {
    return 3;
  }
  if (wolves > 0) {
    return 2;
  }
  return foxPresent ? 1 : 0;
}
