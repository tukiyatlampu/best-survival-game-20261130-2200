// EMBERVALE — the player: movement, vitals, gathering, crafting,
// building, eating, combat. Fresh rewrite from the design spec.

import {
  RECIPES, GATHER_RANGE, GATHER_INTERVAL, GATHER_INTERVAL_AXE,
  WALK_SPEED, SPRINT_SPEED, ATTACK_RANGE, ATTACK_RANGE_SPEAR,
  ATTACK_COOLDOWN, NODE_YIELD, FIRE_WARM_RADIUS,
} from './config.js';
import {
  nearestNode, damageNode, addStructure, nearestLitFire, nearestUnlitFire,
  addLog, addBanner, isNight, phaseOf,
} from './world.js';
import { damageCreature } from './creatures.js';

export function createPlayer(world) {
  return {
    x: world.camp.x + 10, y: world.camp.y + 30,
    hp: 100, hunger: 100, warmth: 100, stamina: 100,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, pelt: 0, flint: 0, bandage: 0 },
    tools: { axe: false, spear: false, torch: false },
    craftOpen: false, placeGhost: null, ghostX: 0, ghostY: 0,
    facing: { x: 0, y: 1 }, moving: false,
    gatherT: 0, gatherNode: null, attackCd: 0, hurtT: 0, dead: false,
  };
}

export function canAfford(p, cost) {
  for (const k of Object.keys(cost)) {
    if ((p.inv[k] ?? 0) < cost[k]) return false;
  }
  return true;
}

function spend(p, cost) {
  for (const k of Object.keys(cost)) p.inv[k] -= cost[k];
}

function tryCraft(world, player, recipe) {
  if (recipe.kind === 'tool' && player.tools[recipe.key]) return;
  if (!canAfford(player, recipe.cost)) {
    addLog(world, `Need ${Object.keys(recipe.cost).map((k) => `${recipe.cost[k]} ${k}`).join(', ')} for ${recipe.name}`);
    return;
  }
  spend(player, recipe.cost);
  if (recipe.kind === 'tool') {
    player.tools[recipe.key] = true;
    addLog(world, `Crafted ${recipe.name}`);
  } else if (recipe.kind === 'consumable') {
    player.inv.bandage += 1;
    addLog(world, 'Wove a flax bandage');
  }
  world.stats.crafted += 1;
}

function tryPlace(world, player, input) {
  const recipe = RECIPES.find((r) => r.key === player.placeGhost);
  if (!recipe) { player.placeGhost = null; return; }
  const tx = input.mouse.wx;
  const ty = input.mouse.wy;
  const dPlayer = Math.hypot(tx - player.x, ty - player.y);
  if (dPlayer > 320 || tx < 24 || ty < 24 || tx > world.width - 24 || ty > world.height - 24) {
    addLog(world, 'Too far to build there — stay close');
    player.placeGhost = null;
    return;
  }
  for (const s of world.structures) {
    if (Math.hypot(s.x - tx, s.y - ty) < 50) {
      addLog(world, 'Too close to another structure');
      player.placeGhost = null;
      return;
    }
  }
  if (!canAfford(player, recipe.cost)) {
    addLog(world, `Need more to build ${recipe.name}`);
    player.placeGhost = null;
    return;
  }
  spend(player, recipe.cost);
  addStructure(world, recipe.key, tx, ty);
  world.stats.built += 1;
  player.placeGhost = null;
  addLog(world, `Built ${recipe.name}`);
  if (recipe.key === 'campfire') {
    addBanner(world, 'THE FIRE IS LIT', 'Warmth and light — hold the night');
  }
}

