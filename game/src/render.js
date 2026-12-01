import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, TILE, DAY_LENGTH_S, WIN_DAYS,
  ITEMS, RECIPES, CREATURE_TYPES, TILE_KINDS, NODE_KINDS, TUNING,
  WORLD_NAME, PLAYER_NAME,
} from './config.js';
import {
  clockString, phaseOf, lightLevel, threatLevel, THREAT_NAMES, isBlocked,
} from './world.js';
import { hashSeed } from './random.js';

const GAME_W = VIEW_W - 300;
const TAU = Math.PI * 2;
const SLOTS = ['wood', 'stone', 'berry', 'fiber', 'meat', 'pelt', 'flint', 'bandage'];
const STATES = {
  prowl: 'PROWLING',
  stalk: 'STALKING',
  hunt: 'HUNTING',
  attack: 'ATTACKING',
  flee: 'FLEEING',
};
const NODE_NAMES = {
  pine: 'Pine',
  boulder: 'Boulder',
  berry: 'Berry bush',
  flax: 'Flax',
};
const PAPER = '#eee2c9';
const MUTED = '#b5a487';
const GOLD = '#e7bc69';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function text(ctx, value, x, y, size = 13, color = PAPER, align = 'left', width = 0) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  let result = String(value);
  if (width && ctx.measureText(result).width > width) {
    while (result.length && ctx.measureText(`${result}…`).width > width) {
      result = result.slice(0, -1);
    }
    result += '…';
  }
  ctx.fillText(result, x, y);
}

function box(ctx, x, y, width, height, radius = 6) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function triangle(ctx, x, y, halfWidth, height, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - height);
  ctx.lineTo(x + halfWidth, y);
  ctx.lineTo(x - halfWidth, y);
  ctx.closePath();
  ctx.fill();
}

function circle(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

function glow(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function ring(ctx, x, y, radius, fraction, color, width = 3) {
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(fraction, 0, 1));
  ctx.stroke();
}

function tileKind(world, column, row) {
  const line = world.tiles[row];
  const value = Array.isArray(line) || ArrayBuffer.isView(line)
    ? line[column]
    : world.tiles[row * world.cols + column];
  return value && typeof value === 'object' ? value.kind : value;
}

function nodeKind(node) {
  if (typeof node.kind === 'string') {
    return node.kind.toLowerCase();
  }
  for (const name of Object.keys(NODE_NAMES)) {
    const definition = NODE_KINDS[name] ?? NODE_KINDS[name.toUpperCase()];
    if (definition !== undefined && (
      node.kind === definition ||
      (definition && typeof definition === 'object' && node.kind === definition.id)
    )) {
      return name;
    }
  }
  return '';
}

function visible(entity, camera, margin = 70) {
  return entity.x >= camera.x - margin && entity.y >= camera.y - margin &&
    entity.x <= camera.x + GAME_W + margin && entity.y <= camera.y + VIEW_H + margin;
}

function fireLit(structure) {
  return structure.kind === 'campfire' && structure.lit &&
    (structure.fuel === undefined || structure.fuel > 0);
}

function drawTerrain(ctx, world, camera, time) {
  const left = Math.max(0, Math.floor(camera.x / TILE));
  const top = Math.max(0, Math.floor(camera.y / TILE));
  const right = Math.min(world.cols, Math.ceil((camera.x + GAME_W) / TILE));
  const bottom = Math.min(world.rows, Math.ceil((camera.y + VIEW_H) / TILE));
  for (let row = top; row < bottom; row += 1) {
    for (let column = left; column < right; column += 1) {
      const kind = tileKind(world, column, row);
      const hash = hashSeed(`${world.seed}:${column}:${row}`) >>> 0;
      const shade = (hash % 15) - 7;
      const x = column * TILE;
      const y = row * TILE;
      let color = `rgb(${74 + shade},${122 + shade},${63 + shade})`;
      if (kind === TILE_KINDS.FOREST) color = '#2f5d33';
      if (kind === TILE_KINDS.ROCK) color = '#6f6f74';
      if (kind === TILE_KINDS.WATER) color = '#2e6f8e';
      if (kind === TILE_KINDS.CLEARING) color = '#8a7a4e';
      ctx.fillStyle = color;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      if (kind === TILE_KINDS.GRASS) {
        ctx.strokeStyle = 'rgba(28,66,34,0.35)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 2; i += 1) {
          const gx = x + 8 + ((hash >>> (i * 7 + 3)) % 32);
          const gy = y + 12 + ((hash >>> (i * 11 + 5)) % 26);
          ctx.beginPath();
          ctx.moveTo(gx - 3, gy + 3);
          ctx.lineTo(gx - 4, gy - 4);
          ctx.moveTo(gx, gy + 3);
          ctx.lineTo(gx, gy - 5);
          ctx.moveTo(gx + 3, gy + 3);
          ctx.lineTo(gx + 4, gy - 4);
          ctx.stroke();
        }
        if (hash % 11 === 0) {
          circle(ctx, x + 12 + (hash % 24), y + 12 + ((hash >>> 6) % 24), 2.5, '#c9a24e');
        }
        // Ashenwood identity: pale ash drifts and charred trunks from the old burn.
        if (hash % 7 === 0) {
          ctx.fillStyle = 'rgba(214,206,188,0.30)';
          ctx.beginPath();
          ctx.ellipse(x + 10 + (hash % 28), y + 14 + ((hash >>> 8) % 20), 12, 6, 0, 0, TAU);
          ctx.fill();
        }
        if (hash % 13 === 0) {
          ctx.fillStyle = '#2b2622';
          ctx.fillRect(x + 20 + (hash % 8), y + 8, 5, 22);
          circle(ctx, x + 22 + (hash % 8), y + 31, 1.8, '#e8783c');
        }
      }
      if (kind === TILE_KINDS.FOREST) {
        for (let i = 0; i < 3; i += 1) {
          const tx = x + 10 + ((hash >>> (i * 5)) % 29);
          const ty = y + 17 + i * 11;
          triangle(ctx, tx, ty, 6, 11, i === 1 ? '#264e2c' : '#38673a');
        }
      } else if (kind === TILE_KINDS.WATER) {
        ctx.strokeStyle = 'rgba(153,211,220,0.27)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 2; i += 1) {
          const sx = x + ((hash % 23 + i * 17 + time * 8) % 31);
          const sy = y + 14 + i * 20 + Math.sin(time * 2 + column + row) * 2;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 11, sy);
          ctx.stroke();
        }
      } else if (kind === TILE_KINDS.ROCK) {
        ctx.strokeStyle = 'rgba(38,40,48,0.16)';
        ctx.beginPath();
        ctx.moveTo(x + 7 + hash % 12, y + 11);
        ctx.lineTo(x + 24, y + 20);
        ctx.lineTo(x + 37, y + 18);
        ctx.stroke();
      }
    }
  }
  ctx.strokeStyle = 'rgba(235,207,140,0.30)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.arc(world.camp.x, world.camp.y, 86, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'CAMP', world.camp.x, world.camp.y + 103, 10, '#cbbb8a', 'center');
}

