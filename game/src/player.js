import {
  WORLD_W, WORLD_H, PLAYER_SPEED, SPRINT_MULT,
  GATHER_RANGE, ATTACK_RANGE, RECIPES, TUNING,
} from "./config.js";
import {
  isBlocked, nearestNode, damageNode, addStructure,
  addLog, addBanner, isNight,
} from "./world.js";
import { damageCreature } from "./creatures.js";
import { sfx } from "./audio.js";

const SLOTS = ["wood", "stone", "berry", "fiber", "meat", "pelt", "flint", "bandage"];
const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, n));

function movePlayer(world, player, dx, dy) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (player.r * 0.5)));
  for (let i = 0; i < steps; i++) {
    const x = clamp(player.x + dx / steps, player.r, WORLD_W - player.r);
    if (!isBlocked(world, x, player.y, player.r)) {
      player.x = x;
    }
    const y = clamp(player.y + dy / steps, player.r, WORLD_H - player.r);
    if (!isBlocked(world, player.x, y, player.r)) {
      player.y = y;
    }
  }
}

export function createPlayer(world) {
  return {
    x: clamp(world.camp.x, 14, WORLD_W - 14),
    y: clamp(world.camp.y, 14, WORLD_H - 14),
    r: 14,
    dir: 1,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    warmth: 100,
    stamina: 100,
    inv: {
      wood: 0, stone: 0, berry: 0, fiber: 0,
      meat: 0, pelt: 0, flint: 0, bandage: 0,
    },
    tools: { axe: false, spear: false, torch: false },
    selected: 0,
    gatherT: 0,
    gatherTarget: null,
    attackT: 0,
    hurtT: 0,
    moving: false,
    facing: { x: 1, y: 0 },
    craftOpen: false,
    placeGhost: null,
    dead: false,
  };
}

export function canAfford(player, cost) {
  if (!cost || typeof cost !== "object" || Array.isArray(cost)) {
    return false;
  }
  return Object.entries(cost).every(([kind, n]) => (
    Object.prototype.hasOwnProperty.call(player.inv, kind)
    && Number.isFinite(n) && n >= 0 && player.inv[kind] >= n
  ));
}

export function spendCost(player, cost) {
  if (!canAfford(player, cost)) {
    return false;
  }
  for (const [kind, n] of Object.entries(cost)) {
    player.inv[kind] -= n;
  }
  return true;
}

export function healPlayer(player, n) {
  if (player.dead || !Number.isFinite(n) || n <= 0) {
    return 0;
  }
  const before = player.hp;
  player.hp = clamp(player.hp + n, 0, Math.min(100, player.maxHp));
  return player.hp - before;
}

function die(world, player, cause) {
  if (player.dead) {
    return;
  }
  player.hp = 0;
  player.dead = true;
  player.moving = false;
  player.gatherT = 0;
  player.gatherTarget = null;
  world.over = true;
  world.won = false;
  world.deathCause = cause;
  sfx.lose();
  addBanner(world, "RIN HAS FALLEN", cause);
}

export function damagePlayer(world, player, dmg, cause = "Torn down by wolves") {
  if (world.over || player.dead || !Number.isFinite(dmg) || dmg <= 0) {
    return 0;
  }
  const dealt = Math.min(player.hp, dmg);
  player.hp = Math.max(0, player.hp - dmg);
  player.hurtT = 0.35;
  world.stats.damageTaken += dmg;
  sfx.hurt();
  if (player.hp <= 0) {
    die(world, player, cause);
  }
  return dealt;
}

function floatText(world, x, y, text, color = "#e8d5a6") {
  world.floaters = world.floaters || [];
  world.floaters.push({ x, y, text, t: 0, color });
}

function litFire(structure) {
  return structure.kind === "campfire" && structure.lit
    && (structure.fuel === undefined || structure.fuel > 0);
}

function useBandage(world, player) {
  if (player.inv.bandage <= 0 || player.hp >= player.maxHp || player.dead) {
    return false;
  }
  player.inv.bandage--;
  const healed = healPlayer(player, 30);
  floatText(world, player.x, player.y - 24, `+${Math.round(healed)} HP`, "#a8dfac");
  sfx.ui();
  return true;
}

function craftRecipe(world, player, recipe) {
  if (!recipe) {
    return;
  }
  const id = recipe.id;
  const structure = id === "campfire" || id === "shelter";
  const tool = id === "axe" || id === "spear" || id === "torch";
  if ((!structure && !tool && id !== "bandage") || (tool && player.tools[id])) {
    return;
  }
  const cost = id === "bandage" ? { fiber: 5 } : recipe.cost;
  if (!canAfford(player, cost)) {
    addLog(world, "You need more supplies.");
    return;
  }
  if (structure) {
    player.placeGhost = id;
    player.craftOpen = false;
    return;
  }
  spendCost(player, cost);
  if (tool) {
    player.tools[id] = true;
  } else {
    player.inv.bandage++;
    useBandage(world, player);
  }
  world.stats.crafted++;
  sfx.craft();
  addLog(world, `Crafted ${recipe.name || id}.`);
}

