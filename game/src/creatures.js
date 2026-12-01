// EMBERVALE — creatures: grey wolves that hunt in night packs, and the
// ember fox that steals food by day. Fresh rewrite from the design spec.

import { isNight, phaseOf, clockString, addLog, nearestLitFire, nearestNode } from './world.js';
import { FIRE_LIGHT_RADIUS } from './config.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function createCreature(world, kind, x, y) {
  const rng = world.rng ?? Math.random;
  const base = {
    kind, x, y,
    stateT: 0, attackCd: 0, alpha: false, dir: 1,
    legPhase: rng() * Math.PI * 2,
    tx: x, ty: y, wanderT: 0,
  };
  if (kind === 'wolf') {
    return { ...base, hp: 60, maxHp: 60, speed: 78, state: 'stalk' };
  }
  if (kind === 'fox') {
    return { ...base, hp: 25, maxHp: 25, speed: 112, state: 'prowl' };
  }
  return { ...base, hp: 40, maxHp: 40, speed: 70, state: 'prowl' };
}

// A night pack: 2–5 wolves circling in from the dark, an alpha from night 3.
export function spawnNightPack(world) {
  if (!isNight(world)) return 0;
  const p = world.player;
  if (!p) return 0;
  const rng = world.rng;
  const n = 2 + Math.floor(rng() * 4);
  let spawned = 0;
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const d = 480 + rng() * 140;
    const x = clamp(p.x + Math.cos(a) * d, 40, world.width - 40);
    const y = clamp(p.y + Math.sin(a) * d, 40, world.height - 40);
    const c = createCreature(world, 'wolf', x, y);
    if (world.day >= 3 && i === 0) {
      c.alpha = true;
      c.hp = 90;
      c.maxHp = 90;
      c.speed = 88;
    }
    world.creatures.push(c);
    spawned++;
  }
  addLog(world, 'Night falls — the pack comes');
  return spawned;
}

function updateWolf(world, c, p, dt, dist, ux, uy) {
  const daylight = phaseOf(world) === 'dawn' || phaseOf(world) === 'day';
  // Wolves flee at dawn, and a badly wounded wolf breaks off.
  if (daylight && c.state !== 'flee') { c.state = 'flee'; c.stateT = 0; }
  if (c.hp < c.maxHp * 0.25 && c.state !== 'flee') { c.state = 'flee'; c.stateT = 0; }

  if (c.state === 'flee') {
    c.x -= ux * 130 * dt;
    c.y -= uy * 130 * dt;
    return;
  }

  // Wolves will not cross a lit fire's glow: they pace the fireline.
  if (c.state === 'hunt') {
    const fire = nearestLitFire(world, c.x, c.y, 240);
    if (fire) {
      const fd = Math.hypot(c.x - fire.s.x, c.y - fire.s.y);
      if (fd < FIRE_LIGHT_RADIUS) {
        c.x += -uy * 42 * dt;
        c.y += ux * 42 * dt;
        const fd2 = Math.hypot(c.x - fire.s.x, c.y - fire.s.y) || 1;
        if (fd2 < FIRE_LIGHT_RADIUS - 5) {
          c.x = fire.s.x + ((c.x - fire.s.x) / fd2) * (FIRE_LIGHT_RADIUS - 5);
          c.y = fire.s.y + ((c.y - fire.s.y) / fd2) * (FIRE_LIGHT_RADIUS - 5);
        }
        return;
      }
    }
  }

  if (c.state === 'stalk') {
    if (dist < 300 || p.hp < 60 || c.stateT > 6) {
      c.state = 'hunt';
      c.stateT = 0;
    } else {
      c.x += ux * 46 * dt;
      c.y += uy * 46 * dt;
    }
  } else if (c.state === 'hunt') {
    if (dist > 34) {
      c.x += ux * c.speed * dt;
      c.y += uy * c.speed * dt;
    } else if (c.attackCd <= 0) {
      c.attackCd = 1.1;
      const dmg = c.alpha ? 12 : 8;
      p.hp = Math.max(0, p.hp - dmg);
      p.hurtT = 0.6;
      world.stats.damageTaken += dmg;
      addLog(world, `A wolf bites Rin — ${dmg} damage`);
      if (p.hp <= 0) {
        p.dead = true;
        world.over = true;
        world.lost = true;
        world.screen = 'dead';
      }
    }
  }
  c.dir = ux >= 0 ? 1 : -1;
}