function drawNode(ctx, node) {
  const { x, y } = node;
  const kind = nodeKind(node);
  ctx.fillStyle = 'rgba(12,22,14,0.20)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, kind === 'pine' ? 25 : 20, 8, 0, 0, TAU);
  ctx.fill();
  if (kind === 'pine') {
    ctx.fillStyle = '#6a432d';
    ctx.fillRect(x - 5, y - 11, 10, 29);
    triangle(ctx, x, y + 4, 25, 40, '#244f32');
    triangle(ctx, x, y - 13, 19, 36, '#367146');
    triangle(ctx, x - 3, y - 19, 9, 23, '#47814d');
  } else if (kind === 'boulder') {
    const points = [[-23, 5], [-18, -13], [-3, -22], [16, -17], [25, 1], [14, 17], [-12, 19]];
    ctx.fillStyle = '#89898e';
    ctx.strokeStyle = '#56585e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 17.5, y + 12);
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      ctx.quadraticCurveTo(x + a[0], y + a[1], x + (a[0] + b[0]) / 2, y + (a[1] + b[1]) / 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e2e8ed';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 7, y - 15);
    ctx.lineTo(x + 7, y - 3);
    ctx.moveTo(x + 2, y - 9);
    ctx.lineTo(x + 12, y - 9);
    ctx.stroke();
  } else if (kind === 'berry') {
    circle(ctx, x - 9, y + 1, 12, '#244829');
    circle(ctx, x + 8, y, 13, '#2b5030');
    circle(ctx, x, y - 9, 14, '#315d32');
    for (const [dx, dy] of [[-10, -5], [1, -14], [11, -3], [-2, 5], [4, -3]]) {
      circle(ctx, x + dx, y + dy, 3, '#c64f4c');
    }
  } else if (kind === 'flax') {
    ctx.strokeStyle = '#bfca69';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 5; i += 1) {
      const dx = (i - 2) * 5;
      const height = 20 + (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(x + dx, y + 12);
      ctx.lineTo(x + dx + (i - 2) * 1.5, y + 12 - height);
      ctx.stroke();
      circle(ctx, x + dx + (i - 2) * 1.5, y + 12 - height, 2.5, '#d1d87c');
    }
  }
  if (node.hp < node.maxHp && node.maxHp > 0) {
    ring(ctx, x, y - 5, 31, 1 - node.hp / node.maxHp, '#ffffff', 2);
  }
}

function flame(ctx, x, y, scale, time) {
  const flicker = 1 + Math.sin(time * 13 + x * 0.07) * 0.12;
  for (const [dx, size, color] of [[-5, 0.8, '#e87525'], [5, 0.7, '#ffad36'], [0, 1, '#ffe17b']]) {
    const height = 28 * scale * size * flicker;
    const width = 9 * scale * size;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + dx * scale, y - height);
    ctx.bezierCurveTo(x + width + dx * scale, y - height * 0.45, x + width, y + 3, x, y + 3);
    ctx.bezierCurveTo(x - width, y + 3, x - width + dx * scale, y - height * 0.35, x + dx * scale, y - height);
    ctx.fill();
  }
}

