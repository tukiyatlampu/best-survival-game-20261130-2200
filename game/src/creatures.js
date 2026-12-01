import { WORLD_W, WORLD_H, CREATURE_TYPES } from "./config.js";
import { isBlocked, tileBlocked, isNight, addBanner, addLog } from "./world.js";
import { damagePlayer } from "./player.js";
import { sfx } from "./audio.js";

const TAU = Math.PI * 2;
const NAMES = { wolf: "GREY WOLF", alpha: "ALPHA WOLF", fox: "EMBER FOX" };
const STATES = {
  prowl: "PROWLING",
  stalk: "STALKING",
  hunt: "HUNTING",
  attack: "ATTACKING",
  sneak: "SNEAKING",
  flee: "FLEEING",
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function litFire(structure) {
  return structure.kind === "campfire" && structure.lit
    && (structure.fuel === undefined || structure.fuel > 0);
}

function moveBody(world, body, dx, dy, allowExit = false) {
  const oldX = body.x;
  const oldY = body.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (body.r * 0.5)));
  const passable = (x, y) => (
    (allowExit && (x < body.r || y < body.r
      || x > WORLD_W - body.r || y > WORLD_H - body.r))
    || !isBlocked(world, x, y, body.r)
  );
  for (let i = 0; i < steps; i++) {
    let x = body.x + dx / steps;
    if (!allowExit) {
      x = clamp(x, body.r, WORLD_W - body.r);
    }
    if (passable(x, body.y)) {
      body.x = x;
    }
    let y = body.y + dy / steps;
    if (!allowExit) {
      y = clamp(y, body.r, WORLD_H - body.r);
    }
    if (passable(body.x, y)) {
      body.y = y;
    }
  }
  return Math.hypot(body.x - oldX, body.y - oldY);
}

function advance(world, c, x, y, speed, dt, allowExit = false) {
  const dx = x - c.x;
  const dy = y - c.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.001) {
    return;
  }
  const step = Math.min(distance, speed * dt);
  const moved = moveBody(world, c, dx / distance * step, dy / distance * step, allowExit);
  if (step > 0 && moved < step * 0.1) {
    const side = Math.sin(c.wanderA) >= 0 ? 1 : -1;
    moveBody(world, c, -dy / distance * step * side, dx / distance * step * side, allowExit);
  }
}

function wander(world, c, dt) {
  c.wanderT -= dt;
  if (c.wanderT <= 0) {
    c.wanderT = 1.5 + world.rng() * 3;
    c.wanderA += (world.rng() - 0.5) * Math.PI;
  }
  if (c.x < 50 || c.y < 50 || c.x > WORLD_W - 50 || c.y > WORLD_H - 50) {
    c.wanderA = Math.atan2(WORLD_H / 2 - c.y, WORLD_W / 2 - c.x);
  }
  c.target = { x: c.x + Math.cos(c.wanderA) * 80, y: c.y + Math.sin(c.wanderA) * 80 };
  advance(world, c, c.target.x, c.target.y, c.speed * (c.type === "fox" ? 0.5 : 0.35), dt);
}

export function createCreature(world, type, x, y) {
  const definition = CREATURE_TYPES[type] || {};
  const hp = definition.hp ?? (type === "alpha" ? 70 : type === "fox" ? 12 : 30);
  world._creatureId = (world._creatureId || 0) + 1;
  return {
    id: world._creatureId,
    type,
    x,
    y,
    r: type === "alpha" ? 20 : 14,
    hp,
    maxHp: hp,
    speed: definition.speed ?? (type === "alpha" ? 150 : type === "fox" ? 190 : 120),
    dmg: definition.dmg ?? (type === "alpha" ? 16 : type === "fox" ? 3 : 8),
    state: "prowl",
    target: null,
    attackT: 0,
    howlT: 0,
    wanderA: world.rng() * TAU,
    wanderT: 0,
    flashT: 0,
    dead: false,
  };
}