function updatePlacement(world, player, mouse, clicked) {
  const kind = player.placeGhost;
  const radius = kind === "shelter" ? 38 : 24;
  const mx = Number.isFinite(mouse.wx) ? mouse.wx : player.x + player.facing.x * 64;
  const my = Number.isFinite(mouse.wy) ? mouse.wy : player.y + player.facing.y * 64;
  player.ghostX = clamp(mx, radius, WORLD_W - radius);
  player.ghostY = clamp(my, radius, WORLD_H - radius);
  if (!clicked) {
    return;
  }
  const recipe = RECIPES.find((entry) => entry.id === kind);
  const x = player.ghostX;
  const y = player.ghostY;
  if (!recipe || Math.hypot(x - player.x, y - player.y) > 260
    || isBlocked(world, x, y, radius) || !canAfford(player, recipe.cost)) {
    return;
  }
  const before = world.structures.length;
  const result = addStructure(world, kind, x, y);
  if (result === false || result === null
    || (result === undefined && world.structures.length === before)) {
    return;
  }
  spendCost(player, recipe.cost);
  player.placeGhost = null;
  sfx.build();
  addLog(world, `Built ${recipe.name || kind}.`);
}

function receiveYield(world, player, node, result) {
  if (!result || !result.yielded) {
    return;
  }
  const kind = result.yielded;
  const amount = Math.floor(result.amount ?? 1);
  if (SLOTS.includes(kind) && amount > 0) {
    player.inv[kind] += amount;
    floatText(world, node.x, node.y - 18, `+${amount} ${kind}`);
  }
  if (result.bonus && SLOTS.includes(result.bonus.yielded) && result.bonus.amount > 0) {
    player.inv[result.bonus.yielded] += Math.floor(result.bonus.amount);
    floatText(world, node.x, node.y - 34, `+${Math.floor(result.bonus.amount)} ${result.bonus.yielded}`, "#bac5ce");
  }
}

function updateGathering(world, player, holding, dt) {
  const found = holding ? nearestNode(world, player.x, player.y, GATHER_RANGE) : null;
  const node = found?.node ?? found;
  if (!node || !node.alive || node.hp <= 0
    || Math.hypot(node.x - player.x, node.y - player.y) > GATHER_RANGE) {
    player.gatherTarget = null;
    player.gatherT = 0;
    return;
  }
  if (player.gatherTarget !== node) {
    player.gatherTarget = node;
    player.gatherT = 0;
  }
  player.gatherT += dt * (player.tools.axe ? 1.6 : 1);
  while (player.gatherT >= 1) {
    player.gatherT -= 1;
    const result = damageNode(world, node, 1);
    receiveYield(world, player, node, result);
    sfx.chop();
    if (!node.alive || node.hp <= 0 || !world.nodes.includes(node)) {
      player.gatherTarget = null;
      player.gatherT = 0;
      break;
    }
  }
}

function attack(world, player) {
  if (player.attackT > 0) {
    return false;
  }
  const nearby = world.creatures.filter((c) => (
    !c.dead && c.hp > 0
    && Math.hypot(c.x - player.x, c.y - player.y) <= ATTACK_RANGE + 30
  ));
  if (!nearby.length) {
    return false;
  }
  player.attackT = player.tools.spear ? 0.32 : 0.45;
  const reach = ATTACK_RANGE + (player.tools.spear ? 30 : 0);
  let target = null;
  let closest = Infinity;
  for (const c of nearby) {
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const distance = Math.hypot(dx, dy);
    const dot = (dx * player.facing.x + dy * player.facing.y) / (distance || 1);
    if (distance <= reach && (distance < 1 || dot >= 0.15) && distance < closest) {
      target = c;
      closest = distance;
    }
  }
  if (target) {
    const damage = player.tools.spear ? 22 : player.tools.axe ? 12 : 8;
    const push = player.tools.spear ? 38 : 22;
    damageCreature(world, target, damage, player.facing.x * push, player.facing.y * push);
    sfx.chop();
  }
  return true;
}

