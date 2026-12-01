// Headless simulation test for EMBERVALE (Node 22, no DOM, no browser).
// Run: node test-sim.mjs
// Exercises world gen, gathering, crafting, wolves, vitals, win/lose, shots.
import { createWorld, updateWorld, nearestNode, damageNode, addStructure, isNight, threatLevel } from './game/src/world.js';
import { createPlayer, updatePlayer, canAfford } from './game/src/player.js';
import { createCreature, spawnNightPack, updateCreatures, damageCreature } from './game/src/creatures.js';
import { stageShot } from './game/src/shots.js';

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}

class FakeInput {
  constructor() {
    this.down = new Set();
    this.once = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, wx: 0, wy: 0 };
  }
  hold(code) { this.down.add(code); }
  release(code) { this.down.delete(code); }
  press(code) { this.once.add(code); }
  pressed(code) { return this.once.delete(code); }
  isDown(code) { return this.down.has(code); }
  consumeClick() { const c = this.mouse.clicked; this.mouse.clicked = false; return c; }
}

const STEP = 1 / 60;
function sim(world, player, input, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    updateWorld(world, STEP);
    if (!world.over) updatePlayer(world, player, input, STEP);
    if (!world.over) updateCreatures(world, STEP);
  }
}

// 1. World generation
const w1 = createWorld(7);
const w2 = createWorld(7);
check('world: 98 nodes', w1.nodes.length === 98, `got ${w1.nodes.length}`);
check('world: deterministic tiles', Buffer.from(w1.tiles).equals(Buffer.from(w2.tiles)));
check('world: camp is clearing', w1.tiles[Math.floor(w1.camp.y / 48) * w1.cols + Math.floor(w1.camp.x / 48)] === 4);
check('world: nodes alive', w1.nodes.every((n) => n.alive && n.hp === n.maxHp));
const kinds = {};
for (const n of w1.nodes) kinds[n.kind] = (kinds[n.kind] || 0) + 1;
check('world: node mix 46/18/16/18', kinds.pine === 46 && kinds.boulder === 18 && kinds.berry === 16 && kinds.flax === 18, JSON.stringify(kinds));

// 2. Gathering: teleport next to a pine, hold E
const world = createWorld(7);
const player = createPlayer(world);
world.player = player;
const input = new FakeInput();
const pine = world.nodes.find((n) => n.kind === 'pine');
player.x = pine.x + 30; player.y = pine.y;
input.hold('KeyE');
sim(world, player, input, 5);
input.release('KeyE');
check('gather: wood in inventory', player.inv.wood >= 3, `wood=${player.inv.wood}`);
check('gather: stats tracked', world.stats.gathered.wood >= 3, `gathered=${world.stats.gathered.wood}`);

// 3. Crafting: axe via Digit3 with craft menu open
player.inv.wood = 10; player.inv.stone = 10; player.inv.fiber = 10;
input.press('KeyC');
sim(world, player, input, 0.1);
check('craft: menu opens', player.craftOpen === true);
input.press('Digit3');
sim(world, player, input, 0.1);
check('craft: axe owned', player.tools.axe === true, JSON.stringify(player.tools));
check('craft: cost spent', player.inv.wood === 6 && player.inv.stone === 7 && player.inv.fiber === 8, JSON.stringify(player.inv));
check('craft: stats.crafted', world.stats.crafted === 1, `crafted=${world.stats.crafted}`);

// 4. Build campfire via placement
player.inv.wood = 20; player.inv.stone = 10;
input.press('Digit1');
sim(world, player, input, 0.1);
check('build: ghost set', player.placeGhost === 'campfire', `ghost=${player.placeGhost}`);
player.ghostX = player.x + 60; player.ghostY = player.y;
world.player = player;
input.mouse.wx = player.x + 60; input.mouse.wy = player.y; input.mouse.clicked = true;
sim(world, player, input, 0.1);
check('build: campfire placed', world.structures.some((s) => s.kind === 'campfire'), `structures=${world.structures.length}`);
check('build: stats.built', world.stats.built === 1, `built=${world.stats.built}`);