function spawnPosition(world, minDistance, maxDistance, radius) {
  for (let attempt = 0; attempt < 96; attempt++) {
    const angle = world.rng() * TAU;
    const distance = minDistance + world.rng() * (maxDistance - minDistance);
    const x = world.player.x + Math.cos(angle) * distance;
    const y = world.player.y + Math.sin(angle) * distance;
    if (x < radius || y < radius || x > WORLD_W - radius || y > WORLD_H - radius) {
      continue;
    }
    if (tileBlocked(world, x, y) || isBlocked(world, x, y, radius)) {
      continue;
    }
    if (!world.creatures.some((c) => !c.dead && Math.hypot(c.x - x, c.y - y) < 48)) {
      return { x, y };
    }
  }
  return null;
}

export function spawnNightPack(world) {
  if (world.over || !isNight(world) || world._packSpawnedDay === world.day) {
    return 0;
  }
  world._packSpawnedDay = world.day;
  const count = Math.min(5, 2 + Math.floor(world.day / 2));
  let spawned = 0;
  for (let i = 0; i < count; i++) {
    const type = world.day >= 3 && i === 0 ? "alpha" : "wolf";
    const position = spawnPosition(world, 550, 800, type === "alpha" ? 20 : 14);
    if (position) {
      world.creatures.push(createCreature(world, type, position.x, position.y));
      spawned++;
    }
  }
  if (spawned > 0) {
    sfx.howl();
    addBanner(world, "WOLVES IN THE TREES", "Something is circling the firelight");
    addLog(world, "Wolves are circling beyond the firelight.");
  }
  return spawned;
}

export function spawnFox(world) {
  if (world.over || isNight(world)
    || world.creatures.some((c) => c.type === "fox" && !c.dead && c.hp > 0)) {
    return null;
  }
  const position = spawnPosition(world, 500, 500, 14);
  if (!position) {
    return null;
  }
  const fox = createCreature(world, "fox", position.x, position.y);
  world.creatures.push(fox);
  return fox;
}

function removeCreature(world, c) {
  const index = world.creatures.indexOf(c);
  if (index !== -1) {
    world.creatures.splice(index, 1);
  }
}

function resolveDeath(world, c) {
  if (!c._deathHandled) {
    c._deathHandled = true;
    c.dead = true;
    c.hp = 0;
    world.drops = world.drops || [];
    world.drops.push(
      { kind: "meat", x: c.x - 7, y: c.y + 4, n: 1 + Math.floor(world.rng() * 2) },
      { kind: "pelt", x: c.x + 7, y: c.y - 4, n: 1 },
    );
    world.stats.kills++;
    addLog(world, `${NAMES[c.type] || c.type} has fallen.`);
  }
  removeCreature(world, c);
}

export function damageCreature(world, c, dmg, kx = 0, ky = 0) {
  if (!c || c.dead || !Number.isFinite(dmg) || dmg <= 0) {
    return 0;
  }
  const dealt = Math.min(Math.max(0, c.hp), dmg);
  c.hp = Math.max(0, c.hp - dmg);
  c.flashT = 0.15;
  moveBody(world, c, Number.isFinite(kx) ? kx : 0, Number.isFinite(ky) ? ky : 0);
  world.floaters = world.floaters || [];
  world.floaters.push({ x: c.x, y: c.y - c.r, text: `-${Math.round(dealt)}`, t: 0, color: "#f3a39a" });
  if (c.type === "fox") {
    c._fleeing = true;
    c.state = "flee";
    c.target = null;
  }
  if (c.hp <= 0) {
    resolveDeath(world, c);
  }
  return dealt;
}

export function nearestCreature(world, x, y, maxDist = Infinity) {
  let nearest = null;
  let distance = maxDist;
  for (const c of world.creatures) {
    if (!c.dead && c.hp > 0) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d <= distance && (!nearest || d < distance)) {
        nearest = c;
        distance = d;
      }
    }
  }
  return nearest;
}