function drawStructure(ctx, structure, time) {
  const { x, y } = structure;
  if (structure.kind === 'shelter') {
    triangle(ctx, x, y + 23, 42, 62, '#61412c');
    triangle(ctx, x + 8, y + 22, 25, 43, '#30281e');
    ctx.strokeStyle = '#b18a55';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 44, y + 26);
    ctx.lineTo(x, y - 42);
    ctx.lineTo(x + 44, y + 26);
    ctx.moveTo(x - 33, y + 9);
    ctx.lineTo(x + 24, y + 9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,180,116,0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x - 23 + i * 7, y + 13);
      ctx.lineTo(x - 2 + i * 2, y - 27);
      ctx.stroke();
    }
    return;
  }
  if (structure.kind !== 'campfire') return;
  const lit = fireLit(structure);
  if (lit) glow(ctx, x, y, 65, 'rgba(255,177,63,0.23)');
  for (let i = 0; i < 8; i += 1) {
    const angle = i * TAU / 8;
    circle(ctx, x + Math.cos(angle) * 19, y + Math.sin(angle) * 13, 4.5, '#898783');
  }
  ctx.strokeStyle = lit ? '#69412b' : '#65625e';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 4);
  ctx.lineTo(x + 12, y + 7);
  ctx.moveTo(x - 12, y + 7);
  ctx.lineTo(x + 12, y - 4);
  ctx.stroke();
  ctx.lineCap = 'butt';
  if (lit) flame(ctx, x, y, 1, time);
  else text(ctx, 'OUT', x, y - 22, 10, '#ccc4b7', 'center');
}

function drawDrop(ctx, drop) {
  const color = ITEMS[drop.kind]?.color || '#e3cb91';
  ctx.fillStyle = color;
  ctx.strokeStyle = '#30271d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(drop.x, drop.y - 7);
  ctx.lineTo(drop.x + 6, drop.y);
  ctx.lineTo(drop.x, drop.y + 7);
  ctx.lineTo(drop.x - 6, drop.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  text(ctx, drop.n, drop.x + 10, drop.y + 4, 10);
}

function drawCreature(ctx, world, creature) {
  const scale = creature.type === 'alpha' ? 1.7 : creature.type === 'fox' ? 0.95 : 1.3;
  const hunting = creature.state === 'hunt' || creature.state === 'attack';
  const angle = hunting
    ? Math.atan2(world.player.y - creature.y, world.player.x - creature.x)
    : creature.wanderA || 0;
  const flashing = creature.flashT > 0;
  const color = flashing ? '#ffffff' : CREATURE_TYPES[creature.type]?.color || '#8a8b89';
  ctx.save();
  ctx.translate(creature.x, creature.y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = flashing ? '#ffffff' : color;
  ctx.lineWidth = creature.type === 'fox' ? 7 : 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.quadraticCurveTo(-24, 3, -31, -4);
  ctx.stroke();
  if (creature.type === 'fox') {
    ctx.strokeStyle = '#f2e5cd';
    ctx.beginPath();
    ctx.moveTo(-27, -1);
    ctx.lineTo(-33, -5);
    ctx.stroke();
  }
  // One cohesive silhouette: deep chest, pinched waist, broad haunch — not assembled ellipses.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(19, -3);
  ctx.quadraticCurveTo(16, -12, 8, -11);
  ctx.quadraticCurveTo(0, -8, -6, -9);
  ctx.quadraticCurveTo(-14, -13, -20, -9);
  ctx.quadraticCurveTo(-25, -5, -24, 0);
  ctx.quadraticCurveTo(-25, 5, -20, 9);
  ctx.quadraticCurveTo(-14, 13, -6, 9);
  ctx.quadraticCurveTo(0, 8, 8, 11);
  ctx.quadraticCurveTo(16, 12, 19, 3);
  ctx.closePath();
  ctx.fill();
  // Legs: four short limbs, posed by state — extended when hunting, tucked when stalking.
  const legColor = flashing ? '#ffffff' : creature.type === 'fox' ? '#7a3f1e' : '#3a3d3f';
  ctx.strokeStyle = legColor;
  ctx.lineWidth = 3;
  const legLen = creature.state === 'stalk' ? 6 : 9;
  const spread = hunting ? 5 : 0;
  for (const side of [-1, 1]) {
    for (const lx of [10, -10]) {
      ctx.beginPath();
      ctx.moveTo(lx, side * 8);
      ctx.lineTo(lx + (lx > 0 ? spread : -spread), side * (8 + legLen));
      ctx.stroke();
    }
  }
  if (creature.type === 'alpha') {
    ctx.fillStyle = flashing ? '#ffffff' : '#35383b';
    ctx.beginPath();
    ctx.ellipse(9, 0, 12, 14, 0, 0, TAU);
    ctx.fill();
    // Dark mane ridge along the spine.
    for (const mx of [-10, -2, 6]) triangle(ctx, mx, -12, 4, 7, flashing ? '#ffffff' : '#242628');
  }
  const head = flashing ? '#ffffff' : creature.type === 'fox' ? '#a84f27' : '#4d5153';
  circle(ctx, 15, 0, 9, head);
  triangle(ctx, 12, -4, 4, 10, head);
  ctx.save();
  ctx.scale(1, -1);
  triangle(ctx, 12, -4, 4, 10, head);
  ctx.restore();
  // Muzzle + nose, so the head has a front.
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.ellipse(22, 0, 5, 3.5, 0, 0, TAU);
  ctx.fill();
  circle(ctx, 26, 0, 2, '#242427');
  circle(ctx, 19, -4, 1.7, hunting ? '#ff5b52' : '#d3c499');
  circle(ctx, 19, 4, 1.7, hunting ? '#ff5b52' : '#d3c499');
  // Wound: a hit wolf shows it — a red slash across the flank.
  if (creature.hp / creature.maxHp < 0.6) {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(-2, -4);
    ctx.moveTo(-6, -3);
    ctx.lineTo(0, -6);
    ctx.stroke();
  }
  ctx.restore();
  const labelY = creature.y - 25 * scale;
  text(ctx, STATES[creature.state] || 'PROWLING', creature.x, labelY, 11, hunting ? '#ffb2a4' : '#e2d8c2', 'center');
  ctx.fillStyle = '#30252a';
  ctx.fillRect(creature.x - 18, labelY + 5, 36, 4);
  ctx.fillStyle = hunting ? '#dc6254' : '#b59866';
  ctx.fillRect(creature.x - 18, labelY + 5, 36 * clamp(creature.hp / creature.maxHp, 0, 1), 4);
}

function facing(player) {
  const x = player.facing?.x ?? Math.cos(player.dir || 0);
  const y = player.facing?.y ?? Math.sin(player.dir || 0);
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

function torchPosition(player) {
  const direction = facing(player);
  return {
    x: player.x + direction.y * 19 + direction.x * 5,
    y: player.y - direction.x * 19 + direction.y * 5,
  };
}

function drawPlayer(ctx, player, time) {
  const direction = facing(player);
  const angle = Math.atan2(direction.y, direction.x);
  const radius = player.r || 14;
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 11, 18, 8, 0, 0, TAU);
  ctx.fill();
  circle(ctx, player.x, player.y, radius, '#3f6b4f');
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#294534';
  ctx.beginPath();
  ctx.arc(0, 0, 12, Math.PI * 0.35, Math.PI * 1.65);
  ctx.lineTo(5, 0);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 4, 0, 7.5, '#182c27');
  ctx.strokeStyle = '#71916b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1, 0, 10, Math.PI * 0.45, Math.PI * 1.55);
  ctx.stroke();
  ctx.strokeStyle = '#c4ae84';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(16, 0);
  ctx.stroke();
  if (player.tools.axe) {
    ctx.strokeStyle = '#ad8453';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, 10);
    ctx.lineTo(23, 14);
    ctx.stroke();
    ctx.fillStyle = '#b5bbc0';
    ctx.beginPath();
    ctx.moveTo(17, 9);
    ctx.lineTo(25, 7);
    ctx.lineTo(28, 17);
    ctx.lineTo(20, 18);
    ctx.closePath();
    ctx.fill();
  }
  if (player.tools.spear) {
    ctx.strokeStyle = '#b79762';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -12);
    ctx.lineTo(34, -12);
    ctx.stroke();
    ctx.fillStyle = '#c5c8c6';
    ctx.beginPath();
    ctx.moveTo(43, -12);
    ctx.lineTo(32, -17);
    ctx.lineTo(32, -7);
    ctx.closePath();
    ctx.fill();
  }
  if (player.attackT > 0.25) {
    ctx.strokeStyle = 'rgba(250,228,165,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 39, -1.05, 1.05);
    ctx.stroke();
  }
  ctx.restore();
  if (player.tools.torch) {
    const position = torchPosition(player);
    glow(ctx, position.x, position.y, 38, 'rgba(255,173,69,0.25)');
    ctx.strokeStyle = '#9b713f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(position.x, position.y + 8);
    ctx.lineTo(position.x, position.y - 3);
    ctx.stroke();
    flame(ctx, position.x, position.y - 5, 0.55, time);
  }
  if (player.gatherT > 0) {
    const duration = player.tools.axe ? 1 / 1.6 : 1;
    ring(ctx, player.x, player.y, 25, player.gatherT / duration, '#e9d793');
  }
  if (player.hurtT > 0) {
    ctx.strokeStyle = 'rgba(255,80,70,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 20, 0, TAU);
    ctx.stroke();
  }
  text(ctx, PLAYER_NAME.toUpperCase(), player.x, player.y - 32, 10, '#f4e8c9', 'center');
}