// 5. Eating restores hunger
player.inv.berry = 5;
player.hunger = 50;
input.press('KeyQ');
sim(world, player, input, 0.1);
check('eat: berry eaten', player.inv.berry === 4 && player.hunger > 50, `hunger=${player.hunger} berry=${player.inv.berry}`);

// 6. Night pack spawns and hunts
const w3 = createWorld(11);
const p3 = createPlayer(w3);
w3.player = p3;
const in3 = new FakeInput();
w3.timeOfDay = 0.78;
const spawned = spawnNightPack(w3);
check('wolves: pack spawns at night', spawned >= 2, `spawned=${spawned}`);
const wolf = w3.creatures[0];
wolf.x = p3.x + 500; wolf.y = p3.y;
const d0 = Math.hypot(wolf.x - p3.x, wolf.y - p3.y);
sim(w3, p3, in3, 10);
const d1 = Math.hypot(wolf.x - p3.x, wolf.y - p3.y);
check('wolves: pack closes distance', d1 < d0, `d0=${Math.round(d0)} d1=${Math.round(d1)}`);
check('wolves: threat level 2+', threatLevel(w3) >= 2, `threat=${threatLevel(w3)}`);

// 7. Combat: player kills a wolf
const w4 = createWorld(13);
const p4 = createPlayer(w4);
w4.player = p4;
const c4 = createCreature(w4, 'wolf', p4.x + 40, p4.y);
w4.creatures.push(c4);
p4.facing = { x: 1, y: 0 };
const in4 = new FakeInput();
in4.mouse.clicked = true; in4.mouse.wx = p4.x + 40; in4.mouse.wy = p4.y;
sim(w4, p4, in4, 0.2);
check('combat: wolf damaged by click', c4.hp < c4.maxHp, `hp=${c4.hp}/${c4.maxHp}`);
damageCreature(w4, c4, 200, 0, 0);
check('combat: kill drops loot', w4.drops.length >= 2 && w4.stats.kills === 1, `drops=${w4.drops.length} kills=${w4.stats.kills}`);

// 8. Vitals: starvation and freezing kill
const w5 = createWorld(17);
const p5 = createPlayer(w5);
w5.player = p5;
const in5 = new FakeInput();
p5.hp = 5; p5.hunger = 0; p5.warmth = 100;
sim(w5, p5, in5, 10);
check('vitals: starvation kills', w5.over === true && p5.dead === true, `over=${w5.over} hp=${p5.hp}`);

// 9. Day rollover + win (player fed and warm so the clock, not hunger, is tested)
const w6 = createWorld(19);
const p6 = createPlayer(w6);
w6.player = p6;
const in6 = new FakeInput();
p6.hunger = 100; p6.warmth = 100; p6.inv.berry = 99;
w6.day = 7; w6.timeOfDay = 0.99; w6.stats.nightsSurvived = 7;
sim(w6, p6, in6, 10);
check('time: day 8 dawn reached', w6.day >= 8, `day=${w6.day}`);
check('win: survived 7 nights', w6.won === true && w6.over === true, `won=${w6.won} over=${w6.over}`);

// 10. Shots stage deterministically
for (const name of ['day', 'night', 'craft', 'dawn']) {
  const ws = createWorld(7);
  const ps = createPlayer(ws);
  ws.player = ps;
  const res = stageShot(name, ws, ps);
  check(`shot ${name}: stages`, res.screen === (name === 'dawn' ? 'win' : 'play') && ws.banners.length === 1, `screen=${res.screen}`);
}
const ws = createWorld(7);
const ps = createPlayer(ws);
stageShot('night', ws, ps);
check('shot night: 3 wolves hunting/stalking', ws.creatures.length === 3 && ws.creatures.some((c) => c.state === 'hunt'), `creatures=${ws.creatures.length}`);

// 11. Affordability helper
check('afford: exact cost ok', canAfford({ inv: { wood: 8, stone: 4 } }, { wood: 8, stone: 4 }) === true);
check('afford: short cost fails', canAfford({ inv: { wood: 7, stone: 4 } }, { wood: 8, stone: 4 }) === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
