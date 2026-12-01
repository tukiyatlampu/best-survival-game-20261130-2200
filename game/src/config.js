export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const TILE = 48;
export const DAY_LENGTH_S = 120;
export const WIN_DAYS = 7;
export const PLAYER_SPEED = 170;
export const SPRINT_MULT = 1.45;
export const GATHER_RANGE = 70;
export const ATTACK_RANGE = 64;

export const ITEMS = {
  wood: {
    name: 'Pine Wood', icon: 'W', color: '#b68b58',
    desc: 'Resinous timber for tools, shelter, and a lasting fire.'
  },
  stone: {
    name: 'Stone', icon: 'S', color: '#a9b0b8',
    desc: 'Hard fragments for sturdy tools and fire rings.'
  },
  berry: {
    name: 'Emberberry', icon: 'B', color: '#e16a65',
    desc: 'A tart woodland berry that eases hunger.'
  },
  fiber: {
    name: 'Flax Fiber', icon: 'F', color: '#c6bf83',
    desc: 'Tough strands for bindings, wraps, and shelter.'
  },
  meat: {
    name: 'Wild Meat', icon: 'M', color: '#c87a71',
    desc: 'A substantial meal gathered from hunted wildlife.'
  },
  pelt: {
    name: 'Wolf Pelt', icon: 'P', color: '#a49b94',
    desc: 'Dense fur that holds warmth against the vale wind.'
  },
  flint: {
    name: 'Flint', icon: 'T', color: '#bac5ce',
    desc: 'A sharp mineral that strikes sparks and keeps an edge.'
  }
};

export const RECIPES = [
  {
    id: 'campfire',
    name: 'Warden Fire',
    key: '1',
    cost: { wood: 8, stone: 4 },
    desc: 'Place a fire to restore warmth and recover health nearby.',
    effect: 'campfire'
  },
  {
    id: 'shelter',
    name: 'Bough Shelter',
    key: '2',
    cost: { wood: 14, fiber: 10 },
    desc: 'Raise a shelter against cold rain and the night wind.',
    effect: 'shelter'
  },
  {
    id: 'axe',
    name: 'Stone Axe',
    key: '3',
    cost: { wood: 4, stone: 3, fiber: 2 },
    desc: 'Bind a stone head to a haft for faster gathering.',
    effect: 'axe'
  },
  {
    id: 'spear',
    name: 'Vale Spear',
    key: '4',
    cost: { wood: 5, stone: 4, fiber: 3 },
    desc: 'Fashion a pointed weapon to strike harder at predators.',
    effect: 'spear'
  },
  {
    id: 'torch',
    name: 'Resin Torch',
    key: '5',
    cost: { wood: 3, fiber: 2 },
    desc: 'Carry a flame to light the trees and ease the cold.',
    effect: 'torch'
  },
  {
    id: 'bandage',
    name: 'Flax Bandage',
    key: '6',
    cost: { fiber: 5 },
    desc: 'Weave a clean dressing to mend wounds.',
    effect: 'bandage'
  }
];

export const WEATHERS = ['clear', 'rain', 'fog'];

export const CREATURE_TYPES = {
  wolf: { name: 'Grey Wolf', hp: 30, speed: 120, dmg: 8, color: '#8a8f98' },
  alpha: { name: 'Alpha Wolf', hp: 70, speed: 150, dmg: 16, color: '#5d5a6e' },
  fox: { name: 'Ember Fox', hp: 12, speed: 190, dmg: 3, color: '#c96a2e' }
};

export const TILE_KINDS = {
  GRASS: 0,
  FOREST: 1,
  ROCK: 2,
  WATER: 3,
  CLEARING: 4
};

export const NODE_KINDS = {
  pine: { yields: 'wood', hp: 3, label: 'Pine' },
  boulder: { yields: 'stone', hp: 4, label: 'Flint Boulder' },
  berry: { yields: 'berry', hp: 2, label: 'Emberberry Bush' },
  flax: { yields: 'fiber', hp: 2, label: 'Flax Tuft' }
};

export const TUNING = {
  hungerPerSec: 0.55,
  warmthNightDrain: 1.1,
  warmthRainDrain: 0.8,
  hpStarvePerSec: 1.2,
  hpFreezePerSec: 1.0,
  hpRegenNearFire: 1.5,
  wolfDamageCooldown: 0.9,
  nightStart: 0.66,
  nightEnd: 0.97
};

export const WORLD_NAME = 'Ashenwood Vale';
export const PLAYER_NAME = 'Rin';