function drawLighting(ctx, world, camera, light) {
  if (light >= 0.95) return;
  ctx.fillStyle = `rgba(6,8,28,${clamp((0.95 - light) * 0.75, 0, 0.85)})`;
  ctx.fillRect(camera.x, camera.y, GAME_W, VIEW_H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, world.player.x, world.player.y, 220, 'rgba(255,180,80,0.20)');
  for (const structure of world.structures) {
    if (fireLit(structure) && visible(structure, camera, 260)) {
      glow(ctx, structure.x, structure.y, 260, 'rgba(255,180,80,0.20)');
    }
  }
  if (world.player.tools.torch) {
    const position = torchPosition(world.player);
    glow(ctx, position.x, position.y, 160, 'rgba(255,180,80,0.20)');
  }
  ctx.restore();
}

function drawWeather(ctx, world, camera, time) {
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(185,211,228,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 60; i += 1) {
      const hash = hashSeed(String(i)) >>> 0;
      const x = camera.x + ((hash % 1040 + time * 95) % 1040) - 30;
      const y = camera.y + (((hash >>> 10) % 840 + time * 430) % 840) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 17);
    }
    ctx.stroke();
  } else if (world.weather === 'fog') {
    ctx.fillStyle = 'rgba(230,236,226,0.085)';
    for (let i = 0; i < 6; i += 1) {
      const hash = hashSeed(`fog:${i}`) >>> 0;
      const x = camera.x + ((hash % 1450 + time * (9 + i)) % 1450) - 230;
      const y = camera.y + 70 + (hash >>> 12) % 670;
      ctx.beginPath();
      ctx.ellipse(x, y, 220 + i * 12, 65 + i * 5, -0.12, 0, TAU);
      ctx.fill();
    }
  }
}

