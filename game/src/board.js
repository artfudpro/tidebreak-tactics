// board.js — terrain definitions, the three campaign maps, and grid maths:
// Dijkstra movement ranges with terrain costs, path reconstruction, ranges.
export const BOARD_W = 12;
export const BOARD_H = 9;

// cost: movement points to enter. cover: hit-chance penalty for attackers
// shooting a unit standing here. def: flat damage soaked. height: high ground.
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, cover: 0, def: 0, note: 'Open ground.' },
  '-': { name: 'Road', cost: 1, cover: 0, def: 0, note: 'Fast, but no cover.' },
  F: { name: 'Forest', cost: 2, cover: 20, def: 1, note: 'Cover: attackers suffer -20 hit. Move cost 2.' },
  H: { name: 'Hill', cost: 2, cover: 10, def: 1, height: 1, note: 'High ground: +10 hit and +1 range for ranged units.' },
  R: { name: 'Ruins', cost: 2, cover: 30, def: 2, note: 'Strong cover: attackers suffer -30 hit, -2 damage.' },
  C: { name: 'Crates', cost: 2, cover: 20, def: 1, note: 'Cargo cover: attackers suffer -20 hit.' },
  S: { name: 'Sand', cost: 1, cover: 0, def: 0, note: 'Soft shore sand.' },
  A: { name: 'Ash', cost: 1, cover: 0, def: 0, note: 'Grey ash drifts.' },
  '=': { name: 'Bridge', cost: 1, cover: 0, def: 0, note: 'The only way across. No cover.' },
  D: { name: 'Dock', cost: 1, cover: 0, def: 0, note: 'Timber dock over the water.' },
  '~': { name: 'Water', cost: Infinity, cover: 0, def: 0, note: 'Impassable.' },
};

export const MAPS = [
  {
    name: '1 · The River Crossing',
    objective: 'Defeat Captain Vess and her raiders',
    theme: { sky: '#17351f', plain: '#5d8f4a', plainAlt: '#548445', road: '#b49b6d', forest: '#3f6d35', hill: '#7d9b52', water: '#2e6f8e', sand: '#cbb37e', ash: '#6b6259', ruin: '#8d8577', accent: '#ffd97a' },
    rows: [
      '..FF...~..H.',
      '.F..H..~.F..',
      '...F...~....',
      '.H.....~.FF.',
      '-------=----',
      '...F...~..H.',
      '.FF....~.F..',
      '..H..F.~....',
      '....FF.~..F.',
    ],
    players: [['knight', 1, 4], ['archer', 1, 3], ['mage', 0, 5], ['cleric', 0, 3], ['rogue', 2, 5]],
    enemies: [
      ['raider', 8, 4], ['spear', 9, 3], ['bowman', 10, 2], ['brute', 9, 5],
      ['cultist', 10, 6], ['raider', 8, 6], ['hexer', 11, 4], ['captain', 10, 4, 'Captain Vess', 5],
    ],
  },
  {
    name: '2 · Ashes of the Old Court', lava: true,
    objective: 'Break the ash-court guard and its warden',
    theme: { sky: '#2b1d16', plain: '#8a775e', plainAlt: '#7e6b54', road: '#a8906c', forest: '#40382e', hill: '#97805f', water: '#c2541f', sand: '#a08b6d', ash: '#554c44', ruin: '#6b5f4e', accent: '#ffb35c' },
    rows: [
      '.RR..AA..RR.',
      '.R..F....R..',
      '..A..RR..A..',
      '.H..R~~R..H.',
      '...A.~~.A...',
      '.F..R~~R..F.',
      '..A..RR..A..',
      '.R....F...R.',
      '.RR..AA..RR.',
    ],
    players: [['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5], ['cleric', 1, 6], ['rogue', 2, 3]],
    enemies: [
      ['spear', 8, 4], ['brute', 9, 3], ['bowman', 10, 1], ['cultist', 9, 6],
      ['hexer', 11, 5], ['raider', 7, 6], ['spear', 8, 2], ['captain', 10, 4, 'Warden Khar', 6],
    ],
  },
  {
    name: '3 · Harbor at Dusk',
    objective: 'Clear the docks and sink Admiral Rho\u2019s guard',
    theme: { sky: '#1c2340', plain: '#4f7a5e', plainAlt: '#477154', road: '#a98f66', forest: '#35573f', hill: '#68865c', water: '#274b73', sand: '#c9ad7c', ash: '#6b6259', ruin: '#8d8577', accent: '#ffcf87' },
    rows: [
      '..FF..CC....',
      '.H...C..DD~~',
      '....--..D~~~',
      '.F..-..CC.~~',
      '..H.-....D~~',
      '....-----D~~',
      '.FF.-..CC~~~',
      '..S.-...DD~~',
      '.SS...~~~~~~',
    ],
    players: [['knight', 2, 5], ['archer', 1, 4], ['mage', 1, 6], ['cleric', 0, 5], ['rogue', 3, 6]],
    enemies: [
      ['raider', 7, 5], ['spear', 8, 4], ['bowman', 9, 1], ['brute', 8, 7],
      ['cultist', 8, 3], ['hexer', 9, 7], ['raider', 6, 3], ['spear', 8, 2],
      ['captain', 9, 4, 'Admiral Rho', 7],
    ],
  },
];

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const keyOf = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const tileChar = (map, x, y) => (inBounds(x, y) ? map.rows[y][x] : '~');
export const terrainAt = (map, x, y) => TERRAIN[tileChar(map, x, y)] || TERRAIN['.'];
export const unitAt = (units, x, y) => units.find((u) => u.alive && u.x === x && u.y === y) || null;

// Dijkstra over terrain costs. Occupied tiles block movement entirely, which
// makes body-blocking a real tactic. Returns Map key -> {x, y, cost, path}.
export function reachableTiles(map, units, unit, movePoints) {
  const start = keyOf(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curNode = best.get(keyOf(cur.x, cur.y));
    if (!curNode || cur.cost > curNode.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).cost;
      if (!isFinite(step)) continue;
      const blocker = unitAt(units, nx, ny);
      if (blocker && blocker !== unit) continue;
      const cost = cur.cost + step;
      if (cost > movePoints) continue;
      const k = keyOf(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, path: [...curNode.path, { x: nx, y: ny }] });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  return best;
}

// All tiles whose Manhattan distance from (x, y) lies in [min, max].
export function tilesInRange(x, y, min, max) {
  const out = [];
  for (let ty = 0; ty < BOARD_H; ty++) {
    for (let tx = 0; tx < BOARD_W; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) out.push({ x: tx, y: ty });
    }
  }
  return out;
}

// Effective max range: hills extend ranged weapons by one tile.
export function effectiveRange(map, unit, ability) {
  const bonus = ability.max > 1 && terrainAt(map, unit.x, unit.y).height ? 1 : 0;
  return { min: ability.min, max: ability.max + bonus, heightBonus: bonus > 0 };
}
