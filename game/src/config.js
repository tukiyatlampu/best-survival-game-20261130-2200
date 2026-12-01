// EMBERVALE — tuning constants and the recipe table.
// Fresh rewrite: every number below is chosen from the design spec
// (7 nights, 120-second days, 98 nodes, 6 recipes), not copied.

export const TILE = 48;
export const WORLD_COLS = 48;
export const WORLD_ROWS = 36;
export const DAY_SECONDS = 120;
export const TOTAL_NIGHTS = 7;
export const REGROW_SECONDS = 45;
export const GATHER_RANGE = 92;
export const GATHER_INTERVAL = 0.5;
export const GATHER_INTERVAL_AXE = 0.32;
export const WALK_SPEED = 150;
export const SPRINT_SPEED = 235;
export const ATTACK_RANGE = 115;
export const ATTACK_RANGE_SPEAR = 150;
export const ATTACK_COOLDOWN = 0.45;
export const FIRE_LIGHT_RADIUS = 195;
export const FIRE_WARM_RADIUS = 175;

// Node mix must total 98: 46 pine / 18 boulder / 16 berry / 18 flax.
export const NODE_MIX = { pine: 46, boulder: 18, berry: 16, flax: 18 };
export const NODE_MAX_HP = { pine: 3, boulder: 4, berry: 2, flax: 2 };
export const NODE_YIELD = { pine: 'wood', boulder: 'stone', berry: 'berry', flax: 'fiber' };

export const RECIPES = [
  { key: 'campfire', name: 'Warden Fire', kind: 'structure', cost: { wood: 8, stone: 4 } },
  { key: 'shelter', name: 'Bough Shelter', kind: 'structure', cost: { wood: 14, fiber: 10 } },
  { key: 'axe', name: 'Stone Axe', kind: 'tool', cost: { wood: 4, stone: 3, fiber: 2 } },
  { key: 'spear', name: 'Vale Spear', kind: 'tool', cost: { wood: 5, stone: 4, fiber: 3 } },
  { key: 'torch', name: 'Resin Torch', kind: 'tool', cost: { wood: 3, fiber: 2 } },
  { key: 'bandage', name: 'Flax Bandage', kind: 'consumable', cost: { fiber: 3 } },
];

export const COST_LETTERS = { wood: 'W', stone: 'S', fiber: 'F', flint: 'T', berry: 'B', meat: 'M', pelt: 'P' };

export function costText(cost) {
  return Object.keys(cost)
    .map((k) => `${cost[k]}${COST_LETTERS[k] ?? k[0].toUpperCase()}`)
    .join(' ');
}

export const THREAT_NAMES = ['CALM', 'WARY', 'HUNTED', 'BESIEGED'];

export const INVENTORY_SLOTS = [
  { key: 'wood', letter: 'W', label: 'PINE WOOD', color: '#e8c86a' },
  { key: 'stone', letter: 'S', label: 'STONE', color: '#b9bec6' },
  { key: 'berry', letter: 'B', label: 'EMBERBERRY', color: '#d05545' },
  { key: 'fiber', letter: 'F', label: 'FLAX FIBER', color: '#c9d65a' },
  { key: 'meat', letter: 'M', label: 'WILD MEAT', color: '#c96a4a' },
  { key: 'pelt', letter: 'P', label: 'WOLF PELT', color: '#d8b98a' },
  { key: 'flint', letter: 'T', label: 'FLINT', color: '#9aa0a8' },
  { key: 'bandage', letter: 'B', label: 'BANDAGE', color: '#e8e0cc' },
];
