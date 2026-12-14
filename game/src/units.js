// units.js — class definitions (stats, silhouettes, abilities) and rosters.
// Ability kinds: attack (single enemy), bash (attack + push/stun),
// aoe (target a tile, splash radius 1), heal (single ally), dash (extra move).
export const CLASSES = {
  knight: {
    label: 'Knight', symbol: 'K', hp: 36, atk: 11, def: 5, spd: 5, move: 4, hit: 88, crit: 6,
    color: '#3f7fbf', dark: '#274f78', plume: '#e8b64c',
    blurb: 'Armored wall. Holds bridges, shoves raiders.',
    abilities: [
      { id: 'sword', name: 'Tide Sword', icon: '\u2694', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Reliable melee strike.' },
      { id: 'bash', name: 'Shield Bash', icon: '\u26e8', kind: 'bash', min: 1, max: 1, mult: 0.65, cooldown: 2, desc: 'Push 1 tile, 55% stun. CD 2.' },
    ],
  },
  archer: {
    label: 'Archer', symbol: 'A', hp: 24, atk: 10, def: 2, spd: 8, move: 4, hit: 86, crit: 14,
    color: '#4d9e57', dark: '#2f6338', plume: '#d8e6a0',
    blurb: 'Deadly on hills, helpless up close.',
    abilities: [
      { id: 'bow', name: 'Longbow', icon: '\u27b9', kind: 'attack', min: 2, max: 3, mult: 1, cooldown: 0, desc: 'Range 2-3, no point-blank.' },
      { id: 'volley', name: 'Volley', icon: '\u2726', kind: 'aoe', min: 2, max: 3, mult: 0.7, cooldown: 3, desc: 'Arrow rain, 3x3 splash. CD 3.' },
    ],
  },
  mage: {
    label: 'Mage', symbol: 'M', hp: 22, atk: 13, def: 1, spd: 6, move: 4, hit: 84, crit: 10,
    color: '#8a5fc0', dark: '#5a3c84', plume: '#ffd97a',
    blurb: 'Glass cannon. Fireball ends formations.',
    abilities: [
      { id: 'spark', name: 'Spark Bolt', icon: '\u26a1', kind: 'attack', min: 2, max: 3, mult: 0.9, cooldown: 0, desc: 'Range 2-3 arcane bolt.' },
      { id: 'fireball', name: 'Fireball', icon: '\u2739', kind: 'aoe', min: 2, max: 4, mult: 1.25, cooldown: 3, desc: '3x3 explosion. CD 3. Friendly fire!' },
    ],
  },
  cleric: {
    label: 'Cleric', symbol: 'C', hp: 26, atk: 8, def: 3, spd: 6, move: 4, hit: 85, crit: 5,
    color: '#e3d9b8', dark: '#a3935f', plume: '#f2c94c',
    blurb: 'Keeps the line alive, smites up close.',
    abilities: [
      { id: 'smite', name: 'Smite', icon: '\u2720', kind: 'attack', min: 1, max: 2, mult: 0.95, cooldown: 0, desc: 'Range 1-2 holy strike.' },
      { id: 'heal', name: 'Mend', icon: '\u271a', kind: 'heal', min: 0, max: 2, mult: 1.5, cooldown: 1, desc: 'Restore ~12 HP. CD 1.' },
    ],
  },
  rogue: {
    label: 'Rogue', symbol: 'R', hp: 26, atk: 10, def: 2, spd: 10, move: 6, hit: 90, crit: 18,
    color: '#3d4a5c', dark: '#232c38', plume: '#e4572e',
    blurb: 'Fastest feet. Flanks become backstabs.',
    abilities: [
      { id: 'dagger', name: 'Twin Daggers', icon: '\u2020', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Backstab crits when flanking.' },
      { id: 'dash', name: 'Dash', icon: '\u00bb', kind: 'dash', min: 0, max: 3, mult: 0, cooldown: 2, desc: 'Move 3 extra, then act. CD 2.' },
    ],
  },
  // Enemy classes share the same ability machinery; the AI drives them.
  brute: { label: 'Brute', symbol: 'B', hp: 34, atk: 11, def: 3, spd: 4, move: 4, hit: 82, crit: 8, color: '#a8433a', dark: '#6e2a24', plume: '#d8d0c0', blurb: 'Slow, huge, angry.', abilities: [{ id: 'club', name: 'Club', icon: '\u2694', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Heavy swing.' }] },
  spear: { label: 'Spearman', symbol: 'S', hp: 28, atk: 10, def: 4, spd: 6, move: 4, hit: 85, crit: 6, color: '#b05a3a', dark: '#743a24', plume: '#e8dcc0', blurb: 'Disciplined line infantry.', abilities: [{ id: 'spear', name: 'Spear', icon: '\u2694', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Thrust.' }] },
  bowman: { label: 'Bowman', symbol: 'A', hp: 22, atk: 9, def: 1, spd: 8, move: 4, hit: 84, crit: 12, color: '#96613a', dark: '#633f24', plume: '#d8e6a0', blurb: 'Keeps his distance.', abilities: [{ id: 'bow', name: 'Bow', icon: '\u27b9', kind: 'attack', min: 2, max: 3, mult: 1, cooldown: 0, desc: 'Range 2-3.' }] },
  raider: { label: 'Raider', symbol: 'R', hp: 25, atk: 10, def: 2, spd: 9, move: 6, hit: 87, crit: 15, color: '#7a4a56', dark: '#4c2c34', plume: '#e4572e', blurb: 'Fast and opportunistic.', abilities: [{ id: 'dagger', name: 'Cutlass', icon: '\u2020', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Quick cuts.' }] },
  cultist: { label: 'Cultist', symbol: 'M', hp: 21, atk: 12, def: 1, spd: 6, move: 4, hit: 83, crit: 10, color: '#6e3a5c', dark: '#452238', plume: '#c9a0dc', blurb: 'Ash magic, no restraint.', abilities: [
    { id: 'hex', name: 'Hex Bolt', icon: '\u26a1', kind: 'attack', min: 2, max: 3, mult: 0.95, cooldown: 0, desc: 'Range 2-3.' },
    { id: 'ember', name: 'Ember Burst', icon: '\u2739', kind: 'aoe', min: 2, max: 3, mult: 0.95, cooldown: 3, desc: '3x3 splash. CD 3.' },
  ] },
  hexer: { label: 'Hexer', symbol: 'C', hp: 24, atk: 8, def: 2, spd: 6, move: 4, hit: 84, crit: 5, color: '#8c6a4a', dark: '#5c4430', plume: '#f2c94c', blurb: 'Patches up the raiders.', abilities: [
    { id: 'smite', name: 'Grave Smite', icon: '\u2720', kind: 'attack', min: 1, max: 2, mult: 0.9, cooldown: 0, desc: 'Range 1-2.' },
    { id: 'heal', name: 'Dark Mend', icon: '\u271a', kind: 'heal', min: 0, max: 2, mult: 1.4, cooldown: 1, desc: 'Heals an ally. CD 1.' },
  ] },
  captain: { label: 'Captain', symbol: '\u2605', hp: 52, atk: 13, def: 5, spd: 7, move: 4, hit: 88, crit: 12, color: '#8e2f38', dark: '#5c1d23', plume: '#ffd97a', blurb: 'The one giving orders. Take them down.', abilities: [
    { id: 'blade', name: 'War Blade', icon: '\u2694', kind: 'attack', min: 1, max: 1, mult: 1, cooldown: 0, desc: 'Brutal melee.' },
    { id: 'bash', name: 'Shield Bash', icon: '\u26e8', kind: 'bash', min: 1, max: 1, mult: 0.65, cooldown: 2, desc: 'Push + stun. CD 2.' },
  ] },
};

const PLAYER_NAMES = { knight: 'Bram', archer: 'Sella', mage: 'Ivo', cleric: 'Maren', rogue: 'Pip' };
const ENEMY_NAMES = ['Ghor', 'Vex', 'Marta', 'Osric', 'Fen', 'Ulga', 'Renn', 'Sable', 'Torv', 'Ilsa'];

let nextId = 1;
let enemyNameIdx = 0;
export function makeUnit(cls, team, x, y, name, level = 3) {
  const c = CLASSES[cls];
  const hpBonus = team === 'player' ? (level - 3) * 3 : (level - 3) * 2;
  return {
    id: nextId++, cls, team, x, y, rx: x, ry: y,
    name: name || (team === 'player' ? PLAYER_NAMES[cls] : ENEMY_NAMES[enemyNameIdx++ % ENEMY_NAMES.length]),
    level, maxHp: c.hp + hpBonus, hp: c.hp + hpBonus,
    atk: c.atk + Math.max(0, level - 3), def: c.def, spd: c.spd, move: c.move,
    hit: c.hit, crit: c.crit, alive: true, acted: false, facing: team === 'player' ? 1 : -1,
    cooldowns: {}, stun: 0, boss: cls === 'captain', flash: 0, lunge: 0, dying: 0,
  };
}

export function rosterForMap(map, mapIndex) {
  nextId = 1; enemyNameIdx = 0;
  const players = map.players.map(([cls, x, y]) => makeUnit(cls, 'player', x, y, null, 3 + mapIndex));
  const enemies = map.enemies.map(([cls, x, y, name, level]) =>
    makeUnit(cls, 'enemy', x, y, name || null, level || 3 + mapIndex));
  return [...players, ...enemies];
}

export const abilityOf = (unit, abilityId) => CLASSES[unit.cls].abilities.find((a) => a.id === abilityId);
export const basicAbility = (unit) => CLASSES[unit.cls].abilities[0];
export const cooldownLeft = (unit, ability) => unit.cooldowns[ability.id] || 0;
