// ai.js — enemy decision making. For every reachable tile and every ready
// ability, score the best target by expected damage, kill value, target
// value (healers and the wounded first), terrain cover and exposure, then
// take the best plan. With no attack available, advance on the nearest foe.
import { manhattan, reachableTiles, terrainAt, tilesInRange, effectiveRange } from './board.js';
import { CLASSES, cooldownLeft } from './units.js';
import { forecast, healForecast } from './combat.js';

function targetValue(unit) {
  let v = 1;
  if (unit.cls === 'cleric' || unit.cls === 'hexer') v += 0.55; // kill the healer
  if (unit.cls === 'mage' || unit.cls === 'cultist') v += 0.35;
  v += (1 - unit.hp / unit.maxHp) * 0.8; // finish the wounded
  return v;
}

export function chooseEnemyAction(map, units, unit) {
  const reach = reachableTiles(map, units, unit, unit.move);
  const foes = units.filter((u) => u.alive && u.team !== unit.team);
  const allies = units.filter((u) => u.alive && u.team === unit.team);
  let best = null;

  for (const tile of reach.values()) {
    // Exposure: standing next to several foes is dangerous for fragile units.
    const adjacentFoes = foes.filter((f) => manhattan(f.x, f.y, tile.x, tile.y) === 1).length;
    const coverBonus = (terrainAt(map, tile.x, tile.y).cover || 0) * 0.06;
    const exposure = adjacentFoes * (unit.maxHp < 26 ? 2.2 : 0.8);
    const ghost = { ...unit, x: tile.x, y: tile.y };

    for (const ability of CLASSES[unit.cls].abilities) {
      if (cooldownLeft(unit, ability) > 0) continue;
      const range = effectiveRange(map, ghost, ability);
      if (ability.kind === 'heal') {
        for (const ally of allies) {
          if (ally.hp >= ally.maxHp * 0.75) continue;
          const d = manhattan(tile.x, tile.y, ally.x, ally.y);
          if (d < range.min || d > range.max) continue;
          const amount = Math.min(ally.maxHp - ally.hp, healForecast(unit, ability).max);
          const score = amount * 1.15 + coverBonus - exposure - tile.cost * 0.05;
          if (!best || score > best.score) best = { score, moveTo: tile, ability, target: ally };
        }
      } else if (ability.kind === 'aoe') {
        for (const center of tilesInRange(tile.x, tile.y, range.min, range.max)) {
          let score = -tile.cost * 0.05 + coverBonus - exposure;
          let hits = 0;
          for (const foe of foes) {
            if (Math.abs(foe.x - center.x) <= 1 && Math.abs(foe.y - center.y) <= 1) {
              score += forecast(map, units, ghost, foe, ability).expected * targetValue(foe);
              hits++;
            }
          }
          for (const ally of allies) { // do not splash your own side
            if (ally !== unit && Math.abs(ally.x - center.x) <= 1 && Math.abs(ally.y - center.y) <= 1) score -= 9;
          }
          if (hits && (!best || score > best.score)) best = { score, moveTo: tile, ability, targetTile: center };
        }
      } else if (ability.kind === 'attack' || ability.kind === 'bash') {
        for (const foe of foes) {
          const d = manhattan(tile.x, tile.y, foe.x, foe.y);
          if (d < range.min || d > range.max) continue;
          const f = forecast(map, units, ghost, foe, ability);
          let score = f.expected * targetValue(foe) + coverBonus - exposure - tile.cost * 0.05;
          if (f.dmgMax >= foe.hp) score += 7; // likely kill
          if (f.counter) score -= f.counter.hit / 100 * ((f.counter.dmgMin + f.counter.dmgMax) / 2) * 0.45;
          if (ability.kind === 'bash') score += 1.6; // stun value
          if (ability.max > 1) score += Math.min(2, d - 1); // ranged units keep distance
          if (!best || score > best.score) best = { score, moveTo: tile, ability, target: foe };
        }
      }
    }
  }
  if (best && best.score > 0.5) return best;

  // No worthwhile attack: advance toward the nearest foe, preferring cover
  // and stopping at a sensible distance for ranged classes.
  const ranged = CLASSES[unit.cls].abilities[0].max > 1;
  let advance = null;
  for (const tile of reach.values()) {
    const nearest = Math.min(...foes.map((f) => manhattan(f.x, f.y, tile.x, tile.y)));
    const ideal = ranged ? 3 : 1;
    const score = -Math.abs(nearest - ideal) * 2 + (terrainAt(map, tile.x, tile.y).cover || 0) * 0.05 - tile.cost * 0.02;
    if (!advance || score > advance.score) advance = { score, moveTo: tile, ability: null, target: null };
  }
  return advance;
}