function fleeWolf(world, c, dt, dawn) {
  c.state = "flee";
  c._fleeT = (c._fleeT || 0) + dt;
  const angle = Math.atan2(c.y - world.player.y, c.x - world.player.x);
  c.target = { x: c.x + Math.cos(angle) * 1200, y: c.y + Math.sin(angle) * 1200 };
  advance(world, c, c.target.x, c.target.y, c.speed * 1.15, dt, true);
  const outside = c.x < -c.r || c.y < -c.r || c.x > WORLD_W + c.r || c.y > WORLD_H + c.r;
  if (outside || Math.hypot(c.x - world.player.x, c.y - world.player.y) > 1000 || c._fleeT >= 20) {
    removeCreature(world, c);
    world.stats.wolvesDrivenOff++;
    if (dawn && world._packGoneLogDay !== world.day) {
      world._packGoneLogDay = world.day;
      addLog(world, "The pack melts back into the trees");
    }
  }
}

function foxExit(c) {
  const exits = [
    { x: -c.r * 2, y: c.y },
    { x: WORLD_W + c.r * 2, y: c.y },
    { x: c.x, y: -c.r * 2 },
    { x: c.x, y: WORLD_H + c.r * 2 },
  ];
  return exits.reduce((best, point) => (
    Math.hypot(point.x - c.x, point.y - c.y)
      < Math.hypot(best.x - c.x, best.y - c.y) ? point : best
  ));
}

function updateFox(world, c, dt) {
  const player = world.player;
  const dx = c.x - player.x;
  const dy = c.y - player.y;
  const distance = Math.hypot(dx, dy);
  const lookingAtFox = (dx * player.facing.x + dy * player.facing.y) / (distance || 1) > 0.35;
  const chased = distance < 120 && (player.attackT > 0 || (player.moving && lookingAtFox));
  if (chased && !c._fleeing) {
    c._fleeing = true;
    c.target = null;
  }
  if (c._fleeing) {
    c.state = "flee";
    c._fleeT = (c._fleeT || 0) + dt;
    c.target = c.target || foxExit(c);
    advance(world, c, c.target.x, c.target.y, c.speed * 1.4, dt, true);
    if (c.x < 0 || c.y < 0 || c.x > WORLD_W || c.y > WORLD_H || c._fleeT >= 20) {
      removeCreature(world, c);
    }
    return;
  }
  const food = player.inv.berry > 0 ? "berry" : player.inv.meat > 0 ? "meat" : null;
  if (food && distance < 260) {
    c.state = "sneak";
    c.target = { x: player.x, y: player.y };
    advance(world, c, player.x, player.y, c.speed * 0.55, dt);
    if (Math.hypot(c.x - player.x, c.y - player.y) <= 30) {
      player.inv[food]--;
      c._fleeing = true;
      c.target = null;
      c.state = "flee";
      addLog(world, "An ember fox snatched your food!");
      sfx.pickup();
    }
  } else {
    c.state = "prowl";
    wander(world, c, dt);
  }
}

