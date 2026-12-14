// combat.js — damage forecasts with itemized modifiers, and attack resolution.
// The forecast panel and the actual roll share this code, so what the player
// reads is exactly what the dice use.
import { manhattan, terrainAt, effectiveRange } from './board.js';
import { basicAbility } from './units.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Flanking: another ally of the attacker stands next to the defender, or the
// attacker strikes from behind the defender's facing.
export function flankInfo(units, attacker, defender) {
  const allyAdjacent = units.some((u) => u.alive && u !== attacker && u.team === attacker.team
    && manhattan(u.x, u.y, defender.x, defender.y) === 1);
  const behind = manhattan(attacker.x, attacker.y, defender.x, defender.y) === 1
    && Math.sign(attacker.x - defender.x) === -defender.facing && attacker.x !== defender.x;
  return { flanking: allyAdjacent || behind, behind };
}

export function forecast(map, units, attacker, defender, ability) {
  const mods = [];
  let hit = attacker.hit;
  mods.push({ label: 'Base accuracy', value: attacker.hit });
  const defTerrain = terrainAt(map, defender.x, defender.y);
  const atkTerrain = terrainAt(map, attacker.x, attacker.y);
  if (defTerrain.cover) { hit -= defTerrain.cover; mods.push({ label: defTerrain.name + ' cover', value: -defTerrain.cover }); }
  if (atkTerrain.height && !defTerrain.height) { hit += 10; mods.push({ label: 'High ground', value: 10 }); }
  if (defTerrain.height && !atkTerrain.height) { hit -= 10; mods.push({ label: 'Shooting uphill', value: -10 }); }
  const flank = flankInfo(units, attacker, defender);
  let crit = attacker.crit;
  let mult = ability.mult;
  if (flank.flanking) { hit += 15; mods.push({ label: flank.behind ? 'From behind' : 'Flanking', value: 15 }); }
  const backstab = attacker.cls === 'rogue' && flank.flanking;
  if (backstab) { crit += 35; mult *= 1.5; mods.push({ label: 'Backstab', value: '+50% dmg' }); }
  hit = clamp(hit, 5, 100);
  const raw = attacker.atk * mult - defender.def - defTerrain.def;
  const dmgMid = Math.max(1, Math.round(raw));
  const dmgMin = Math.max(1, dmgMid - 2);
  const dmgMax = dmgMid + 2;
  // Counter-attack: defender replies with its basic weapon if the attacker
  // stands inside that weapon's range and the attack was not splash/heal.
  let counter = null;
  if (ability.kind === 'attack' || ability.kind === 'bash') {
    const reply = basicAbility(defender);
    const range = effectiveRange(map, defender, reply);
    const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
    if (d >= range.min && d <= range.max && defender.stun === 0) {
      const cHit = clamp(defender.hit - (atkTerrain.cover || 0), 5, 100);
      const cDmg = Math.max(1, Math.round(defender.atk * reply.mult - attacker.def - atkTerrain.def));
      counter = { hit: cHit, dmgMin: Math.max(1, cDmg - 2), dmgMax: cDmg + 2, name: reply.name };
    }
  }
  return {
    hit, crit: clamp(crit, 0, 100), dmgMin, dmgMax, mods, counter, backstab,
    flanking: flank.flanking, lethal: dmgMin >= defender.hp,
    expected: (hit / 100) * ((dmgMin + dmgMax) / 2) * (1 + crit / 100 * 0.6),
    coverName: defTerrain.cover ? defTerrain.name : null,
  };
}

export function healForecast(healer, ability) {
  const mid = Math.round(healer.atk * ability.mult);
  return { min: mid - 2, max: mid + 2 };
}

// Roll one attack. rng is a function returning [0,1). Returns a result the
// caller animates; a miss always carries a human-readable reason.
export function resolveAttack(rng, map, units, attacker, defender, ability) {
  const f = forecast(map, units, attacker, defender, ability);
  const roll = Math.floor(rng() * 100) + 1;
  if (roll > f.hit) {
    const reason = f.coverName
      ? 'Miss \u2014 ' + f.coverName.toLowerCase() + ' cover'
      : (f.hit < 70 ? 'Miss \u2014 poor angle' : 'Miss \u2014 dodged');
    return { hit: false, crit: false, dmg: 0, roll, forecast: f, reason };
  }
  const crit = rng() * 100 < f.crit;
  let dmg = f.dmgMin + Math.floor(rng() * (f.dmgMax - f.dmgMin + 1));
  if (crit) dmg = Math.round(dmg * 1.6);
  return { hit: true, crit, dmg, roll, forecast: f, reason: crit ? 'Critical hit!' : '' };
}

export function applyDamage(unit, dmg) {
  unit.hp = Math.max(0, unit.hp - dmg);
  unit.flash = 1;
  if (unit.hp <= 0 && unit.alive) { unit.alive = false; unit.dying = 1; return true; }
  return false;
}