function updateVitals(world, player, sprinting, dt) {
  const nearFire = world.structures.some((s) => (
    litFire(s) && Math.hypot(s.x - player.x, s.y - player.y) < 180
  ));
  const sheltered = world.structures.some((s) => (
    s.kind === "shelter"
    && Math.hypot(s.x - player.x, s.y - player.y) < 120
  ));
  player.hunger -= TUNING.hungerPerSec * dt * (sprinting ? 1.4 : 1);
  if (isNight(world)) {
    let protection = nearFire || sheltered ? 0.4 : 1;
    if (player.tools.torch) {
      protection *= 0.5;
    }
    player.warmth -= TUNING.warmthNightDrain * dt * protection;
  }
  if (!sheltered && world.weather === "rain") {
    player.warmth -= TUNING.warmthRainDrain * dt;
  }
  player.warmth = clamp(player.warmth + (nearFire ? 6 * dt : 0));
  player.hunger = clamp(player.hunger);
  const starvation = player.hunger <= 0 ? TUNING.hpStarvePerSec * dt : 0;
  const freezing = player.warmth <= 0 ? TUNING.hpFreezePerSec * dt : 0;
  const loss = starvation + freezing;
  player.hp = Math.max(0, player.hp - loss);
  world.stats.damageTaken += loss;
  if (player.hp <= 0) {
    const cause = loss > 0
      ? (freezing > starvation ? "Froze in the dark" : "Starved in the vale")
      : (world.deathCause || "Torn down by wolves");
    die(world, player, cause);
    return;
  }
  if (nearFire && player.hunger > 25) {
    healPlayer(player, TUNING.hpRegenNearFire * dt);
  }
  player.hp = clamp(player.hp, 0, player.maxHp);
}

export function updatePlayer(world, player, input, dt) {
  if (world.over || player.dead || !Number.isFinite(dt) || dt < 0) {
    return;
  }
  player.attackT = Math.max(0, player.attackT - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  const clicked = Boolean(input.mouse.clicked);
  if (clicked) {
    input.consumeClick();
  }
  const space = input.pressed("Space");
  let mx = Number(input.isDown("KeyD") || input.isDown("ArrowRight"))
    - Number(input.isDown("KeyA") || input.isDown("ArrowLeft"));
  let my = Number(input.isDown("KeyS") || input.isDown("ArrowDown"))
    - Number(input.isDown("KeyW") || input.isDown("ArrowUp"));
  const length = Math.hypot(mx, my);
  if (length > 0) {
    mx /= length;
    my /= length;
    player.facing = { x: mx, y: my };
  }
  const wantsSprint = length > 0 && player.stamina >= 10
    && (input.isDown("ShiftLeft") || input.isDown("ShiftRight"));
  const speed = PLAYER_SPEED * (wantsSprint ? SPRINT_MULT : 1);
  const oldX = player.x;
  const oldY = player.y;
  movePlayer(world, player, mx * speed * dt, my * speed * dt);
  player.moving = Math.hypot(player.x - oldX, player.y - oldY) > 0.001;
  const sprinting = wantsSprint && player.moving;
  player.stamina = clamp(player.stamina + (sprinting ? -18 * dt : !player.moving ? 12 * dt : 0));
  if (Number.isFinite(input.mouse.wx) && Number.isFinite(input.mouse.wy)
    && (!player.moving || input.mouse.down || clicked || space)) {
    const dx = input.mouse.wx - player.x;
    const dy = input.mouse.wy - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 2) {
      player.facing = { x: dx / distance, y: dy / distance };
    }
  }
  if (Math.abs(player.facing.x) > 0.01) {
    player.dir = Math.sign(player.facing.x);
  }
  if (input.pressed("KeyC")) {
    player.craftOpen = !player.craftOpen;
  }
  if (input.pressed("Escape")) {
    player.placeGhost = null;
    player.craftOpen = false;
  }
  for (let i = 0; i < 8; i++) {
    if (input.pressed(`Digit${i + 1}`)) {
      if (player.craftOpen && i < 6) {
        craftRecipe(world, player, RECIPES[i]);
      } else if (!player.craftOpen) {
        player.selected = i;
      }
    }
  }
  if (input.pressed("KeyQ")) {
    const food = player.inv.berry > 0 ? "berry" : player.inv.meat > 0 ? "meat" : null;
    if (food) {
      player.inv[food]--;
      player.hunger = clamp(player.hunger + (food === "berry" ? 22 : 38));
      healPlayer(player, food === "berry" ? 4 : 6);
      world.stats.eaten++;
      sfx.eat();
    }
  }
  if (input.pressed("KeyB")) {
    useBandage(world, player);
  }
  const placing = player.placeGhost !== null;
  if (placing) {
    updatePlacement(world, player, input.mouse, clicked);
  }
  if (!placing && !player.craftOpen && (clicked || space)) {
    attack(world, player);
  }
  const gathering = !placing && !player.craftOpen && player.attackT <= 0
    && (input.isDown("KeyE") || input.mouse.down);
  updateGathering(world, player, gathering, dt);
  updateVitals(world, player, sprinting, dt);
}