function drawGhost(ctx, world, view) {
  const ghost = view.placeGhost;
  if (!ghost) return;
  const x = view.mouse?.wx ?? ghost.x ?? world.player.x;
  const y = view.mouse?.wy ?? ghost.y ?? world.player.y;
  const kind = typeof ghost === 'string' ? ghost : ghost.kind || ghost.id || 'campfire';
  const clear = x >= 24 && y >= 24 && x <= WORLD_W - 24 && y <= WORLD_H - 24 &&
    !isBlocked(world, x, y, 24) &&
    !world.structures.some((structure) => Math.hypot(structure.x - x, structure.y - y) < 45);
  const valid = typeof ghost.valid === 'boolean' ? ghost.valid : clear;
  circle(ctx, x, y, 30, valid ? 'rgba(97,205,125,0.25)' : 'rgba(235,83,72,0.25)');
  ctx.strokeStyle = valid ? '#96dd9c' : '#f18d7d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, TAU);
  ctx.stroke();
  const name = String(kind).includes('shelter') ? 'SHELTER' : 'WARDEN FIRE';
  text(ctx, valid ? `${name} · CLICK TO PLACE` : `${name} · BLOCKED`, x, y - 40, 10, valid ? '#b5efb6' : '#ffb5a5', 'center');
}

function drawHover(ctx, world, view) {
  if (!view.hoverNode || view.placeGhost) return;
  const label = `${NODE_NAMES[nodeKind(view.hoverNode)] || 'Resource'} — hold E to gather`;
  ctx.font = 'bold 11px system-ui, sans-serif';
  const width = ctx.measureText(label).width + 20;
  const mx = view.mouse?.wx ?? view.hoverNode.x;
  const my = view.mouse?.wy ?? view.hoverNode.y;
  const x = clamp(mx + 17, view.camera.x + 8, view.camera.x + GAME_W - width - 8);
  const y = clamp(my + 21, view.camera.y + 8, view.camera.y + VIEW_H - 34);
  ctx.fillStyle = 'rgba(23,23,18,0.92)';
  box(ctx, x, y, width, 27, 5);
  ctx.fill();
  text(ctx, label, x + 10, y + 18, 11);
}

function clock(world) {
  const result = clockString(world);
  if (/^\d{1,2}:\d{2}$/.test(String(result))) return result;
  const minutes = Math.floor(clamp(world.timeOfDay, 0, 0.99999) * 1440);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function statBar(ctx, label, value, maximum, y, color) {
  const fraction = clamp(value / maximum, 0, 1);
  text(ctx, label, GAME_W + 14, y + 9, 10, MUTED);
  ctx.fillStyle = '#393026';
  ctx.fillRect(GAME_W + 77, y, 139, 10);
  ctx.fillStyle = fraction < 0.3 ? '#e95850' : color;
  ctx.fillRect(GAME_W + 77, y, 139 * fraction, 10);
  text(ctx, `${Math.round(value)}/${maximum}`, VIEW_W - 14, y + 9, 11, PAPER, 'right');
}

function drawMinimap(ctx, world, camera) {
  const x = GAME_W + 10;
  const y = VIEW_H - 160;
  const width = 280;
  const height = 150;
  const sx = width / WORLD_W;
  const sy = height / WORLD_H;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = '#202b24';
  ctx.fillRect(x, y, width, height);
  for (let row = 0; row < world.rows; row += 1) {
    for (let column = 0; column < world.cols; column += 1) {
      const kind = tileKind(world, column, row);
      ctx.fillStyle = kind === TILE_KINDS.WATER ? '#417b9a'
        : kind === TILE_KINDS.FOREST ? '#345b39'
          : kind === TILE_KINDS.ROCK ? '#85838a' : '#64764b';
      ctx.fillRect(x + column * TILE * sx, y + row * TILE * sy, 2, 2);
    }
  }
  for (const structure of world.structures) {
    ctx.fillStyle = '#efa35a';
    ctx.fillRect(x + structure.x * sx - 2, y + structure.y * sy - 2, 4, 4);
  }
  for (const creature of world.creatures) {
    if (!creature.dead) circle(ctx, x + creature.x * sx, y + creature.y * sy, 2, '#ed6660');
  }
  ctx.strokeStyle = 'rgba(255,245,218,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + camera.x * sx, y + camera.y * sy, GAME_W * sx, VIEW_H * sy);
  circle(ctx, x + world.player.x * sx, y + world.player.y * sy, 3, '#ffffff');
  ctx.fillStyle = 'rgba(20,24,20,0.85)';
  ctx.fillRect(x + 5, y + 5, 75, 16);
  text(ctx, 'VALE MAP', x + 11, y + 16, 9, '#e4d8b8');
  ctx.restore();
  ctx.strokeStyle = '#6b5433';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, height);
}

