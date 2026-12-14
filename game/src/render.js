// render.js — all canvas drawing: textured terrain, distinct unit silhouettes
// per class, translucent move/attack overlays that never hide the board,
// projectiles, particles and floating combat text.
import { BOARD_W, BOARD_H, tileChar } from './board.js';
import { CLASSES } from './units.js';

export const TILE = 68;
export const OX = 16;
export const OY = 14;
export const CANVAS_W = OX * 2 + BOARD_W * TILE;
export const CANVAS_H = OY * 2 + BOARD_H * TILE;

const hash = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967295;
};
const px = (x) => OX + x * TILE;
const py = (y) => OY + y * TILE;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrain(ctx, state, x, y, time) {
  const map = state.map, t = map.theme, ch = tileChar(map, x, y);
  // Draw terrain art in a 64-unit design space, scaled to the real tile.
  ctx.save();
  ctx.translate(px(x), py(y));
  ctx.scale(TILE / 64, TILE / 64);
  const X = 0, Y = 0;
  let base = (x + y) % 2 ? t.plain : t.plainAlt;
  if (ch === 'F') base = shade(t.forest, 26);
  if (ch === 'A') base = t.ash;
  if (ch === 'S') base = t.sand;
  if (ch === '-') base = t.road;
  if (ch === 'R') base = t.ruin;
  if (ch === '~' || ch === '=' || ch === 'D') base = t.water;
  ctx.fillStyle = base;
  ctx.fillRect(X, Y, 64, 64);
  // Deterministic speckle texture so tiles never look flat.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 5; i++) ctx.fillRect(X + hash(x, y, i) * 58, Y + hash(y, x, i + 9) * 58, 3, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let i = 0; i < 4; i++) ctx.fillRect(X + hash(x, y, i + 20) * 58, Y + hash(y, x, i + 30) * 58, 4, 2);

  if (ch === '~' || ch === '=' || ch === 'D') {
    ctx.strokeStyle = map.lava ? 'rgba(255,214,140,0.75)' : 'rgba(190,230,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = Y + 14 + i * 18 + Math.sin(time * 1.6 + x * 1.3 + y + i * 2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(X + 6, wy);
      ctx.quadraticCurveTo(X + 20, wy - 5, X + 34, wy);
      ctx.quadraticCurveTo(X + 46, wy + 5, X + 58, wy);
      ctx.stroke();
    }
  }
  if (ch === '~' && map.lava) { // dark crust islands on the lava
    ctx.fillStyle = 'rgba(46,26,18,0.55)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(X + 12 + hash(x, y, i + 70) * 40, Y + 12 + hash(y, x, i + 80) * 40, 9, 5, hash(x, y, i), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (ch === '=' || ch === 'D') { // timber planks + posts
    ctx.fillStyle = ch === '=' ? '#8a6844' : '#77572f';
    ctx.fillRect(X + 2, Y + 8, 60, 48);
    ctx.strokeStyle = 'rgba(40,24,10,0.55)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(X + 2, Y + 8 + i * 9.6); ctx.lineTo(X + 62, Y + 8 + i * 9.6); ctx.stroke(); }
    ctx.fillStyle = '#5d4126';
    for (const [cx, cy] of [[7, 10], [57, 10], [7, 54], [57, 54]]) {
      ctx.beginPath(); ctx.arc(X + cx, Y + cy, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === 'F') { // three pines, darker on the ash map
    for (const [ox, oy, s] of [[17, 32, 1.2], [45, 25, 0.95], [33, 47, 1.05]]) {
      ctx.fillStyle = shade(t.forest, -16); // dark canopy mass behind the pines
      ctx.beginPath(); ctx.arc(X + ox, Y + oy - 2, 13 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3421';
      ctx.fillRect(X + ox - 2, Y + oy + 8 * s, 4, 9 * s);
      for (let layer = 0; layer < 3; layer++) {
        const w = (27 - layer * 6) * s, top = Y + oy - 16 * s + layer * 9 * s;
        ctx.fillStyle = layer % 2 ? t.forest : shade(t.forest, 18);
        ctx.beginPath();
        ctx.moveTo(X + ox - w / 2, top + 16 * s);
        ctx.lineTo(X + ox, top);
        ctx.lineTo(X + ox + w / 2, top + 16 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === 'H') {
    ctx.fillStyle = t.hill;
    ctx.beginPath(); ctx.ellipse(X + 32, Y + 46, 30, 21, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = shade(t.hill, 22);
    ctx.beginPath(); ctx.ellipse(X + 32, Y + 42, 20, 15, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X + 20, Y + 44); ctx.lineTo(X + 32, Y + 28); ctx.lineTo(X + 44, Y + 44); ctx.stroke();
    ctx.strokeStyle = '#5d4126'; ctx.lineWidth = 2; // high-ground pennant
    ctx.beginPath(); ctx.moveTo(X + 32, Y + 30); ctx.lineTo(X + 32, Y + 12); ctx.stroke();
    ctx.fillStyle = t.accent;
    ctx.beginPath(); ctx.moveTo(X + 32, Y + 12); ctx.lineTo(X + 44, Y + 16); ctx.lineTo(X + 32, Y + 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e2d0';
    ctx.beginPath(); ctx.moveTo(X + 27, Y + 33); ctx.lineTo(X + 32, Y + 26); ctx.lineTo(X + 37, Y + 33); ctx.lineTo(X + 32, Y + 36); ctx.closePath(); ctx.fill();
  }
  if (ch === 'R') { // broken columns and rubble
    for (const [ox, hgt] of [[16, 30], [44, 20]]) {
      ctx.fillStyle = '#b3a487'; ctx.fillRect(X + ox - 5, Y + 48 - hgt, 10, hgt);
      ctx.fillStyle = '#8d7f66'; ctx.fillRect(X + ox - 7, Y + 44 - hgt, 14, 5);
      ctx.fillRect(X + ox - 7, Y + 46, 14, 5);
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X + ox, Y + 48 - hgt); ctx.lineTo(X + ox, Y + 46); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(X + 10 + hash(x, y, i + 40) * 44, Y + 50 + hash(y, x, i) * 8, 3.5, 0, Math.PI * 2); ctx.fill(); }
  }
  if (ch === 'C') { // harbor crates
    for (const [ox, oy, s] of [[8, 26, 26], [34, 30, 24], [20, 8, 22]]) {
      ctx.fillStyle = '#9a7448'; ctx.fillRect(X + ox, Y + oy, s, s);
      ctx.strokeStyle = '#66482a'; ctx.lineWidth = 2; ctx.strokeRect(X + ox, Y + oy, s, s);
      ctx.beginPath(); ctx.moveTo(X + ox, Y + oy); ctx.lineTo(X + ox + s, Y + oy + s);
      ctx.moveTo(X + ox + s, Y + oy); ctx.lineTo(X + ox, Y + oy + s); ctx.stroke();
    }
  }
  if (ch === '-') {
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(X + 8 + hash(x, y, i + 50) * 48, Y + 10 + hash(y, x, i + 60) * 44, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  if (ch === 'A') {
    ctx.strokeStyle = 'rgba(255,110,40,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(X + 8, Y + 50); ctx.lineTo(X + 26, Y + 36); ctx.lineTo(X + 40, Y + 44); ctx.lineTo(X + 56, Y + 30); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(10,16,10,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(X + 0.5, Y + 0.5, 63, 63);
  ctx.restore();
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function overlayTile(ctx, x, y, fill, stroke) {
  ctx.fillStyle = fill;
  roundRect(ctx, px(x) + 3, py(y) + 3, TILE - 6, TILE - 6, 8);
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function drawUnit(ctx, state, unit, time) {
  const c = CLASSES[unit.cls];
  const cx = px(unit.rx) + TILE / 2;
  const bob = unit.alive && state.active === unit ? Math.sin(time * 5) * 2 : Math.sin(time * 2 + unit.id) * 0.8;
  const cy = py(unit.ry) + TILE / 2 + 6 + bob;
  const s = unit.boss ? 1.34 : 1.13;
  ctx.save();
  if (unit.dying > 0) ctx.globalAlpha = Math.max(0, unit.dying);
  if (unit.acted && state.active !== unit && unit.alive) ctx.globalAlpha = 0.78;
  // Shadow + team ring (gold pulse for the active unit).
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20 * s, 17 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  const ring = state.active === unit ? '#ffd94d' : unit.team === 'player' ? '#57c7ff' : '#ff6b57';
  ctx.strokeStyle = ring;
  ctx.lineWidth = state.active === unit ? 3.5 : 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 20 * s, 19 * s, 7.5 * s, 0, 0, Math.PI * 2); ctx.stroke();
  if (state.active === unit) {
    ctx.strokeStyle = `rgba(255,217,77,${0.5 + Math.sin(time * 6) * 0.3})`;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20 * s, 24 * s, 10 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.translate(cx, cy);
  ctx.scale(unit.facing * s, s);
  const lunge = unit.lunge || 0;
  ctx.translate(lunge * 12, 0);
  const body = unit.flash > 0.4 ? '#ffffff' : c.color;
  const dark = unit.flash > 0.4 ? '#dddddd' : c.dark;

  const robe = (wTop, wBot, hgt) => {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-wTop, -6); ctx.lineTo(wTop, -6); ctx.lineTo(wBot, hgt); ctx.lineTo(-wBot, hgt);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark; ctx.fillRect(-wBot, hgt - 4, wBot * 2, 4);
  };
  const head = (skin = '#f0c8a0') => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -13, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20242c';
    ctx.beginPath(); ctx.arc(3.5, -13, 1.6, 0, Math.PI * 2); ctx.fill();
  };
  const sword = (x, y, len, angle) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(1, 0); ctx.stroke();
    ctx.restore();
  };

  if (['knight', 'captain', 'spear', 'brute'].includes(unit.cls)) {
    robe(11, 14, 19);
    ctx.fillStyle = shade(c.color.startsWith('#') ? c.color : '#888888', 26);
    ctx.fillRect(-11, -6, 22, 9); // breastplate
    head();
    ctx.fillStyle = dark; // helm dome + visor slit
    ctx.beginPath(); ctx.arc(0, -15, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9, -16, 18, 3);
    ctx.fillStyle = c.plume; // plume / crest
    ctx.beginPath(); ctx.moveTo(-2, -24); ctx.quadraticCurveTo(-14, -30, -16, -18); ctx.quadraticCurveTo(-8, -20, -2, -18); ctx.closePath(); ctx.fill();
    // Shield on the front arm.
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(19, -6); ctx.lineTo(19, 8); ctx.quadraticCurveTo(14, 16, 9, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.plume; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = c.plume; ctx.beginPath(); ctx.arc(14, 2, 3, 0, Math.PI * 2); ctx.fill();
    if (unit.cls === 'spear') {
      ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-13, 16); ctx.lineTo(-6, -26); ctx.stroke();
      ctx.fillStyle = '#e8edf2';
      ctx.beginPath(); ctx.moveTo(-9, -24); ctx.lineTo(-5, -34); ctx.lineTo(-2, -23); ctx.closePath(); ctx.fill();
    } else if (unit.cls === 'brute') {
      ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-20, -14); ctx.stroke();
    } else sword(-11, 0, 20, -0.7);
    if (unit.boss) { // crown spikes
      ctx.fillStyle = '#ffd94d';
      for (const ox of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(ox - 3, -22); ctx.lineTo(ox, -31); ctx.lineTo(ox + 3, -22); ctx.closePath(); ctx.fill(); }
    }
  } else if (['archer', 'bowman'].includes(unit.cls)) {
    robe(9, 13, 19);
    head();
    ctx.fillStyle = dark; // hood
    ctx.beginPath(); ctx.moveTo(-9, -8); ctx.quadraticCurveTo(-8, -24, 2, -24); ctx.quadraticCurveTo(11, -20, 9, -8); ctx.quadraticCurveTo(0, -13, -9, -8); ctx.fill();
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 3.2; // bow
    ctx.beginPath(); ctx.arc(15, -2, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    const bx = 15 + Math.cos(1.25) * 15, by = Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
    ctx.fillStyle = '#5d4126'; ctx.fillRect(-13, -8, 5, 13); // quiver
  } else if (['mage', 'cultist'].includes(unit.cls)) {
    robe(8, 15, 20);
    head();
    ctx.fillStyle = dark; // tall pointed hat, bent tip
    ctx.beginPath(); ctx.moveTo(-11, -18); ctx.quadraticCurveTo(-2, -20, 3, -38); ctx.quadraticCurveTo(8, -28, 11, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body; ctx.fillRect(-12, -20, 24, 4);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3; // staff
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(16, -20); ctx.stroke();
    const glow = 0.65 + Math.sin(time * 4 + unit.id) * 0.35;
    ctx.fillStyle = `rgba(255,190,80,${glow})`;
    ctx.beginPath(); ctx.arc(16, -24, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath(); ctx.arc(16, -24, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (['cleric', 'hexer'].includes(unit.cls)) {
    robe(9, 14, 20);
    ctx.fillStyle = c.plume; ctx.fillRect(-3, -4, 6, 18); // stole
    head();
    ctx.strokeStyle = 'rgba(255,217,77,0.9)'; ctx.lineWidth = 2.4; // halo
    ctx.beginPath(); ctx.ellipse(0, -25, 8, 3, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, -16, 8.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(14, -18); ctx.stroke();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(14, -26); ctx.lineTo(14, -14); ctx.moveTo(8, -21); ctx.lineTo(20, -21); ctx.stroke();
  } else { // rogue / raider: jagged cloak, hood, twin daggers
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(13, 18); ctx.lineTo(6, 13); ctx.lineTo(0, 19);
    ctx.lineTo(-6, 13); ctx.lineTo(-13, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body; ctx.fillRect(-8, -8, 16, 12);
    head();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-9, -7); ctx.quadraticCurveTo(-6, -23, 4, -22); ctx.quadraticCurveTo(11, -17, 8, -7); ctx.quadraticCurveTo(0, -12, -9, -7); ctx.fill();
    ctx.fillStyle = c.plume; ctx.fillRect(-8, -11, 16, 3.4); // scarf
    sword(11, 2, 13, 0.5);
    sword(-11, 4, 12, 2.6);
  }
  ctx.restore();

  // HP bar, name + level, status icons — always readable over the board.
  const barW = 46, barX = cx - barW / 2, barY = py(unit.ry) + 3;
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  roundRect(ctx, barX - 2, barY - 2, barW + 4, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58d158' : frac > 0.25 ? '#f2c94c' : '#e4572e';
  if (frac > 0) { roundRect(ctx, barX, barY, barW * frac, 5, 2); ctx.fill(); }
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = `${unit.name} Lv${unit.level}`;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.strokeText(label, cx, py(unit.ry) + TILE - 3);
  ctx.fillStyle = unit.team === 'player' ? '#dff3ff' : '#ffe2d8';
  ctx.fillText(label, cx, py(unit.ry) + TILE - 3);
  if (unit.stun > 0) {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe66d';
    for (let i = 0; i < 3; i++) {
      const a = time * 3 + i * 2.1;
      ctx.fillText('\u2605', cx + Math.cos(a) * 14, py(unit.ry) + 16 + Math.sin(a) * 4);
    }
  }
}

export function drawBoard(ctx, state, time) {
  const t = state.map.theme;
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, shade(t.sky, 24));
  grad.addColorStop(1, t.sky);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 10, (Math.random() - 0.5) * state.shake * 10);
  }
  for (let y = 0; y < BOARD_H; y++) for (let x = 0; x < BOARD_W; x++) drawTerrain(ctx, state, x, y, time);

  // Move overlay (blue) then attack overlay (red) — both translucent.
  if (state.reachable && (state.phase === 'move' || state.phase === 'dash' || state.showMoveOverlay)) {
    for (const tile of state.reachable.values()) {
      if (state.active && tile.x === state.active.x && tile.y === state.active.y) continue;
      overlayTile(ctx, tile.x, tile.y, 'rgba(70,160,255,0.20)', 'rgba(150,215,255,0.85)');
    }
  }
  if (state.attackTiles) {
    for (const tile of state.attackTiles) overlayTile(ctx, tile.x, tile.y, 'rgba(255,70,45,0.15)', 'rgba(255,120,85,0.75)');
  }
  if (state.aoeTiles) {
    for (const tile of state.aoeTiles) overlayTile(ctx, tile.x, tile.y, 'rgba(255,165,35,0.48)', 'rgba(255,230,140,1)');
  }
  // Path preview to the hovered reachable tile.
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,180,0.95)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const cx = px(p.x) + TILE / 2, cy = py(p.y) + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Forecast target marker.
  if (state.forecastTarget && state.forecastTarget.alive) {
    const u = state.forecastTarget;
    ctx.strokeStyle = '#ffdf6b'; ctx.lineWidth = 3;
    const X = px(u.x) + 5, Y = py(u.y) + 5, S = TILE - 10, L = 13;
    for (const [cx, cy, dx, dy] of [[X, Y, 1, 1], [X + S, Y, -1, 1], [X, Y + S, 1, -1], [X + S, Y + S, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }
  // Hover + keyboard cursor brackets.
  if (state.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    roundRect(ctx, px(state.hover.x) + 2, py(state.hover.y) + 2, TILE - 4, TILE - 4, 7); ctx.stroke();
  }
  if (state.cursor && state.screen === 'battle') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    const X = px(state.cursor.x) + 4, Y = py(state.cursor.y) + 4, S = TILE - 8, L = 11;
    for (const [cx, cy, dx, dy] of [[X, Y, 1, 1], [X + S, Y, -1, 1], [X, Y + S, 1, -1], [X + S, Y + S, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }

  const sorted = [...state.units].filter((u) => u.alive || u.dying > 0).sort((a, b) => a.ry - b.ry);
  for (const unit of sorted) drawUnit(ctx, state, unit, time);

  // Effects: particles, projectiles, rings, slashes.
  for (const e of state.effects) {
    const a = Math.max(0, e.life / e.maxLife);
    if (e.kind === 'particle') {
      ctx.globalAlpha = a;
      ctx.fillStyle = e.color;
      ctx.beginPath(); ctx.arc(px(e.x) + TILE / 2, py(e.y) + TILE / 2, e.size * a + 1, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'projectile') {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = e.color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px(e.x - e.vx * 0.14) + TILE / 2, py(e.y - e.vy * 0.14) + 26);
      ctx.lineTo(px(e.x) + TILE / 2, py(e.y) + 26);
      ctx.stroke();
      ctx.fillStyle = '#fff6dd';
      ctx.beginPath(); ctx.arc(px(e.x) + TILE / 2, py(e.y) + 26, 3.6, 0, Math.PI * 2); ctx.fill();
    } else if (e.kind === 'ring') {
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = e.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(px(e.x) + TILE / 2, py(e.y) + 40, (1 - a) * 52 + 8, ((1 - a) * 52 + 8) * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (e.kind === 'slash') {
      ctx.globalAlpha = a;
      ctx.strokeStyle = e.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(px(e.x) + TILE / 2, py(e.y) + 30, 24, -0.9 + (1 - a) * 1.6, -0.1 + (1 - a) * 1.6); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const a = Math.min(1, f.life / 0.5);
    ctx.globalAlpha = a;
    ctx.font = `800 ${f.big ? 25 : 19}px system-ui, sans-serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,14,0.9)';
    const fx = px(f.x) + TILE / 2, fy = py(f.y) + 6 - (1.25 - f.life) * 34;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Frame.
  ctx.strokeStyle = 'rgba(255,220,150,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, OX - 7, OY - 7, BOARD_W * TILE + 14, BOARD_H * TILE + 14, 10);
  ctx.stroke();
}
