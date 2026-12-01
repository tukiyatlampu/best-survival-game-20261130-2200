// EMBERVALE — canvas rendering: world, creatures, HUD, banners, screens.
// Fresh rewrite from the design spec and the staged screenshot targets.

import { RECIPES, costText, THREAT_NAMES, INVENTORY_SLOTS, FIRE_LIGHT_RADIUS } from './config.js';
import { phaseOf, clockString, threatLevel, objectives } from './world.js';
import { hash2 } from './random.js';

const TILE_COLORS = ['#64894d', '#6d9455', '#4e6e3c', '#74975a'];
const STATE_LABELS = { hunt: 'HUNTING', stalk: 'STALKING', prowl: 'PROWLING', flee: 'FLEEING', steal: 'STEALING' };
const CAMP_COLOR = '#b59d6d';
const GOLD = '#e8b64c';
const INK = '#f0e6cc';
const MUTED = '#a89a7c';
const FAINT = '#8a7f6a';

function T(ctx, s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// ---------------------------------------------------------------- tiles ---

function drawTiles(ctx, world, cam, viewW, viewH) {
  const t0x = Math.max(0, Math.floor(cam.x / world.tile));
  const t0y = Math.max(0, Math.floor(cam.y / world.tile));
  const t1x = Math.min(world.cols - 1, Math.ceil((cam.x + viewW) / world.tile));
  const t1y = Math.min(world.rows - 1, Math.ceil((cam.y + viewH) / world.tile));
  for (let ty = t0y; ty <= t1y; ty++) {
    for (let tx = t0x; tx <= t1x; tx++) {
      const tile = world.tiles[ty * world.cols + tx];
      const sx = tx * world.tile - cam.x;
      const sy = ty * world.tile - cam.y;
      ctx.fillStyle = tile === 4 ? CAMP_COLOR : TILE_COLORS[tile];
      ctx.fillRect(sx, sy, world.tile, world.tile);
      const j = hash2(tx, ty, 7);
      ctx.fillStyle = j < 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(sx, sy, world.tile, world.tile);
      if (tile === 4) continue;
      const d = hash2(tx, ty, 11);
      const cx = sx + 8 + hash2(tx, ty, 13) * 32;
      const cy = sy + 10 + hash2(tx, ty, 17) * 28;
      if (d < 0.1) {
        // Grass tuft.
        ctx.strokeStyle = '#4a6b38';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = -1; k <= 1; k++) {
          ctx.moveTo(cx + k * 4, cy + 6);
          ctx.lineTo(cx + k * 5, cy - 4);
        }
        ctx.stroke();
      } else if (d < 0.16) {
        // Pebble.
        ctx.fillStyle = '#7d8a72';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 6, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d < 0.19) {
        // Tiny yellow flowers.
        ctx.fillStyle = '#d8c95a';
        ctx.beginPath();
        ctx.arc(cx, cy, 2, 0, Math.PI * 2);
        ctx.arc(cx + 7, cy + 4, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (d < 0.215) {
        // Charred trunk with ash drift.
        ctx.fillStyle = 'rgba(138,138,128,0.5)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 8, 10, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2118';
        ctx.fillRect(cx - 2, cy - 8, 5, 16);
      }
    }
  }
}

// ---------------------------------------------------------------- nodes ---

function drawNode(ctx, node, sx, sy) {
  if (node.kind === 'pine') {
    if (!node.alive) {
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(sx - 4, sy - 2, 8, 16);
      ctx.fillStyle = '#7a5a38';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 2, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(sx - 3, sy + 2, 6, 14);
    ctx.fillStyle = '#2f5d33';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 36);
    ctx.lineTo(sx - 14, sy - 8);
    ctx.lineTo(sx + 14, sy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a6b3a';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 20);
    ctx.lineTo(sx - 18, sy + 8);
    ctx.lineTo(sx + 18, sy + 8);
    ctx.closePath();
    ctx.fill();
  } else if (node.kind === 'boulder') {
    ctx.fillStyle = node.alive ? '#8a8f96' : '#6e7278';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5, 18, 7, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,240,235,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - 2);
    ctx.lineTo(sx + 6, sy - 2);
    ctx.moveTo(sx, sy - 8);
    ctx.lineTo(sx, sy + 4);
    ctx.stroke();
    if (!node.alive) {
      ctx.strokeStyle = '#4a4d52';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy - 8);
      ctx.lineTo(sx - 2, sy + 2);
      ctx.lineTo(sx + 8, sy - 6);
      ctx.stroke();
    }
  } else if (node.kind === 'berry') {
    if (!node.alive) {
      ctx.strokeStyle = '#5d4a2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy + 8);
      ctx.lineTo(sx - 4, sy - 8);
      ctx.moveTo(sx + 10, sy + 8);
      ctx.lineTo(sx + 3, sy - 9);
      ctx.moveTo(sx, sy + 8);
      ctx.lineTo(sx, sy - 10);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = '#2c4a2a';
    for (const [ox, oy, r] of [[-8, 2, 10], [8, 2, 10], [0, -6, 11]]) {
      ctx.beginPath();
      ctx.arc(sx + ox, sy + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c0392b';
    for (const [ox, oy] of [[-10, -2], [-2, -10], [6, -4], [10, 4], [-4, 6]]) {
      ctx.beginPath();
      ctx.arc(sx + ox, sy + oy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'flax') {
    ctx.strokeStyle = node.alive ? '#b8c95a' : '#7a7a4a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = -2; k <= 2; k++) {
      ctx.moveTo(sx, sy + 8);
      ctx.lineTo(sx + k * 5, sy - (node.alive ? 12 : 4));
    }
    ctx.stroke();
    if (node.alive) {
      ctx.fillStyle = '#e8d44a';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.arc(sx + k * 5, sy - 12, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// ------------------------------------------------------------ structures ---

function drawStructure(ctx, s, sx, sy, time, ghost = false) {
  if (ghost) ctx.globalAlpha = 0.55;
  if (s.kind === 'shelter') {
    ctx.fillStyle = '#8a5f36';
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy + 20);
    ctx.lineTo(sx, sy - 34);
    ctx.lineTo(sx + 34, sy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d3a1e';
    ctx.beginPath();
    ctx.moveTo(sx - 24, sy + 20);
    ctx.lineTo(sx, sy - 22);
    ctx.lineTo(sx + 24, sy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a1a0c';
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy + 20);
    ctx.lineTo(sx, sy - 2);
    ctx.lineTo(sx + 9, sy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - 28, sy + 6);
    ctx.lineTo(sx + 28, sy + 6);
    ctx.moveTo(sx - 20, sy - 8);
    ctx.lineTo(sx + 20, sy - 8);
    ctx.stroke();
  } else if (s.kind === 'campfire') {
    ctx.fillStyle = '#7d8288';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 16, sy + Math.sin(a) * 10, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy + 4);
    ctx.lineTo(sx + 10, sy - 4);
    ctx.moveTo(sx - 10, sy - 4);
    ctx.lineTo(sx + 10, sy + 4);
    ctx.stroke();
    if (s.lit) {
      const flick = 1 + 0.15 * Math.sin(time * 9 + sx * 0.7);
      const fh = 30 * flick * (0.6 + 0.4 * (s.fuel / 100));
      ctx.fillStyle = '#f08a1d';
      ctx.beginPath();
      ctx.moveTo(sx, sy - fh);
      ctx.bezierCurveTo(sx + 10, sy - fh * 0.55, sx + 9, sy + 2, sx, sy + 4);
      ctx.bezierCurveTo(sx - 9, sy + 2, sx - 10, sy - fh * 0.55, sx, sy - fh);
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(sx, sy - fh * 0.6);
      ctx.bezierCurveTo(sx + 5, sy - fh * 0.3, sx + 4, sy + 2, sx, sy + 3);
      ctx.bezierCurveTo(sx - 4, sy + 2, sx - 5, sy - fh * 0.3, sx, sy - fh * 0.6);
      ctx.fill();
    }
  }
  if (ghost) ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ creatures ---

function drawWolf(ctx, c, sx, sy, time) {
  const s = c.alpha ? 1.7 : 1.3;
  const wounded = c.hp < c.maxHp * 0.6;
  const run = c.state === 'hunt' || c.state === 'flee';
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(c.dir * s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#686c71';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.quadraticCurveTo(-34, -12, -37, -18 + Math.sin(time * 3 + c.legPhase) * 3);
  ctx.stroke();
  // Far legs (darker).
  ctx.strokeStyle = '#60646a';
  ctx.lineWidth = 4;
  const swing = run ? Math.sin(c.legPhase) * 7 : 0;
  const swing2 = run ? Math.sin(c.legPhase + Math.PI) * 7 : 0;
  ctx.beginPath();
  ctx.moveTo(-16, 2);
  ctx.lineTo(-16 + swing2, 13);
  ctx.moveTo(10, 2);
  ctx.lineTo(10 + swing, 13);
  ctx.stroke();
  // Body: one bezier silhouette, chest–waist taper.
  ctx.fillStyle = '#7a7e83';
  ctx.beginPath();
  ctx.moveTo(-24, -6);
  ctx.bezierCurveTo(-28, -16, -12, -18, 2, -14);
  ctx.bezierCurveTo(14, -12, 22, -10, 24, -6);
  ctx.bezierCurveTo(26, 0, 20, 6, 8, 7);
  ctx.bezierCurveTo(-6, 9, -18, 8, -24, 2);
  ctx.closePath();
  ctx.fill();
  // Haunch.
  ctx.fillStyle = '#6c7075';
  ctx.beginPath();
  ctx.ellipse(-16, -3, 9, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Alpha mane ridge.
  if (c.alpha) {
    ctx.fillStyle = '#565a5e';
    for (const [mx, my] of [[-14, -17], [-6, -18], [2, -17]]) {
      ctx.beginPath();
      ctx.moveTo(mx - 4, my + 4);
      ctx.lineTo(mx, my - 5);
      ctx.lineTo(mx + 4, my + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Head: muzzle, nose, ear.
  ctx.fillStyle = '#7a7e83';
  ctx.beginPath();
  ctx.arc(23, -10, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7d8186';
  ctx.beginPath();
  ctx.ellipse(30, -7, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22242a';
  ctx.beginPath();
  ctx.arc(35, -8, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#64686d';
  ctx.beginPath();
  ctx.moveTo(17, -16);
  ctx.lineTo(21, -26);
  ctx.lineTo(25, -16);
  ctx.closePath();
  ctx.fill();
  // Near legs.
  ctx.strokeStyle = '#7a7e83';
  ctx.beginPath();
  ctx.moveTo(-20, 2);
  ctx.lineTo(-20 + swing, 13);
  ctx.moveTo(6, 2);
  ctx.lineTo(6 + swing2, 13);
  ctx.stroke();
  // Red wound slash below 60% HP.
  if (wounded) {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(4, 4);
    ctx.moveTo(-1, -9);
    ctx.lineTo(9, 3);
    ctx.stroke();
  }
  ctx.restore();
  // State label + HP bar.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 3;
  T(ctx, STATE_LABELS[c.state] ?? c.state.toUpperCase(), sx, sy - 34 * s, '700 11px system-ui, "Segoe UI", Arial, sans-serif', '#f5e6c8', 'center');
  ctx.restore();
  if (c.hp < c.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(sx - 13, sy - 30 * s - 8, 26, 3);
    ctx.fillStyle = '#d05545';
    ctx.fillRect(sx - 13, sy - 30 * s - 8, 26 * (c.hp / c.maxHp), 3);
  }
}

function drawFox(ctx, c, sx, sy, time) {
  const s = 0.95;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(c.dir * s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 18, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Bushy tail with white tip.
  ctx.strokeStyle = '#c96a2e';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.quadraticCurveTo(-28, -6, -32, -14 + Math.sin(time * 3 + c.legPhase) * 2);
  ctx.stroke();
  ctx.fillStyle = '#f0e6cc';
  ctx.beginPath();
  ctx.arc(-32, -14 + Math.sin(time * 3 + c.legPhase) * 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Body + head.
  ctx.fillStyle = '#c96a2e';
  ctx.beginPath();
  ctx.ellipse(0, -2, 17, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(15, -8, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a4a1e';
  for (const ex of [11, 18]) {
    ctx.beginPath();
    ctx.moveTo(ex - 3, -13);
    ctx.lineTo(ex, -21);
    ctx.lineTo(ex + 3, -13);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#22242a';
  ctx.beginPath();
  ctx.arc(21, -9, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a85422';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-10, 10);
  ctx.moveTo(8, 4);
  ctx.lineTo(8, 10);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 3;
  T(ctx, STATE_LABELS[c.state] ?? c.state.toUpperCase(), sx, sy - 30, '700 11px system-ui, "Segoe UI", Arial, sans-serif', '#f5e6c8', 'center');
  ctx.restore();
}

// --------------------------------------------------------------- player ---

function drawPlayer(ctx, player, sx, sy) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 10, 13, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (player.hurtT > 0) {
    ctx.strokeStyle = 'rgba(208,85,69,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 17, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#2e6b4f';
  ctx.beginPath();
  ctx.arc(sx, sy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d4a35';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 13, 0, Math.PI * 2);
  ctx.stroke();
  // Facing wedge.
  const fx = player.facing.x;
  const fy = player.facing.y;
  ctx.fillStyle = '#7fc79a';
  ctx.beginPath();
  ctx.moveTo(sx + fx * 13, sy + fy * 13);
  ctx.lineTo(sx + fx * 6 - fy * 5, sy + fy * 6 + fx * 5);
  ctx.lineTo(sx + fx * 6 + fy * 5, sy + fy * 6 - fx * 5);
  ctx.closePath();
  ctx.fill();
  // Axe in hand.
  if (player.tools.axe) {
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx + fx * 8, sy + fy * 8);
    ctx.lineTo(sx + fx * 20, sy + fy * 20);
    ctx.stroke();
    ctx.fillStyle = '#b9bec6';
    ctx.beginPath();
    ctx.arc(sx + fx * 21, sy + fy * 21, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 3;
  T(ctx, 'RIN', sx, sy - 20, '700 11px system-ui, "Segoe UI", Arial, sans-serif', '#f5e6c8', 'center');
  ctx.restore();
}

// ------------------------------------------------------------------ HUD ---

function bandOf(d) {
  return d < 220 ? 'CLOSING' : d < 450 ? 'NEAR' : 'FAR';
}

function drawHud(ctx, world, player, ui) {
  const w = ui.w;
  const h = ui.h;
  const HX = w - 330;
  const PX = HX + 16;
  const PW = 298;
  ctx.fillStyle = '#191309';
  ctx.fillRect(HX, 0, 330, h);
  ctx.fillStyle = '#3a2f1e';
  ctx.fillRect(HX, 0, 1, h);

  let y = 36;
  T(ctx, 'EMBERVALE', PX, y, '700 24px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  T(ctx, 'ASHENWOOD VALE', PX, y + 16, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);

  y = 76;
  T(ctx, `DAY ${world.day}`, PX, y, '700 22px system-ui, "Segoe UI", Arial, sans-serif', INK);
  T(ctx, clockString(world), PX + PW, y, '700 19px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'right');
  T(ctx, `${phaseOf(world) === 'dawn' ? 'DAY' : phaseOf(world).toUpperCase()} · ${world.weather.toUpperCase()}`, PX, y + 16, '600 11px system-ui, "Segoe UI", Arial, sans-serif', MUTED);

  // Vitals.
  const vitals = [
    { label: 'HP', v: Math.round(player.hp), color: '#cf4f3f' },
    { label: 'HUNGER', v: Math.round(player.hunger), color: '#e09a35' },
    { label: 'WARMTH', v: Math.round(player.warmth), color: '#e08a5a' },
    { label: 'STAMINA', v: Math.round(player.stamina), color: '#5da87a' },
  ];
  y = 106;
  for (const vt of vitals) {
    T(ctx, vt.label, PX, y + 4, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);
    ctx.fillStyle = '#3a2f22';
    ctx.fillRect(PX + 62, y - 4, 176, 9);
    ctx.fillStyle = vt.color;
    ctx.fillRect(PX + 62, y - 4, 176 * clamp(vt.v / 100, 0, 1), 9);
    T(ctx, `${vt.v}/100`, PX + PW, y + 4, '600 11px system-ui, "Segoe UI", Arial, sans-serif', INK, 'right');
    y += 17;
  }

  // Threat ladder.
  y = 178;
  T(ctx, 'THREAT', PX, y, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);
  const level = threatLevel(world);
  const pillW = 71;
  const pillColors = ['#5a6b4a', '#8a6d2f', '#b05a28', '#a83226'];
  for (let i = 0; i < 4; i++) {
    const px = PX + i * (pillW + 4);
    const active = i === level;
    ctx.fillStyle = active ? pillColors[i] : '#2a2118';
    rr(ctx, px, y + 6, pillW, 18, 3);
    ctx.fill();
    T(ctx, THREAT_NAMES[i], px + pillW / 2, y + 19, '700 9px system-ui, "Segoe UI", Arial, sans-serif', active ? '#f0e6cc' : FAINT, 'center');
  }

  // Predator watch.
  y = 222;
  T(ctx, 'PREDATOR WATCH', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  const sorted = [...world.creatures].sort(
    (a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y),
  );
  if (sorted.length === 0) {
    T(ctx, 'No movement near the camp.', PX, y + 16, 'italic 11px system-ui, "Segoe UI", Arial, sans-serif', MUTED);
  } else {
    let ry = y + 16;
    for (const c of sorted.slice(0, 3)) {
      const d = Math.hypot(c.x - player.x, c.y - player.y);
      const name = c.kind === 'wolf' ? 'GREY WOLF' : 'EMBER FOX';
      T(ctx, `${name} · ${STATE_LABELS[c.state] ?? c.state.toUpperCase()} · ${bandOf(d)}`, PX, ry, '600 11px system-ui, "Segoe UI", Arial, sans-serif', INK);
      ctx.fillStyle = 'rgba(240,230,200,0.14)';
      ctx.fillRect(PX, ry + 3, PW, 1);
      ry += 15;
    }
  }

  // Objectives.
  const objs = objectives(world);
  const doneCount = objs.filter((o) => o.done).length;
  y = 284;
  T(ctx, 'OBJECTIVES', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  let oy = y + 16;
  for (const o of objs.filter((o) => !o.journal)) {
    T(ctx, `[${o.done ? 'x' : ' '}] ${o.text}`, PX, oy, '600 11px system-ui, "Segoe UI", Arial, sans-serif', o.done ? INK : MUTED);
    T(ctx, `${o.progress}/${o.target}`, PX + PW, oy, '600 11px system-ui, "Segoe UI", Arial, sans-serif', o.done ? INK : MUTED, 'right');
    oy += 14;
  }
  T(ctx, `${doneCount}/6 done — 2 more in the journal`, PX, oy + 2, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);

  // Inventory.
  y = 378;
  T(ctx, 'INVENTORY', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  const slotW = 71;
  const slotH = 42;
  INVENTORY_SLOTS.forEach((slot, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const sx = PX + col * (slotW + 4);
    const sy = y + 8 + row * (slotH + 4);
    ctx.fillStyle = '#241c12';
    ctx.fillRect(sx, sy, slotW, slotH);
    ctx.strokeStyle = '#3a2f1e';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, slotW - 1, slotH - 1);
    T(ctx, String(i + 1), sx + slotW - 5, sy + 10, '600 9px system-ui, "Segoe UI", Arial, sans-serif', FAINT, 'right');
    T(ctx, slot.letter, sx + 7, sy + 22, '700 20px system-ui, "Segoe UI", Arial, sans-serif', slot.color);
    T(ctx, String(player.inv[slot.key] ?? 0), sx + slotW - 6, sy + 22, '700 15px system-ui, "Segoe UI", Arial, sans-serif', INK, 'right');
    T(ctx, slot.label, sx + 6, sy + 37, '600 8px system-ui, "Segoe UI", Arial, sans-serif', FAINT);
  });

  // Crafting.
  y = 496;
  T(ctx, player.craftOpen ? 'CRAFTING · CHOOSE 1-6' : 'CRAFTING', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  let cy = y + 16;
  RECIPES.forEach((r, i) => {
    const owned = r.kind === 'tool' && player.tools[r.key];
    const afford = canAffordLocal(player, r.cost);
    const color = owned || afford ? INK : '#c05a48';
    T(ctx, `[${i + 1}] ${r.name} — ${costText(r.cost)}`, PX, cy, '600 11px system-ui, "Segoe UI", Arial, sans-serif', color);
    cy += 13;
  });
  T(ctx, 'C craft · Q eat · B bandage', PX, cy + 4, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);

  // Event log.
  y = 616;
  T(ctx, 'EVENT LOG', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  let ly = y + 16;
  ctx.font = '600 10px system-ui, "Segoe UI", Arial, sans-serif';
  for (const entry of world.log.slice(-3)) {
    let line = `D${entry.day} ${entry.clock} ${entry.text}`;
    while (line.length > 4 && ctx.measureText(line).width > PW) {
      line = `${line.slice(0, -2)}…`;
    }
    T(ctx, line, PX, ly, '600 10px system-ui, "Segoe UI", Arial, sans-serif', MUTED);
    ly += 13;
  }

  // Vale map.
  y = 678;
  T(ctx, 'VALE MAP', PX, y, '700 10px system-ui, "Segoe UI", Arial, sans-serif', GOLD);
  const mapY = y + 8;
  const mapH = ui.h - mapY - 12;
  const mapW = PW;
  ctx.fillStyle = '#0e150e';
  ctx.fillRect(PX, mapY, mapW, mapH);
  ctx.strokeStyle = '#3a2f1e';
  ctx.strokeRect(PX + 0.5, mapY + 0.5, mapW - 1, mapH - 1);
  const mx = (x) => PX + (x / world.width) * mapW;
  const my = (yy) => mapY + (yy / world.height) * mapH;
  ctx.fillStyle = '#b59d6d';
  ctx.fillRect(mx(world.camp.x) - 2, my(world.camp.y) - 2, 5, 5);
  for (const n of world.nodes) {
    if (!n.alive) continue;
    ctx.fillStyle = n.kind === 'pine' ? '#7fae62' : n.kind === 'boulder' ? '#9aa0a8' : n.kind === 'berry' ? '#c0392b' : '#c9d65a';
    ctx.fillRect(mx(n.x) - 1, my(n.y) - 1, 2, 2);
  }
  for (const s of world.structures) {
    ctx.fillStyle = '#f08a1d';
    ctx.fillRect(mx(s.x) - 2, my(s.y) - 2, 4, 4);
  }
  for (const c of world.creatures) {
    ctx.fillStyle = '#d05545';
    ctx.fillRect(mx(c.x) - 1, my(c.y) - 1, 3, 3);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx(player.x) - 2, my(player.y) - 2, 4, 4);
  // Viewport rectangle.
  const viewW = ui.w - 330;
  ctx.strokeStyle = 'rgba(240,230,200,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    mx(ui.cam.x) + 0.5, my(ui.cam.y) + 0.5,
    (viewW / world.width) * mapW - 1, (ui.h / world.height) * mapH - 1,
  );
}

function canAffordLocal(player, cost) {
  for (const k of Object.keys(cost)) {
    if ((player.inv[k] ?? 0) < cost[k]) return false;
  }
  return true;
}

// --------------------------------------------------------------- banner ---

function drawBanner(ctx, world, ui) {
  if (world.screen !== 'play' || world.banners.length === 0) return;
  const b = world.banners[0];
  const HX = ui.w - 330;
  const bx = 40;
  const bw = HX - 80;
  ctx.fillStyle = 'rgba(14,11,6,0.85)';
  rr(ctx, bx, 16, bw, 72, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  T(ctx, b.title, bx + bw / 2, 50, '700 22px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  T(ctx, b.sub, bx + bw / 2, 72, '600 12px system-ui, "Segoe UI", Arial, sans-serif', '#d8c9a8', 'center');
}

// -------------------------------------------------------------- screens ---

function drawTitle(ctx, ui) {
  const w = ui.w;
  const h = ui.h;
  ctx.fillStyle = 'rgba(8,6,4,0.82)';
  ctx.fillRect(0, 0, w, h);
  T(ctx, 'EMBERVALE', w / 2, 220, '700 56px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  T(ctx, 'SURVIVE 7 NIGHTS IN THE ASHENWOOD VALE', w / 2, 256, '600 16px system-ui, "Segoe UI", Arial, sans-serif', INK, 'center');
  const lines = [
    'WASD / arrows — move · Shift — sprint · E — gather',
    'Click — attack / place · C — craft · 1–6 — choose recipe',
    'Q — eat · B — bandage · P — pause · M — mute · R — restart',
  ];
  let ly = 330;
  for (const line of lines) {
    T(ctx, line, w / 2, ly, '600 13px system-ui, "Segoe UI", Arial, sans-serif', MUTED, 'center');
    ly += 22;
  }
  const blink = 0.6 + 0.4 * Math.sin(ui.time * 3);
  ctx.globalAlpha = blink;
  T(ctx, 'Click or press Enter to begin', w / 2, 480, '700 16px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  ctx.globalAlpha = 1;
}

function drawEndPanel(ctx, world, player, ui, won) {
  const pw = 600;
  const ph = 350;
  const px = (ui.w - pw) / 2;
  const py = 48;
  ctx.fillStyle = '#1d150c';
  rr(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  const title = won ? 'SEVEN NIGHTS SURVIVED' : 'THE VALE CLAIMS ANOTHER';
  T(ctx, title, px + pw / 2, py + 62, '700 30px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  const sub = won
    ? 'The vale lets Rin go. The fire will remember.'
    : `Rin lasted ${world.day} day${world.day === 1 ? '' : 's'} in the Ashenwood Vale.`;
  T(ctx, sub, px + pw / 2, py + 92, '600 13px system-ui, "Segoe UI", Arial, sans-serif', '#d8c9a8', 'center');
  const rows = won ? [
    ['Nights survived', String(world.stats.nightsSurvived)],
    ['Wolves slain', String(world.stats.kills)],
    ['Built / crafted', `${world.stats.built} / ${world.stats.crafted}`],
    ['Wood gathered', String(world.stats.gathered.wood)],
    ['Berries eaten', String(world.stats.eaten)],
    ['Damage taken', String(Math.round(world.stats.damageTaken))],
  ] : [
    ['Nights survived', String(world.stats.nightsSurvived)],
    ['Wolves slain', String(world.stats.kills)],
    ['Built / crafted', `${world.stats.built} / ${world.stats.crafted}`],
    ['Wood gathered', String(world.stats.gathered.wood)],
    ['Berries eaten', String(world.stats.eaten)],
    ['Damage taken', String(Math.round(world.stats.damageTaken))],
  ];
  for (let i = 0; i < rows.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const lx = px + 90 + col * 250;
    const ly = py + 132 + row * 30;
    T(ctx, rows[i][0], lx, ly, '600 13px system-ui, "Segoe UI", Arial, sans-serif', MUTED);
    T(ctx, rows[i][1], lx + 160, ly, '700 15px system-ui, "Segoe UI", Arial, sans-serif', INK, 'right');
  }
  if (won) {
    const stampY = py + 238;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    rr(ctx, px + 110, stampY, pw - 220, 44, 6);
    ctx.stroke();
    T(ctx, 'WARDEN OF THE VALE', px + pw / 2, stampY + 29, '700 20px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  }
  T(ctx, won ? 'R — play again' : 'R — try again', px + pw / 2, py + ph - 22, '700 14px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
}

// ----------------------------------------------------------------- main ---

export function render(ctx, world, player, ui) {
  const w = ui.w;
  const h = ui.h;
  const HX = w - 330;
  const viewW = HX;
  const cam = ui.cam;
  const time = ui.time ?? 0;

  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, w, h);

  drawTiles(ctx, world, cam, viewW, h);

  // Camp ring + label.
  const campSx = world.camp.x - cam.x;
  const campSy = world.camp.y - cam.y;
  ctx.strokeStyle = 'rgba(240,220,170,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(campSx, campSy, 150, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  T(ctx, 'CAMP', campSx, campSy + 172, '700 11px system-ui, "Segoe UI", Arial, sans-serif', '#e8dcc0', 'center');

  // Drops.
  for (const d of world.drops) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -30 || sy < -30 || sx > viewW + 30 || sy > h + 30) continue;
    if (d.kind === 'meat') {
      ctx.fillStyle = '#a8442e';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8b64c';
      ctx.beginPath();
      ctx.arc(sx + 4, sy - 2, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#d8b98a';
      ctx.fillRect(sx - 8, sy - 5, 16, 10);
    }
  }

  // Structures, nodes, creatures, player — painter's order by y.
  const drawables = [];
  for (const s of world.structures) drawables.push({ y: s.y, f: () => drawStructure(ctx, s, s.x - cam.x, s.y - cam.y, time) });
  for (const n of world.nodes) {
    if (n.x - cam.x < -60 || n.x - cam.x > viewW + 60 || n.y - cam.y < -60 || n.y - cam.y > h + 60) continue;
    drawables.push({ y: n.y, f: () => drawNode(ctx, n, n.x - cam.x, n.y - cam.y) });
  }
  for (const c of world.creatures) {
    drawables.push({
      y: c.y,
      f: () => (c.kind === 'wolf' ? drawWolf(ctx, c, c.x - cam.x, c.y - cam.y, time) : drawFox(ctx, c, c.x - cam.x, c.y - cam.y, time)),
    });
  }
  drawables.push({ y: player.y, f: () => drawPlayer(ctx, player, player.x - cam.x, player.y - cam.y) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // Placement ghost.
  if (player.placeGhost) {
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(232,182,76,0.8)';
    ctx.beginPath();
    ctx.arc(player.ghostX - cam.x, player.ghostY - cam.y, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawStructure(ctx, { kind: player.placeGhost, x: player.ghostX, y: player.ghostY, fuel: 100, lit: true }, player.ghostX - cam.x, player.ghostY - cam.y, time, true);
  }

  // Gather progress bar above the node being worked.
  if (player.gatherNode && player.gatherNode.alive) {
    const n = player.gatherNode;
    const interval = player.tools.axe ? 0.32 : 0.5;
    const p = clamp(player.gatherT / interval, 0, 1);
    const bx = n.x - cam.x - 17;
    const by = n.y - cam.y - 44;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx, by, 34, 4);
    ctx.fillStyle = '#e8c86a';
    ctx.fillRect(bx, by, 34 * p, 4);
  }

  // Night darkness, then warm firelight, then weather.
  const phase = phaseOf(world);
  const dark = phase === 'night' ? 0.45 : phase === 'dusk' ? 0.26 : phase === 'dawn' ? 0.1 : 0;
  if (dark > 0) {
    ctx.fillStyle = `rgba(8,12,20,${dark})`;
    ctx.fillRect(0, 0, viewW, h);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    const r = FIRE_LIGHT_RADIUS + 50 + Math.sin(time * 7 + sx) * 8;
    const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, r);
    g.addColorStop(0, 'rgba(255,170,60,0.34)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (player.tools.torch) {
    const sx = player.x - cam.x;
    const sy = player.y - cam.y;
    const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, 140);
    g.addColorStop(0, 'rgba(255,190,90,0.22)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, 140, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(180,200,220,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 80; i++) {
      const rx = ((i * 173 + time * 220) % (viewW + 40)) - 20;
      const ry = ((i * 269 + time * 340) % (h + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 18);
    }
    ctx.stroke();
  } else if (world.weather === 'fog') {
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 260 + time * 12) % (viewW + 300)) - 150;
      const fy = 120 + i * 130;
      const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 180);
      g.addColorStop(0, 'rgba(220,225,220,0.07)');
      g.addColorStop(1, 'rgba(220,225,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, 180, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawHud(ctx, world, player, ui);
  drawBanner(ctx, world, ui);

  if (world.screen === 'title') drawTitle(ctx, ui);
  else if (world.screen === 'win') drawEndPanel(ctx, world, player, ui, true);
  else if (world.screen === 'dead') drawEndPanel(ctx, world, player, ui, false);
  else if (world.paused) {
    ctx.fillStyle = 'rgba(14,11,6,0.85)';
    rr(ctx, HX / 2 - 130, 20, 260, 40, 8);
    ctx.fill();
    T(ctx, 'PAUSED — P to resume', HX / 2, 46, '700 14px system-ui, "Segoe UI", Arial, sans-serif', GOLD, 'center');
  }
}
