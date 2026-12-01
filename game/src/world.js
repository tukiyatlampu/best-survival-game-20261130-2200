// EMBERVALE — world state: generation, clock, nodes, structures, threat.
// Fresh rewrite from the design spec. No code is reused from the old file.

import {
  TILE, WORLD_COLS, WORLD_ROWS, DAY_SECONDS, TOTAL_NIGHTS,
  REGROW_SECONDS, NODE_MIX, NODE_MAX_HP, FIRE_LIGHT_RADIUS,
} from './config.js';
import { createRng, randRange } from './random.js';

// Day phases over timeOfDay (0 = 06:00, 1 = next 06:00).
export function phaseOf(world) {
  const t = world.timeOfDay;
  if (t < 0.08) return 'dawn';
  if (t < 0.62) return 'day';
  if (t < 0.75) return 'dusk';
  return 'night';
}

export function isNight(world) {
  return phaseOf(world) === 'night';
}

// Clock: 06:00 at timeOfDay 0, 24 game-hours per 120 real seconds.
export function clockString(world) {
  const minutes = Math.floor(360 + world.timeOfDay * 1440);
  const hh = Math.floor(minutes / 60) % 24;
  const mm = minutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function addLog(world, text) {
  world.log.push({ day: world.day, clock: clockString(world), text });
  if (world.log.length > 40) world.log.shift();
}

export function addBanner(world, title, sub) {
  world.banners = [{ title, sub, t: 0 }];
}

export function createWorld(seed) {
  const rng = createRng(seed);
  const cols = WORLD_COLS;
  const rows = WORLD_ROWS;
  const tiles = new Uint8Array(cols * rows);
  for (let i = 0; i < tiles.length; i++) {
    const r = rng();
    tiles[i] = r < 0.55 ? 0 : r < 0.8 ? 1 : r < 0.92 ? 2 : 3;
  }
  // The deepwood: bottom-right quadrant grows darker, denser grass.
  for (let ty = 19; ty < rows; ty++) {
    for (let tx = 28; tx < cols; tx++) {
      if (rng() < 0.85) tiles[ty * cols + tx] = 2;
    }
  }
  // Camp clearing: 7x7 tiles of packed earth (tile 4) around the centre.
  const ccx = Math.floor(cols / 2);
  const ccy = Math.floor(rows / 2);
  for (let y = ccy - 3; y <= ccy + 3; y++) {
    for (let x = ccx - 3; x <= ccx + 3; x++) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) tiles[y * cols + x] = 4;
    }
  }
  const camp = { x: (ccx + 0.5) * TILE, y: (ccy + 0.5) * TILE };
  const width = cols * TILE;
  const height = rows * TILE;

  // Scatter the 98 gather nodes: pines, boulders, berry bushes, flax.
  const nodes = [];
  let id = 0;
  for (const kind of ['pine', 'boulder', 'berry', 'flax']) {
    for (let n = 0; n < NODE_MIX[kind]; n++) {
      let x = 0;
      let y = 0;
      let placed = false;
      for (let attempt = 0; attempt < 500 && !placed; attempt++) {
        x = 70 + rng() * (width - 140);
        y = 70 + rng() * (height - 140);
        if (Math.hypot(x - camp.x, y - camp.y) < 260) continue;
        let ok = true;
        for (const other of nodes) {
          if (Math.hypot(x - other.x, y - other.y) < 64) { ok = false; break; }
        }
        if (ok) placed = true;
      }
      if (!placed) {
        // Fallback: keep the exact node count even in a crowded corner.
        x = 70 + rng() * (width - 140);
        y = 70 + rng() * (height - 140);
      }
      nodes.push({
        id: id++, kind, x, y,
        hp: NODE_MAX_HP[kind], maxHp: NODE_MAX_HP[kind],
        alive: true, regrow: 0, phase: rng() * Math.PI * 2,
      });
    }
  }

  const world = {
    seed, rng, cols, rows, tile: TILE, width, height,
    tiles, camp, nodes,
    structures: [], creatures: [], drops: [],
    player: null,
    day: 1, timeOfDay: 0, time: 0, phase: 'dawn',
    weather: 'clear', weatherT: 35,
    over: false, won: false, lost: false, screen: 'title', paused: false,
    stats: {
      gathered: { wood: 0, stone: 0, berry: 0, fiber: 0 },
      crafted: 0, built: 0, kills: 0, nightsSurvived: 0, eaten: 0, damageTaken: 0,
    },
    log: [], banners: [],
    lastPackDay: 0, foxT: 40,
  };
  addLog(world, 'Rin wakes in the Ashenwood Vale');
  return world;
}