function drawHUD(ctx, world, view) {
  const player = world.player;
  const x = GAME_W + 14;
  const width = 272;
  ctx.fillStyle = '#1d1712';
  ctx.fillRect(GAME_W, 0, 300, VIEW_H);
  ctx.fillStyle = '#6b5433';
  ctx.fillRect(GAME_W, 0, 3, VIEW_H);
  text(ctx, 'EMBERVALE', x, 28, 25, GOLD);
  text(ctx, WORLD_NAME.toUpperCase(), x + 1, 43, 9, MUTED);
  text(ctx, `DAY ${world.day}`, x, 67, 22);
  text(ctx, clock(world), VIEW_W - 14, 66, 19, GOLD, 'right');
  const phase = world.phase || phaseOf(world.timeOfDay);
  text(ctx, `${String(phase).toUpperCase()} · ${String(world.weather).toUpperCase()}`, x, 80, 10, MUTED);
  statBar(ctx, 'HP', player.hp, player.maxHp, 89, '#d57565');
  statBar(ctx, 'HUNGER', player.hunger, 100, 104, '#c9a24e');
  statBar(ctx, 'WARMTH', player.warmth, 100, 119, '#e58b4c');
  statBar(ctx, 'STAMINA', player.stamina, 100, 134, '#79b693');
  text(ctx, 'THREAT', x, 156, 10, MUTED);
  const active = clamp(Math.floor(view.threat ?? threatLevel(world)), 0, 3);
  const fallbackNames = ['CALM', 'WARY', 'HUNTED', 'BESIEGED'];
  for (let i = 0; i < 4; i += 1) {
    const bx = x + i * 69;
    ctx.fillStyle = i === active ? ['#665832', '#997037', '#b85e36', '#a63e36'][i] : '#31271f';
    box(ctx, bx, 162, 65, 17, 3);
    ctx.fill();
    const name = Array.isArray(THREAT_NAMES) ? THREAT_NAMES[i] : fallbackNames[i];
    text(ctx, String(name || fallbackNames[i]).toUpperCase(), bx + 32.5, 174, 9, i === active ? '#fff0d5' : '#95836b', 'center');
  }
  text(ctx, 'PREDATOR WATCH', x, 192, 10, MUTED);
  const roster = world.creatures.filter((creature) => !creature.dead && creature.hp > 0)
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
    .slice(0, 4);
  if (!roster.length) text(ctx, 'No movement near the camp.', x, 207, 10, '#8c9e7e');
  roster.forEach((creature, index) => {
    const y = 205 + index * 15;
    const name = CREATURE_TYPES[creature.type]?.name || creature.type;
    const d = Math.hypot(creature.x - player.x, creature.y - player.y);
    const band = d < 220 ? 'CLOSING' : d < 420 ? 'NEAR' : 'FAR';
    text(ctx, `${String(name).toUpperCase()} · ${STATES[creature.state] || 'PROWLING'} · ${band}`, x, y, 10, '#dbcbb0', 'left', width);
    ctx.fillStyle = '#3a2a25';
    ctx.fillRect(x, y + 3, width, 2);
    ctx.fillStyle = creature.state === 'hunt' || creature.state === 'attack' ? '#db6b56' : '#a58a60';
    ctx.fillRect(x, y + 3, width * clamp(creature.hp / creature.maxHp, 0, 1), 2);
  });
  text(ctx, 'OBJECTIVES', x, 268, 10, MUTED);
  const shownObjectives = world.objectives.slice(0, 4);
  shownObjectives.forEach((objective, index) => {
    const y = 281 + index * 12;
    const have = objective.have ?? (objective.done ? 1 : 0);
    const need = objective.need ?? 1;
    text(ctx, `${objective.done ? '[x]' : '[ ]'} ${objective.text}`, x, y, 10, objective.done ? '#9dbb83' : '#d5c7af', 'left', 226);
    text(ctx, `${Math.min(have, need)}/${need}`, VIEW_W - 14, y, 10, MUTED, 'right');
  });
  const doneCount = world.objectives.filter((o) => o.done).length;
  text(ctx, `${doneCount}/${world.objectives.length} done — ${world.objectives.length - shownObjectives.length} more in the journal`, x, 329, 9, MUTED);
  text(ctx, 'INVENTORY', x, 355, 10, MUTED);
  SLOTS.forEach((kind, index) => {
    const sx = x + (index % 4) * 70;
    const sy = 361 + Math.floor(index / 4) * 48;
    const item = ITEMS[kind] || { name: 'Bandage', color: '#e1d4b7', icon: 'B' };
    const selected = player.selected === index || player.selected === kind;
    ctx.fillStyle = selected ? '#443522' : '#2c241c';
    box(ctx, sx, sy, 62, 44, 4);
    ctx.fill();
    ctx.strokeStyle = selected ? GOLD : '#59452d';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();
    const icon = /^[a-z]$/i.test(String(item.icon)) ? String(item.icon).toUpperCase() : item.name.charAt(0).toUpperCase();
    text(ctx, icon, sx + 8, sy + 25, 22, item.color || PAPER);
    text(ctx, player.inv[kind] || 0, sx + 54, sy + 25, 15, PAPER, 'right');
    text(ctx, index + 1, sx + 55, sy + 10, 8, MUTED, 'right');
    text(ctx, item.name.toUpperCase(), sx + 6, sy + 38, 7.5, MUTED, 'left', 51);
  });
  if (player.craftOpen) {
    ctx.fillStyle = 'rgba(179,136,67,0.10)';
    box(ctx, x - 5, 459, width + 10, 102, 5);
    ctx.fill();
    ctx.strokeStyle = '#8d713e';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  text(ctx, player.craftOpen ? 'CRAFTING · CHOOSE 1–6' : 'CRAFTING', x, 467, 10, player.craftOpen ? GOLD : MUTED);
  RECIPES.slice(0, 6).forEach((recipe, index) => {
    const cost = Object.entries(recipe.cost || {});
    const ready = cost.every(([kind, amount]) => (player.inv[kind] || 0) >= amount);
    const price = cost.map(([kind, amount]) => `${amount}${kind === 'flint' ? 'Fl' : kind.charAt(0).toUpperCase()}`).join(' ');
    text(ctx, `[${recipe.key}] ${recipe.name} — ${price}`, x, 480 + index * 13, 10.5, ready ? '#a7c789' : '#d58c7f', 'left', width);
  });
  text(ctx, 'C craft · Q eat · B bandage', x, 558, 10, MUTED);
  text(ctx, 'EVENT LOG', x, 572, 10, MUTED);
  world.log.slice(-5).forEach((entry, index) => {
    text(ctx, `D${entry.day} ${entry.clock} ${entry.text}`, x, 584 + index * 11, 9.5, '#bbac93', 'left', width);
  });
  drawMinimap(ctx, world, view.camera);
}

function drawBanners(ctx, world) {
  const banner = world.banners[world.banners.length - 1];
  if (!banner) return;
  const alpha = clamp(banner.t / Math.max(0.01, banner.dur) * 3, 0, 1);
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(25,23,18,0.84)';
  box(ctx, 60, 22, GAME_W - 120, 74, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(222,181,103,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, banner.text, GAME_W / 2, 54, 22, '#f1d797', 'center', GAME_W - 160);
  text(ctx, banner.sub || '', GAME_W / 2, 78, 11, '#d4c8af', 'center', GAME_W - 160);
  ctx.restore();
}

function wrappedText(ctx, value, x, y, maxWidth, lineHeight, color, size = 13) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  const words = String(value).split(/\s+/);
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      text(ctx, line, x, y, size, color, 'center');
      line = word;
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) text(ctx, line, x, y, size, color, 'center');
  return y;
}