function updateWolf(world, c, fires, playerAtFire, night, dt) {
  const player = world.player;
  if (!night) {
    c._dawnFlee = true;
  }
  if (c._dawnFlee || c.hp < c.maxHp * 0.25) {
    fleeWolf(world, c, dt, Boolean(c._dawnFlee));
    return;
  }
  let fire = null;
  let fireDistance = Infinity;
  for (const candidate of fires) {
    const distance = Math.hypot(candidate.x - c.x, candidate.y - c.y);
    if (distance < fireDistance) {
      fire = candidate;
      fireDistance = distance;
    }
  }
  if (fire && fireDistance < (c.type === "alpha" ? 90 : 170)) {
    c.state = "prowl";
    c._fleeT = 0;
    const angle = fireDistance > 0.001 ? Math.atan2(c.y - fire.y, c.x - fire.x) : c.wanderA;
    c.target = { x: c.x + Math.cos(angle) * 200, y: c.y + Math.sin(angle) * 200 };
    advance(world, c, c.target.x, c.target.y, c.speed * 0.9, dt);
    return;
  }
  if (playerAtFire && c.type !== "alpha") {
    fleeWolf(world, c, dt, false);
    return;
  }
  c._fleeT = 0;
  const distance = Math.hypot(player.x - c.x, player.y - c.y);
  c.target = { x: player.x, y: player.y };
  if (distance <= 26) {
    c.state = "attack";
    if (c.attackT <= 0) {
      c.attackT = 1.1;
      const angle = distance > 0.001 ? Math.atan2(player.y - c.y, player.x - c.x) : c.wanderA;
      damagePlayer(world, player, c.dmg, "Torn down by wolves");
      if (!player.dead) {
        moveBody(world, player, Math.cos(angle) * 30, Math.sin(angle) * 30);
      }
    }
  } else if (distance < 240 || player.hp < 40) {
    c.state = "hunt";
    advance(world, c, player.x, player.y, c.speed, dt);
  } else if (night && distance < 650) {
    c.state = "stalk";
    advance(world, c, player.x, player.y, c.speed * 0.6, dt);
  } else {
    c.state = "prowl";
    wander(world, c, dt);
    if (c.howlT <= 0) {
      c.howlT = 10 + world.rng() * 18;
      if (world.rng() < 0.25) {
        sfx.howl();
      }
    }
  }
}

function separateCreatures(world) {
  const creatures = world.creatures.filter((c) => !c.dead && c.hp > 0);
  for (let i = 0; i < creatures.length; i++) {
    for (let j = i + 1; j < creatures.length; j++) {
      const a = creatures[i];
      const b = creatures[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minimum = Math.max(24, a.r + b.r);
      if (distance >= minimum) {
        continue;
      }
      if (distance < 0.001) {
        const angle = world.rng() * TAU;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
      } else {
        dx /= distance;
        dy /= distance;
      }
      const push = (minimum - distance) * 0.5;
      moveBody(world, a, -dx * push, -dy * push, a.state === "flee");
      moveBody(world, b, dx * push, dy * push, b.state === "flee");
    }
  }
}

export function updateCreatures(world, dt) {
  if (world.over || world.player.dead || !Number.isFinite(dt) || dt < 0) {
    return;
  }
  world.drops = world.drops || [];
  const night = isNight(world);
  const fires = world.structures.filter(litFire);
  const playerAtFire = fires.some((fire) => (
    Math.hypot(fire.x - world.player.x, fire.y - world.player.y) < 150
  ));
  if (!night && !world.creatures.some((c) => c.type === "fox" && !c.dead && c.hp > 0)
    && world.rng() < 1 - Math.exp(-dt / 45)) {
    spawnFox(world);
  }
  for (const c of [...world.creatures]) {
    if (c.dead || c.hp <= 0) {
      resolveDeath(world, c);
      continue;
    }
    c.attackT = Math.max(0, c.attackT - dt);
    c.howlT = Math.max(0, c.howlT - dt);
    c.flashT = Math.max(0, c.flashT - dt);
    if (c.type === "fox") {
      updateFox(world, c, dt);
    } else {
      updateWolf(world, c, fires, playerAtFire, night, dt);
    }
    if (world.over) {
      return;
    }
  }
  separateCreatures(world);
}

export function creatureLabel(c) {
  const definition = CREATURE_TYPES[c.type] || {};
  const name = String(definition.name || NAMES[c.type] || c.type).toUpperCase();
  const state = STATES[c.state] || String(c.state).toUpperCase();
  const percent = c.maxHp > 0 ? Math.round(clamp(c.hp / c.maxHp * 100, 0, 100)) : 0;
  return `${name} — ${state} ${percent}%`;
}