export function nearestNode(world, x, y, kind) {
  let best = null;
  let bestD = Infinity;
  for (const node of world.nodes) {
    if (!node.alive) continue;
    if (kind && node.kind !== kind) continue;
    const d = (node.x - x) * (node.x - x) + (node.y - y) * (node.y - y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

// Damage a node by one gather hit. Returns true when the node is felled.
export function damageNode(world, node, amount) {
  if (!node.alive) return false;
  node.hp -= amount;
  if (node.hp <= 0) {
    node.hp = 0;
    node.alive = false;
    node.regrow = REGROW_SECONDS;
    return true;
  }
  return false;
}

export function addStructure(world, kind, x, y) {
  const s = {
    kind, x, y,
    fuel: kind === 'campfire' ? 100 : 0,
    lit: kind === 'campfire',
  };
  world.structures.push(s);
  return s;
}

export function nearestLitFire(world, x, y, maxR = Infinity) {
  let best = null;
  let bestD = maxR;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { s: best, d: bestD } : null;
}

export function nearestUnlitFire(world, x, y, maxR = Infinity) {
  let best = null;
  let bestD = maxR;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || s.lit) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? { s: best, d: bestD } : null;
}

// Threat ladder 0 CALM / 1 WARY / 2 HUNTED / 3 BESIEGED, from the wolves'
// states and distances to the player.
export function threatLevel(world) {
  const p = world.player;
  if (!p) return 0;
  let level = 0;
  let huntingClose = 0;
  for (const c of world.creatures) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (c.kind === 'wolf') {
      if (c.state === 'hunt' && d < 400) huntingClose++;
      if (c.state === 'hunt' && d < 150) level = Math.max(level, 3);
      else if (d < 650) level = Math.max(level, 2);
      else level = Math.max(level, 1);
    } else if (d < 650) {
      level = Math.max(level, 1);
    }
  }
  if (huntingClose >= 2) level = 3;
  return level;
}

export function objectives(world) {
  const s = world.stats;
  const hasFire = world.structures.some((st) => st.kind === 'campfire');
  const hasShelter = world.structures.some((st) => st.kind === 'shelter');
  return [
    { text: 'Gather 10 wood', done: s.gathered.wood >= 10, progress: Math.min(s.gathered.wood, 10), target: 10, journal: false },
    { text: 'Build a warden fire before night 1', done: hasFire, progress: hasFire ? 1 : 0, target: 1, journal: false },
    { text: 'Craft any tool', done: s.crafted >= 1, progress: Math.min(s.crafted, 1), target: 1, journal: false },
    { text: 'Survive night 1', done: s.nightsSurvived >= 1, progress: Math.min(s.nightsSurvived, 1), target: 1, journal: false },
    { text: 'Raise a bough shelter', done: hasShelter, progress: hasShelter ? 1 : 0, target: 1, journal: true },
    { text: 'Survive 7 nights', done: s.nightsSurvived >= TOTAL_NIGHTS, progress: Math.min(s.nightsSurvived, TOTAL_NIGHTS), target: TOTAL_NIGHTS, journal: true },
  ];
}

export function updateWorld(world, dt) {
  if (world.over) return;
  world.time += dt;

  // Clock advance; a new day begins at 06:00, when the night just ended.
  world.timeOfDay += dt / DAY_SECONDS;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
    world.stats.nightsSurvived += 1;
    addLog(world, `Dawn of day ${world.day} — one more night behind`);
    if (world.day > TOTAL_NIGHTS && world.stats.nightsSurvived >= TOTAL_NIGHTS) {
      world.won = true;
      world.over = true;
      world.screen = 'win';
      addBanner(world, 'SEVEN NIGHTS SURVIVED', 'The vale lets Rin go. The fire will remember.');
      addLog(world, 'Seven nights survived');
      world.phase = phaseOf(world);
      return;
    }
  }
  world.phase = phaseOf(world);

  // Weather drifts every half-minute or so.
  world.weatherT -= dt;
  if (world.weatherT <= 0) {
    const r = world.rng();
    const next = r < 0.6 ? 'clear' : r < 0.85 ? 'rain' : 'fog';
    if (next !== world.weather) {
      world.weather = next;
      if (next === 'rain') addLog(world, 'Rain soaks the vale');
      if (next === 'fog') addLog(world, 'Fog rolls between the pines');
      if (next === 'clear') addLog(world, 'The sky clears over the vale');
    }
    world.weatherT = 30 + world.rng() * 40;
  }

  // Felled nodes regrow after 45 seconds.
  for (const node of world.nodes) {
    if (!node.alive) {
      node.regrow -= dt;
      if (node.regrow <= 0) {
        node.alive = true;
        node.hp = node.maxHp;
      }
    }
  }

  // Campfires burn fuel; a spent fire goes dark until relit.
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      s.fuel -= dt * (world.weather === 'rain' ? 0.9 : 0.55);
      if (s.fuel <= 0) {
        s.fuel = 0;
        s.lit = false;
        addLog(world, 'The warden fire burns out');
        addBanner(world, 'THE FIRE IS OUT', 'Flint and wood will wake it again');
      }
    }
  }

  // Drops fade after a minute and a half.
  for (let i = world.drops.length - 1; i >= 0; i--) {
    world.drops[i].t += dt;
    if (world.drops[i].t > 90) world.drops.splice(i, 1);
  }

  // Banners fade after a few seconds.
  for (let i = world.banners.length - 1; i >= 0; i--) {
    world.banners[i].t += dt;
    if (world.banners[i].t > 7) world.banners.splice(i, 1);
  }

  world.foxT -= dt;
}