function updateFox(world, c, p, dt, dist, ux, uy) {
  if (c.state === 'steal') {
    // Bolt with the stolen berry.
    c.x -= ux * 130 * dt;
    c.y -= uy * 130 * dt;
    if (dist > 500) c.state = 'prowl';
    return;
  }
  // Wander between berry bushes; drift toward the player when it smells food.
  c.wanderT -= dt;
  if (c.wanderT <= 0) {
    c.wanderT = 2 + Math.random() * 2;
    const bush = nearestNode(world, c.x, c.y, 'berry');
    if (bush && Math.hypot(bush.x - c.x, bush.y - c.y) < 500) {
      c.tx = bush.x;
      c.ty = bush.y;
    } else {
      c.tx = c.x + (Math.random() * 2 - 1) * 160;
      c.ty = c.y + (Math.random() * 2 - 1) * 160;
    }
  }
  const tdx = c.tx - c.x;
  const tdy = c.ty - c.y;
  const td = Math.hypot(tdx, tdy);
  if (td > 12) {
    c.x += (tdx / td) * 55 * dt;
    c.y += (tdy / td) * 55 * dt;
  }
  c.dir = tdx >= 0 ? 1 : -1;
  if (dist < 70 && p.inv.berry > 0) {
    p.inv.berry -= 1;
    c.state = 'steal';
    c.stateT = 0;
    addLog(world, 'An ember fox steals a berry');
  }
}

export function updateCreatures(world, dt) {
  const p = world.player;
  if (!p || world.over) return;
  for (const c of world.creatures) {
    c.stateT += dt;
    c.attackCd = Math.max(0, c.attackCd - dt);
    c.legPhase += dt * (c.state === 'hunt' ? 11 : 6);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    if (c.kind === 'wolf') updateWolf(world, c, p, dt, dist, ux, uy);
    else updateFox(world, c, p, dt, dist, ux, uy);
  }
  // Keep the pack from stacking on one point.
  for (let i = 0; i < world.creatures.length; i++) {
    for (let j = i + 1; j < world.creatures.length; j++) {
      const a = world.creatures[i];
      const b = world.creatures[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 42) {
        const push = (42 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  // A fled creature that runs far enough is gone.
  world.creatures = world.creatures.filter((c) => {
    if (c.state === 'flee' && Math.hypot(c.x - p.x, c.y - p.y) > 950) return false;
    return true;
  });
}

export function damageCreature(world, c, dmg, kx = 0, ky = 0) {
  if (c.hp <= 0) return;
  c.hp -= dmg;
  c.x += kx;
  c.y += ky;
  if (c.hp > 0) {
    // A wounded stalker commits to the hunt.
    if (c.kind === 'wolf' && c.state === 'stalk') {
      c.state = 'hunt';
      c.stateT = 0;
    }
    return;
  }
  c.hp = 0;
  const i = world.creatures.indexOf(c);
  if (i >= 0) world.creatures.splice(i, 1);
  if (c.kind === 'wolf') {
    world.drops.push({ kind: 'meat', x: c.x - 8, y: c.y + 6, t: 0 });
    world.drops.push({ kind: 'pelt', x: c.x + 10, y: c.y - 4, t: 0 });
    addLog(world, 'A grey wolf falls');
  } else {
    world.drops.push({ kind: 'pelt', x: c.x, y: c.y, t: 0 });
    addLog(world, 'The ember fox is driven off');
  }
  world.stats.kills += 1;
}