function overlayPanel(ctx, x, y, width, height) {
  ctx.fillStyle = 'rgba(5,8,13,0.81)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#211c17';
  box(ctx, x, y, width, height, 12);
  ctx.fill();
  ctx.strokeStyle = '#80633c';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawTitle(ctx, world, view) {
  ctx.save();
  const cx = VIEW_W / 2;
  overlayPanel(ctx, cx - 390, 103, 780, 594);
  text(ctx, 'EMBERVALE', cx, 190, 54, GOLD, 'center');
  text(ctx, `SURVIVE ${WIN_DAYS} NIGHTS IN THE ASHENWOOD VALE`, cx, 227, 16, '#f0e1c0', 'center');
  wrappedText(ctx, 'Rin wakes beneath a cold sky. Gather what the forest gives, build a fire, and hold back the pack.', cx, 269, 650, 21, MUTED, 13);
  text(ctx, `6 recipes · 4 gatherables · 3 predators · ${DAY_LENGTH_S}s days`, cx, 325, 13, '#b9c79b', 'center');
  const controls = [
    ['WASD', 'Move through the vale'],
    ['HOLD E', 'Gather nearby resources'],
    ['CLICK', 'Attack a predator; place a structure'],
    ['C / 1–6', 'Open crafting; choose a recipe'],
    ['Q / B', 'Eat food; use a bandage'],
    ['SHIFT / P / M', 'Sprint; pause; mute'],
  ];
  controls.forEach(([key, description], index) => {
    const y = 371 + index * 27;
    text(ctx, key, cx - 175, y, 12, GOLD, 'right');
    text(ctx, description, cx - 151, y, 12, PAPER);
  });
  ctx.globalAlpha = 0.65 + Math.sin(view.time * 3.5) * 0.25;
  text(ctx, 'CLICK TO BEGIN', cx, 590, 24, '#f5d891', 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'Enter also begins · Esc cancels placement or closes crafting', cx, 619, 10, MUTED, 'center');
  text(ctx, 'WASD move · E gather · Click attack · C craft · Q eat · Shift sprint', cx, 661, 10, '#aa9a7e', 'center');
  ctx.restore();
}

function drawLedger(ctx, world, startY) {
  const gathered = world.stats.gathered || {};
  const rows = [
    ['Days survived', Math.max(0, world.day - 1)],
    ['Nights survived', world.stats.nightsSurvived || 0],
    ['Wood gathered', gathered.wood || 0],
    ['Stone gathered', gathered.stone || 0],
    ['Berries gathered', gathered.berry || 0],
    ['Fiber gathered', gathered.fiber || 0],
    ['Built', world.stats.built || 0],
    ['Crafted', world.stats.crafted || 0],
    ['Wolves slain', world.stats.kills || 0],
    ['Damage taken', Math.round(world.stats.damageTaken || 0)],
  ];
  rows.forEach(([label, value], index) => {
    const y = startY + index * 27;
    if (index % 2 === 0) {
      ctx.fillStyle = '#2b241c';
      ctx.fillRect(VIEW_W / 2 - 239, y - 18, 478, 25);
    }
    text(ctx, label, VIEW_W / 2 - 220, y, 13, '#cbbb9f');
    text(ctx, value, VIEW_W / 2 + 220, y, 15, PAPER, 'right');
  });
}

export function drawDead(ctx, world) {
  ctx.save();
  const cx = VIEW_W / 2;
  overlayPanel(ctx, cx - 300, 79, 600, 642);
  text(ctx, `${PLAYER_NAME.toUpperCase()} HAS FALLEN`, cx, 143, 35, '#e39782', 'center');
  wrappedText(ctx, world.deathCause || 'The cold and the wilderness claimed another wanderer.', cx, 182, 500, 20, MUTED, 13);
  drawLedger(ctx, world, 245);
  text(ctx, 'THE EMBERS CAN BE LIT AGAIN', cx, 574, 13, '#a99574', 'center');
  text(ctx, 'R — try again', cx, 659, 22, GOLD, 'center');
  ctx.restore();
}

export function drawWin(ctx, world) {
  ctx.save();
  const cx = VIEW_W / 2;
  // Compact banner: a light veil only, so the surviving camp and dawn world stay visible.
  ctx.fillStyle = 'rgba(5,8,13,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#211c17';
  box(ctx, cx - 325, 52, 650, 330, 12);
  ctx.fill();
  ctx.strokeStyle = '#80633c';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'SEVEN NIGHTS SURVIVED', cx, 112, 33, '#f1d58b', 'center');
  text(ctx, 'The vale lets Rin go. The fire will remember.', cx, 148, 13, MUTED, 'center');
  const g = world.stats.gathered || {};
  const stats = [
    ['Nights survived', world.stats.nightsSurvived || 7],
    ['Wolves slain', world.stats.kills || 0],
    ['Built / crafted', `${world.stats.built || 0} / ${world.stats.crafted || 0}`],
    ['Wood gathered', g.wood || 0],
    ['Berries eaten', world.stats.eaten || 0],
    ['Damage taken', Math.round(world.stats.damageTaken || 0)],
  ];
  stats.forEach(([label, value], index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const sx = cx - 280 + col * 330;
    const sy = 196 + row * 34;
    text(ctx, label, sx, sy, 12, '#cbbb9f');
    text(ctx, String(value), sx + 280, sy, 14, PAPER, 'right');
  });
  ctx.save();
  ctx.translate(cx, 316);
  ctx.rotate(-0.035);
  ctx.strokeStyle = '#b59454';
  ctx.lineWidth = 2;
  box(ctx, -246, -27, 492, 54, 3);
  ctx.stroke();
  const rank = world.stats.kills >= 5 ? 'WARDEN OF THE VALE' : 'VALE SURVIVOR';
  text(ctx, rank, 0, 8, 23, GOLD, 'center');
  ctx.restore();
  text(ctx, 'R — play again', cx, 372, 18, GOLD, 'center');
  ctx.restore();
}