function tryAttack(world, player, input) {
  if (player.attackCd > 0) return;
  player.attackCd = ATTACK_COOLDOWN;
  const range = player.tools.spear ? ATTACK_RANGE_SPEAR : ATTACK_RANGE;
  const dmg = player.tools.spear ? 26 : player.tools.axe ? 20 : 14;
  const cx = input.mouse.wx;
  const cy = input.mouse.wy;
  let best = null;
  let bestD = range;
  for (const c of world.creatures) {
    const d = Math.hypot(c.x - cx, c.y - cy);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (!best) return;
  const kx = (best.x - player.x) || 0;
  const ky = (best.y - player.y) || 0;
  const kl = Math.hypot(kx, ky) || 1;
  damageCreature(world, best, dmg, (kx / kl) * 26, (ky / kl) * 26);
}

export function updatePlayer(world, player, input, dt) {
  if (!player || player.dead || world.over) return;

  // --- movement (WASD / arrows, Shift to sprint) ---
  let mx = 0;
  let my = 0;
  if (input.isDown('KeyW') || input.isDown('ArrowUp')) my -= 1;
  if (input.isDown('KeyS') || input.isDown('ArrowDown')) my += 1;
  if (input.isDown('KeyA') || input.isDown('ArrowLeft')) mx -= 1;
  if (input.isDown('KeyD') || input.isDown('ArrowRight')) mx += 1;
  const sprinting = (input.isDown('ShiftLeft') || input.isDown('ShiftRight')) && player.stamina > 0;
  const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    player.x += (mx / len) * speed * dt;
    player.y += (my / len) * speed * dt;
    player.facing = { x: mx / len, y: my / len };
    player.moving = true;
    if (sprinting) player.stamina = Math.max(0, player.stamina - 14 * dt);
  } else {
    player.moving = false;
  }
  if (!sprinting) player.stamina = Math.min(100, player.stamina + 9 * dt);
  player.x = Math.max(24, Math.min(world.width - 24, player.x));
  player.y = Math.max(24, Math.min(world.height - 24, player.y));
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);

  // --- vitals: hunger always drains; warmth drains at night and in rain ---
  const phase = phaseOf(world);
  const nearFire = nearestLitFire(world, player.x, player.y, FIRE_WARM_RADIUS);
  player.hunger = Math.max(0, player.hunger - 0.35 * dt);
  if (isNight(world)) {
    player.warmth -= (player.tools.torch ? 0.35 : 0.7) * dt;
  } else if (phase === 'dusk') {
    player.warmth -= 0.2 * dt;
  } else if (phase === 'day' && world.weather === 'clear') {
    player.warmth = Math.min(100, player.warmth + 0.8 * dt);
  }
  if (world.weather === 'rain') player.warmth -= 0.5 * dt;
  if (nearFire) {
    player.warmth = Math.min(100, player.warmth + 9 * dt);
    player.hunger = Math.min(100, player.hunger + 1.6 * dt);
  }
  if (player.hunger <= 0) player.hp -= 2 * dt;
  if (player.warmth <= 0) { player.warmth = 0; player.hp -= 3 * dt; }
  player.warmth = Math.max(0, Math.min(100, player.warmth));
  if (player.hunger > 70 && player.warmth > 50 && player.hp > 0) {
    player.hp = Math.min(100, player.hp + 1 * dt);
  }
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
    world.over = true;
    world.lost = true;
    world.screen = 'dead';
    addBanner(world, 'THE VALE CLAIMS ANOTHER', `Rin lasted ${world.day} day${world.day === 1 ? '' : 's'}`);
    addLog(world, 'Rin falls in the Ashenwood Vale');
    return;
  }

  // --- craft menu ---
  if (input.pressed('KeyC')) {
    player.craftOpen = !player.craftOpen;
    if (!player.craftOpen) player.placeGhost = null;
  }
  for (let i = 1; i <= 6; i++) {
    if (!input.pressed(`Digit${i}`)) continue;
    if (!player.craftOpen) continue;
    const recipe = RECIPES[i - 1];
    if (!recipe) continue;
    if (recipe.kind === 'structure') {
      if (!canAfford(player, recipe.cost)) {
        addLog(world, `Need ${Object.keys(recipe.cost).map((k) => `${recipe.cost[k]} ${k}`).join(', ')} for ${recipe.name}`);
        continue;
      }
      player.placeGhost = recipe.key;
      player.ghostX = player.x + 60;
      player.ghostY = player.y;
    } else {
      tryCraft(world, player, recipe);
    }
  }
  if (player.placeGhost) {
    player.ghostX = input.mouse.wx;
    player.ghostY = input.mouse.wy;
  }

  // --- click: place a structure, or attack ---
  const clicked = input.consumeClick();
  if (clicked) {
    if (player.placeGhost) tryPlace(world, player, input);
    else tryAttack(world, player, input);
  }

  // --- gather (hold E) or relight a dead fire (hold E, flint + wood) ---
  if (input.isDown('KeyE')) {
    const node = nearestNode(world, player.x, player.y);
    if (node && Math.hypot(node.x - player.x, node.y - player.y) <= GATHER_RANGE) {
      player.gatherNode = node;
      player.gatherT += dt;
      const interval = player.tools.axe ? GATHER_INTERVAL_AXE : GATHER_INTERVAL;
      if (player.gatherT >= interval) {
        player.gatherT = 0;
        const felled = damageNode(world, node, 1);
        const res = NODE_YIELD[node.kind];
        player.inv[res] += 1;
        world.stats.gathered[res] += 1;
        if (felled) {
          if (node.kind === 'boulder') {
            player.inv.flint += 1;
            addLog(world, 'Flint knapped from the boulder');
          } else if (node.kind === 'pine') {
            addLog(world, 'Gathered pine wood');
          }
          player.gatherNode = null;
        }
      }
    } else {
      player.gatherNode = null;
      player.gatherT = 0;
      const fire = nearestUnlitFire(world, player.x, player.y, 90);
      if (fire && player.inv.flint >= 1 && player.inv.wood >= 2) {
        player.inv.flint -= 1;
        player.inv.wood -= 2;
        fire.s.lit = true;
        fire.s.fuel = 60;
        addLog(world, 'Relit the warden fire');
      }
    }
  } else {
    player.gatherNode = null;
    player.gatherT = 0;
  }

  // --- eat (Q: berry first, then meat) ---
  if (input.pressed('KeyQ')) {
    if (player.inv.berry > 0) {
      player.inv.berry -= 1;
      player.hunger = Math.min(100, player.hunger + 30);
      player.hp = Math.min(100, player.hp + 4);
      world.stats.eaten += 1;
      addLog(world, 'Ate an emberberry');
    } else if (player.inv.meat > 0) {
      player.inv.meat -= 1;
      player.hunger = Math.min(100, player.hunger + 45);
      player.hp = Math.min(100, player.hp + 6);
      world.stats.eaten += 1;
      addLog(world, 'Ate wild meat');
    }
  }

  // --- bandage (B) ---
  if (input.pressed('KeyB')) {
    if (player.inv.bandage > 0 && player.hp < 100) {
      player.inv.bandage -= 1;
      player.hp = Math.min(100, player.hp + 35);
      addLog(world, 'Bound the wound with flax');
    }
  }

  // --- pick up drops ---
  for (let i = world.drops.length - 1; i >= 0; i--) {
    const d = world.drops[i];
    if (Math.hypot(d.x - player.x, d.y - player.y) <= 26) {
      player.inv[d.kind] = (player.inv[d.kind] ?? 0) + 1;
      world.drops.splice(i, 1);
    }
  }
}