export function render(ctx, world, view) {
  const camera = view.camera;
  const time = view.time || 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#18241c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, GAME_W, VIEW_H);
  ctx.clip();
  ctx.translate(-camera.x, -camera.y);
  drawTerrain(ctx, world, camera, time);
  for (const node of world.nodes) {
    if (node.alive && visible(node, camera)) drawNode(ctx, node);
  }
  for (const structure of world.structures) {
    if (visible(structure, camera)) drawStructure(ctx, structure, time);
  }
  for (const drop of world.drops) {
    if (visible(drop, camera)) drawDrop(ctx, drop);
  }
  const actors = world.creatures.filter((creature) => !creature.dead && visible(creature, camera));
  actors.push(world.player);
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) {
    if (actor === world.player) drawPlayer(ctx, actor, time);
    else drawCreature(ctx, world, actor);
  }
  for (const floater of world.floaters) {
    if (!visible(floater, camera)) continue;
    ctx.save();
    const duration = floater.dur || 1.2;
    ctx.globalAlpha = clamp(floater.t / 0.4, 0, 1);
    const rise = (1 - clamp(floater.t / duration, 0, 1)) * 28;
    text(ctx, floater.text, floater.x, floater.y - 22 - rise, 13, floater.color || PAPER, 'center');
    ctx.restore();
  }
  drawLighting(ctx, world, camera, view.light ?? lightLevel(world));
  drawWeather(ctx, world, camera, time);
  if (view.screen === 'play') {
    drawGhost(ctx, world, view);
    drawHover(ctx, world, view);
  }
  ctx.restore();
  drawHUD(ctx, world, view);
  if (view.screen === 'play') drawBanners(ctx, world);
  if (view.screen === 'play' && view.paused) {
    ctx.fillStyle = 'rgba(7,10,14,0.62)';
    ctx.fillRect(0, 0, GAME_W, VIEW_H);
    text(ctx, 'PAUSED', GAME_W / 2, VIEW_H / 2 - 5, 39, GOLD, 'center');
    text(ctx, 'P — resume · M — mute', GAME_W / 2, VIEW_H / 2 + 29, 13, PAPER, 'center');
  }
  if (view.screen === 'title') drawTitle(ctx, world, view);
  if (view.screen === 'dead') drawDead(ctx, world);
  if (view.screen === 'win') drawWin(ctx, world);
  ctx.restore();
}
