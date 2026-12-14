// main.js — bootstrap and the battle state machine: initiative activations,
// player move/action/target phases, enemy turns, campaign flow, shot staging
// for screenshots (?shot=cover|battle|ability|victory&seed=N), and the loop.
import { MAPS, BOARD_W, BOARD_H, manhattan, reachableTiles, tilesInRange, terrainAt, unitAt, effectiveRange, keyOf } from './board.js';
import { CLASSES, rosterForMap, basicAbility, abilityOf, cooldownLeft } from './units.js';
import { forecast, healForecast, resolveAttack, applyDamage } from './combat.js';
import { chooseEnemyAction } from './ai.js';
import { drawBoard, CANVAS_W, CANVAS_H } from './render.js';
import { refreshUI, updateForecast } from './ui.js';
import { attachInput } from './input.js';
import { Sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let rngState = (Number(params.get('seed')) || 20261213) >>> 0;
function rng() { // mulberry32: deterministic when a seed is given
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const canvas = document.getElementById('board');
canvas.width = CANVAS_W; canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const state = {
  screen: 'title', mapIndex: 0, map: MAPS[0], units: [], queue: [], active: null,
  round: 1, phase: 'move', reachable: null, attackTiles: null, aoeTiles: null,
  pathPreview: null, cursor: { x: 1, y: 4 }, hover: null, forecast: null,
  forecastTarget: null, selectedAbility: null, canUndo: false, movedFrom: null,
  showMoveOverlay: false, log: [], effects: [], floaters: [], shake: 0,
  sfx: new Sfx(), paused: false, busy: false, kills: 0, campaignKills: 0,
  lastUsedId: null, shotMode: Boolean(shot),
};
window.__game = state;

const sleep = async (ms) => {
  let waited = 0;
  while (waited < ms) {
    await new Promise((r) => setTimeout(r, 30));
    if (!state.paused) waited += 30;
  }
};
const log = (line) => { state.log.push(line); if (state.log.length > 40) state.log.shift(); };
const refresh = () => refreshUI(state, handlers);
const alive = (team) => state.units.filter((u) => u.alive && u.team === team);

function burst(x, y, color, n = 14, speed = 1.6) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = (0.4 + rng() * 0.9) * speed;
    state.effects.push({
      kind: 'particle', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.5,
      life: 0.55 + rng() * 0.4, maxLife: 0.9, color, size: 2.5 + rng() * 3.5,
    });
  }
}
function floater(x, y, text, color, big = false) {
  state.floaters.push({ x, y, text, color, big, life: 1.25 });
}
async function projectile(from, to, color) {
  const dist = manhattan(from.x, from.y, to.x, to.y);
  const dur = Math.max(0.16, dist * 0.11);
  state.effects.push({
    kind: 'projectile', x: from.x, y: from.y,
    vx: (to.x - from.x) / dur, vy: (to.y - from.y) / dur,
    life: dur, maxLife: dur, color,
  });
  await sleep(dur * 1000);
}

// ---------- battle setup ----------
function setupMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.units = rosterForMap(state.map, index);
  state.round = 1;
  state.kills = 0;
  state.effects = []; state.floaters = [];
  state.forecast = null; state.forecastTarget = null;
  state.selectedAbility = null; state.canUndo = false;
  buildQueue();
  state.active = state.units.find((u) => u.id === state.queue[0]) || null;
  state.cursor = state.active ? { x: state.active.x, y: state.active.y } : { x: 1, y: 4 };
  log(state.map.name + ' \u2014 ' + state.map.objective + '.');
}
function buildQueue() {
  for (const u of state.units) u.acted = false;
  state.queue = state.units.filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.team === b.team ? a.id - b.id : a.team === 'player' ? -1 : 1))
    .map((u) => u.id);
}
function startCampaign() {
  setupMap(0);
  state.campaignKills = 0;
  state.screen = 'battle';
  hideOverlays();
  state.sfx.ensure(); state.sfx.startAmbient();
  nextActivation();
}
function hideOverlays() {
  for (const id of ['title-overlay', 'help-overlay', 'end-overlay', 'pause-overlay']) {
    document.getElementById(id).classList.remove('show');
  }
}

async function nextActivation() {
  if (checkEnd()) { refresh(); return; }
  let next = null;
  for (const id of state.queue) {
    const u = state.units.find((x) => x.id === id);
    if (u && u.alive && !u.acted) { next = u; break; }
  }
  if (!next) {
    state.round++;
    buildQueue();
    log('\u2014 Round ' + state.round + ' \u2014');
    return nextActivation();
  }
  state.active = next;
  state.selectedAbility = null;
  state.attackTiles = null; state.aoeTiles = null; state.pathPreview = null;
  state.forecast = null; state.forecastTarget = null;
  state.canUndo = false; state.movedFrom = null; state.lastUsedId = null;
  state.showMoveOverlay = false;
  state.cursor = { x: next.x, y: next.y };
  if (next.stun > 0) {
    next.stun--; next.acted = true;
    log(next.name + ' is stunned and loses the turn \u2605');
    floater(next.x, next.y, 'STUNNED', '#ffe66d');
    state.phase = 'anim'; refresh();
    await sleep(650);
    tickCooldowns(next);
    return nextActivation();
  }
  if (next.team === 'enemy') {
    state.phase = 'anim';
    state.reachable = null;
    refresh();
    await sleep(state.shotMode ? 0 : 300);
    await enemyTurn(next);
    return;
  }
  state.phase = 'move';
  state.reachable = reachableTiles(state.map, state.units, next, next.move);
  state.sfx.turn();
  refresh();
}

function tickCooldowns(unit) {
  for (const id of Object.keys(unit.cooldowns)) {
    if (id !== state.lastUsedId && unit.cooldowns[id] > 0) unit.cooldowns[id]--;
  }
}
async function endActivation() {
  const u = state.active;
  if (u) { u.acted = true; tickCooldowns(u); }
  state.reachable = null; state.attackTiles = null; state.aoeTiles = null;
  await sleep(state.shotMode ? 0 : 180);
  await nextActivation();
}

// ---------- movement & actions ----------
async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  state.sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    unit.facing = to.x > from.x ? 1 : to.x < from.x ? -1 : unit.facing;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      unit.rx = from.x + (to.x - from.x) * s / steps;
      unit.ry = from.y + (to.y - from.y) * s / steps;
      await sleep(16);
    }
    unit.x = to.x; unit.y = to.y; unit.rx = to.x; unit.ry = to.y;
  }
}

async function executeAbility(attacker, ability, target, targetTile) {
  state.phase = 'anim';
  state.attackTiles = null; state.aoeTiles = null; state.pathPreview = null;
  state.lastUsedId = ability.id;
  if (ability.cooldown) attacker.cooldowns[ability.id] = ability.cooldown;
  const aim = target || targetTile;
  if (aim && aim.x !== attacker.x) attacker.facing = aim.x > attacker.x ? 1 : -1;
  refresh();

  if (ability.kind === 'heal' && target) {
    state.sfx.heal();
    const f = healForecast(attacker, ability);
    const amount = Math.min(target.maxHp - target.hp, f.min + Math.floor(rng() * (f.max - f.min + 1)));
    target.hp += amount;
    burst(target.x, target.y, '#7ee787', 16, 1.1);
    state.effects.push({ kind: 'ring', x: target.x, y: target.y, life: 0.6, maxLife: 0.6, color: '#7ee787' });
    floater(target.x, target.y, '+' + amount, '#7ee787');
    log(attacker.name + ' mends ' + target.name + ' for ' + amount + ' HP.');
    await sleep(620);
  } else if (ability.kind === 'aoe' && targetTile) {
    state.sfx.shoot();
    await projectile(attacker, targetTile, '#ffb35c');
    state.sfx.fireball();
    state.shake = 0.7;
    burst(targetTile.x, targetTile.y, '#ff9a3c', 34, 2.6);
    burst(targetTile.x, targetTile.y, '#ffd97a', 18, 1.7);
    state.effects.push({ kind: 'ring', x: targetTile.x, y: targetTile.y, life: 0.55, maxLife: 0.55, color: '#ffb35c' });
    const caught = state.units.filter((u) => u.alive
      && Math.abs(u.x - targetTile.x) <= 1 && Math.abs(u.y - targetTile.y) <= 1);
    log(attacker.name + ' unleashes ' + ability.name + (caught.length ? ' \u2014 ' + caught.length + ' caught!' : ' \u2014 hits only dirt.'));
    for (const victim of caught) {
      const result = resolveAttack(rng, state.map, state.units, attacker, victim, ability);
      await applyHit(attacker, victim, ability, result, false);
    }
    await sleep(420);
  } else if (target) {
    const melee = manhattan(attacker.x, attacker.y, target.x, target.y) === 1;
    if (melee) { attacker.lunge = 1; state.sfx.swing(); await sleep(190); attacker.lunge = 0; }
    else { state.sfx.shoot(); await projectile(attacker, target, ability.id === 'spark' || ability.id === 'hex' ? '#c9a0dc' : '#ffe6b0'); }
    const result = resolveAttack(rng, state.map, state.units, attacker, target, ability);
    const died = await applyHit(attacker, target, ability, result, true);
    if (!died && result.hit && ability.kind === 'bash') await applyBash(attacker, target);
    // Counter-attack if the defender survived and can reach the attacker.
    if (!died && target.alive && attacker.alive && result.forecast.counter && target.stun === 0) {
      await sleep(280);
      const reply = basicAbility(target);
      log(target.name + ' counters with ' + reply.name + '!');
      if (manhattan(attacker.x, attacker.y, target.x, target.y) === 1) {
        target.lunge = 1; state.sfx.swing(); await sleep(190); target.lunge = 0;
      } else { state.sfx.shoot(); await projectile(target, attacker, '#ffb59d'); }
      const counterResult = resolveAttack(rng, state.map, state.units, target, attacker, reply);
      await applyHit(target, attacker, reply, counterResult, false);
    }
    await sleep(340);
  }
  refresh();
  if (!checkEnd()) await endActivation();
  else refresh();
}

async function applyHit(attacker, defender, ability, result, announce) {
  if (!result.hit) {
    state.sfx.miss();
    floater(defender.x, defender.y, result.reason, '#c8d6e4');
    if (announce) log(attacker.name + '\u2019s ' + ability.name + ': ' + result.reason + ' (' + result.roll + ' vs ' + result.forecast.hit + '%).');
    await sleep(330);
    return false;
  }
  if (result.crit) state.sfx.crit(); else state.sfx.hit();
  state.shake = Math.max(state.shake, result.crit ? 0.55 : 0.28);
  state.effects.push({ kind: 'slash', x: defender.x, y: defender.y, life: 0.32, maxLife: 0.32, color: result.crit ? '#ffd94d' : '#ffffff' });
  burst(defender.x, defender.y, result.crit ? '#ffd94d' : '#ff8a70', result.crit ? 20 : 12, 1.8);
  const died = applyDamage(defender, result.dmg);
  floater(defender.x, defender.y, (result.crit ? 'CRIT ' : '') + '-' + result.dmg, result.crit ? '#ffd94d' : '#ff9a7a', result.crit);
  log(attacker.name + ' hits ' + defender.name + ' for ' + result.dmg
    + (result.crit ? ' (critical!)' : '') + (result.forecast.backstab ? ' (backstab)' : '')
    + (died ? ' \u2014 ' + defender.name + ' falls!' : ' (' + defender.hp + ' HP left).'));
  if (died) {
    state.sfx.death();
    burst(defender.x, defender.y, '#e8edf2', 22, 2);
    if (defender.team === 'enemy') { state.kills++; state.campaignKills++; }
    await sleep(430);
  } else await sleep(300);
  refresh();
  return died;
}

async function applyBash(attacker, target) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  const nx = target.x + dx, ny = target.y + dy;
  const terrain = terrainAt(state.map, nx, ny);
  if (nx >= 0 && ny >= 0 && nx < BOARD_W && ny < BOARD_H && isFinite(terrain.cost) && !unitAt(state.units, nx, ny)) {
    target.x = nx; target.y = ny; target.rx = nx; target.ry = ny;
    log(target.name + ' is shoved back!');
    burst(nx, ny, '#c8d6e4', 8, 1.2);
  } else {
    log(target.name + ' slams into the obstacle!');
    applyDamage(target, 3);
    floater(target.x, target.y, '-3 slam', '#ffb59d');
  }
  if (target.alive && rng() < 0.55) {
    target.stun = 1;
    floater(target.x, target.y, 'STUNNED \u2605', '#ffe66d');
    log(target.name + ' is stunned!');
  }
  await sleep(360);
}

// ---------- enemy turn ----------
async function enemyTurn(unit) {
  const plan = chooseEnemyAction(state.map, state.units, unit);
  if (!plan) { await endActivation(); return; }
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    await animateMove(unit, plan.moveTo.path);
    await sleep(200);
  }
  if (plan.ability && (plan.target || plan.targetTile)) {
    await executeAbility(unit, plan.ability, plan.target || null, plan.targetTile || null);
  } else {
    log(unit.name + ' advances and waits.');
    await endActivation();
  }
}

// ---------- end of battle ----------
function checkEnd() {
  if (state.screen !== 'battle') return false;
  const enemiesLeft = alive('enemy').length;
  const playersLeft = alive('player').length;
  if (enemiesLeft > 0 && playersLeft > 0) return false;
  state.screen = 'end';
  state.phase = 'anim';
  const victory = enemiesLeft === 0 && playersLeft > 0;
  const par = 6 + state.mapIndex;
  let rank = 'B';
  if (victory && playersLeft === 5 && state.round <= par + 2) rank = 'S';
  else if (victory && playersLeft >= 4) rank = 'A';
  document.getElementById('end-title').textContent = victory
    ? (state.mapIndex === 2 ? 'The coast is free!' : 'Victory!')
    : 'Defeat';
  document.getElementById('end-rank').textContent = victory ? rank : '\u2014';
  document.getElementById('end-text').textContent = victory
    ? state.map.name + ' cleared in ' + state.round + ' rounds. ' + playersLeft
      + '/5 wardens standing, ' + state.kills + ' enemies defeated.'
      + (state.mapIndex === 2 ? ' Campaign complete \u2014 ' + state.campaignKills + ' total defeats.' : '')
    : 'The wardens fall on ' + state.map.name + '. Reposition, use cover, and try again.';
  document.getElementById('next-btn').textContent = victory
    ? (state.mapIndex === 2 ? 'Play campaign again' : 'Next battle \u25B6')
    : 'Try again';
  document.getElementById('end-overlay').classList.add('show');
  if (victory) state.sfx.victory(); else state.sfx.defeat();
  log(victory ? 'Victory in ' + state.round + ' rounds \u2014 rank ' + rank + '.' : 'Defeat.');
  return true;
}

// ---------- player input ----------
function computeHoverForecast(x, y) {
  const u = state.active;
  state.forecastTarget = null;
  if (!u || u.team !== 'player' || state.screen !== 'battle') { state.forecast = null; return; }
  const ability = state.selectedAbility || basicAbility(u);
  const target = unitAt(state.units, x, y);
  const range = effectiveRange(state.map, u, ability);
  const dist = manhattan(u.x, u.y, x, y);
  state.aoeTiles = null;
  if (ability.kind === 'aoe' && state.phase === 'target' && dist >= range.min && dist <= range.max) {
    state.aoeTiles = tilesInRange(x, y, 0, 1).filter((t) => Math.abs(t.x - x) <= 1 && Math.abs(t.y - y) <= 1);
    const rows = state.units.filter((v) => v.alive && Math.abs(v.x - x) <= 1 && Math.abs(v.y - y) <= 1)
      .map((v) => { const f = forecast(state.map, state.units, u, v, ability); return { name: v.name + (v.team === 'player' ? ' (ally!)' : ''), hit: f.hit, dmgMin: f.dmgMin, dmgMax: f.dmgMax }; });
    state.forecast = { kind: 'aoe', title: u.name + ' \u00B7 ' + ability.name + ' \u2192 blast zone', rows };
    if (target && target.team === 'enemy') state.forecastTarget = target;
    return;
  }
  if (target && target.team === 'enemy' && (ability.kind === 'attack' || ability.kind === 'bash')) {
    if (dist >= range.min && dist <= range.max) {
      state.forecast = {
        kind: 'attack',
        title: u.name + ' \u00B7 ' + ability.name + ' \u2192 ' + target.name + ' (' + CLASSES[target.cls].label + ' Lv' + target.level + ')',
        data: forecast(state.map, state.units, u, target, ability),
      };
      state.forecastTarget = target;
      return;
    }
    const terrain = terrainAt(state.map, x, y);
    state.forecast = {
      kind: 'tile', title: target.name + ' \u2014 out of range',
      text: ability.name + ' reaches ' + range.min + '-' + range.max + ' tiles; distance is ' + dist
        + '. ' + target.name + ' stands on ' + terrain.name + '. ' + terrain.note,
    };
    state.forecastTarget = target;
    return;
  }
  if (target && target.team === 'player' && ability.kind === 'heal' && dist >= range.min && dist <= range.max) {
    const f = healForecast(u, ability);
    state.forecast = { kind: 'heal', title: u.name + ' \u00B7 ' + ability.name + ' \u2192 ' + target.name, min: f.min, max: f.max };
    return;
  }
  const terrain = terrainAt(state.map, x, y);
  const who = target ? target.name + ' (' + CLASSES[target.cls].label + ' Lv' + target.level + ', ' + target.hp + '/' + target.maxHp + ' HP). ' : '';
  state.forecast = { kind: 'tile', title: terrain.name + (target ? ' \u00B7 ' + target.name : ''), text: who + terrain.note };
}

const handlers = {
  hover(x, y) {
    state.hover = { x, y };
    state.cursor = { x, y };
    if ((state.phase === 'move' || state.phase === 'dash') && state.reachable) {
      const node = state.reachable.get(keyOf(x, y));
      if (node && node.path.length > 1) state.pathPreview = node.path;
    }
    computeHoverForecast(x, y);
    updateForecast(state);
  },
  async click(x, y) {
    if (state.screen !== 'battle' || state.busy) return;
    const u = state.active;
    if (!u || u.team !== 'player' || state.phase === 'anim') return;
    state.sfx.ensure(); state.sfx.startAmbient();
    state.cursor = { x, y }; state.hover = { x, y };
    const target = unitAt(state.units, x, y);
    if (state.phase === 'move') {
      const node = state.reachable && state.reachable.get(keyOf(x, y));
      if (node && (x !== u.x || y !== u.y) && !target) {
        state.busy = true;
        state.movedFrom = { x: u.x, y: u.y };
        state.phase = 'anim';
        await animateMove(u, node.path);
        state.busy = false;
        state.phase = 'action';
        state.canUndo = true;
        state.reachable = null; state.pathPreview = null;
        computeHoverForecast(x, y);
        refresh();
        return;
      }
      if (x === u.x && y === u.y) { // stay and act
        state.phase = 'action'; state.reachable = null; state.pathPreview = null; refresh(); return;
      }
      if (target && target.team === 'enemy') { // arm the basic attack
        handlers.ability(basicAbility(u).id);
        computeHoverForecast(x, y); updateForecast(state);
        return;
      }
    }
    if (state.phase === 'action') {
      if (target && target.team === 'enemy') {
        const ability = basicAbility(u);
        const range = effectiveRange(state.map, u, ability);
        const dist = manhattan(u.x, u.y, x, y);
        if (dist >= range.min && dist <= range.max) { await executeAbility(u, ability, target, null); return; }
        handlers.ability(ability.id);
        computeHoverForecast(x, y); updateForecast(state);
      }
      return;
    }
    if (state.phase === 'dash') {
      const node = state.reachable && state.reachable.get(keyOf(x, y));
      if (node && !target) {
        state.busy = true; state.phase = 'anim';
        await animateMove(u, node.path);
        state.busy = false;
        state.phase = 'action'; state.reachable = null; state.pathPreview = null;
        state.selectedAbility = null;
        refresh();
      }
      return;
    }
    if (state.phase === 'target') {
      const ability = state.selectedAbility;
      if (!ability) return;
      const range = effectiveRange(state.map, u, ability);
      const dist = manhattan(u.x, u.y, x, y);
      if (dist < range.min || dist > range.max) { log('Out of range for ' + ability.name + ' (' + range.min + '-' + range.max + ').'); refresh(); return; }
      if (ability.kind === 'aoe') { await executeAbility(u, ability, null, { x, y }); return; }
      if (ability.kind === 'heal') {
        if (target && target.team === 'player') { await executeAbility(u, ability, target, null); return; }
        log('Mend needs an ally target.'); refresh(); return;
      }
      if (target && target.team === 'enemy') { await executeAbility(u, ability, target, null); return; }
      log(ability.name + ' needs an enemy target.'); refresh();
    }
  },
  ability(id) {
    const u = state.active;
    if (!u || u.team !== 'player' || state.phase === 'anim' || state.screen !== 'battle') return;
    const ability = abilityOf(u, id);
    if (!ability || cooldownLeft(u, ability) > 0) return;
    state.sfx.ensure(); state.sfx.select();
    if (ability.kind === 'dash') {
      state.lastUsedId = ability.id;
      u.cooldowns[ability.id] = ability.cooldown;
      state.selectedAbility = ability;
      state.phase = 'dash';
      state.reachable = reachableTiles(state.map, state.units, u, 3);
      state.attackTiles = null;
      log(u.name + ' dashes \u2014 pick a tile, then act.');
      refresh();
      return;
    }
    state.selectedAbility = ability;
    state.phase = 'target';
    const range = effectiveRange(state.map, u, ability);
    state.attackTiles = tilesInRange(u.x, u.y, range.min, range.max);
    computeHoverForecast(state.cursor.x, state.cursor.y);
    refresh();
  },
  async wait() {
    const u = state.active;
    if (!u || u.team !== 'player' || state.phase === 'anim' || state.screen !== 'battle') return;
    log(u.name + ' waits.');
    state.phase = 'anim';
    await endActivation();
  },
  undo() {
    const u = state.active;
    if (!u || !state.canUndo || !state.movedFrom || state.phase === 'anim') return;
    u.x = state.movedFrom.x; u.y = state.movedFrom.y; u.rx = u.x; u.ry = u.y;
    state.canUndo = false; state.movedFrom = null;
    state.phase = 'move';
    state.reachable = reachableTiles(state.map, state.units, u, u.move);
    state.selectedAbility = null; state.attackTiles = null; state.aoeTiles = null;
    log(u.name + ' steps back \u2014 move undone.');
    refresh();
  },
  hotkey(n) {
    const u = state.active;
    if (!u || u.team !== 'player') return;
    const abilities = CLASSES[u.cls].abilities;
    if (n <= abilities.length) handlers.ability(abilities[n - 1].id);
    else if (n === 3) handlers.wait();
    else if (n === 4) handlers.undo();
  },
  cursor(dx, dy) {
    const x = Math.max(0, Math.min(BOARD_W - 1, state.cursor.x + dx));
    const y = Math.max(0, Math.min(BOARD_H - 1, state.cursor.y + dy));
    handlers.hover(x, y);
  },
  confirm() {
    if (state.screen === 'title') { startCampaign(); return; }
    handlers.click(state.cursor.x, state.cursor.y);
  },
  cycle() {
    const u = state.active;
    if (!u) return;
    let candidates;
    if (state.phase === 'target' && state.selectedAbility) {
      const ability = state.selectedAbility;
      const range = effectiveRange(state.map, u, ability);
      candidates = state.units.filter((v) => v.alive
        && (ability.kind === 'heal' ? v.team === 'player' : v.team === 'enemy')
        && manhattan(u.x, u.y, v.x, v.y) >= range.min
        && manhattan(u.x, u.y, v.x, v.y) <= range.max);
    } else {
      candidates = alive('player');
    }
    if (!candidates.length) return;
    const idx = candidates.findIndex((v) => v.x === state.cursor.x && v.y === state.cursor.y);
    const next = candidates[(idx + 1) % candidates.length];
    handlers.hover(next.x, next.y);
  },
  cancel() {
    if (document.getElementById('help-overlay').classList.contains('show')) {
      document.getElementById('help-overlay').classList.remove('show'); return;
    }
    if (state.paused) { handlers.pause(); return; }
    const u = state.active;
    if (state.phase === 'target' || state.phase === 'dash') {
      state.selectedAbility = null; state.attackTiles = null; state.aoeTiles = null;
      state.phase = state.canUndo || state.movedFrom ? 'action' : 'move';
      if (state.phase === 'move' && u) state.reachable = reachableTiles(state.map, state.units, u, u.move);
      else state.reachable = null;
      computeHoverForecast(state.cursor.x, state.cursor.y);
      refresh();
    }
  },
  help() { document.getElementById('help-overlay').classList.toggle('show'); },
  mute() {
    state.sfx.ensure();
    const muted = state.sfx.toggleMute();
    log(muted ? 'Sound muted.' : 'Sound on.');
    refresh();
  },
  pause() {
    if (state.screen !== 'battle') return;
    state.paused = !state.paused;
    document.getElementById('pause-overlay').classList.toggle('show', state.paused);
  },
};

attachInput(canvas, handlers);
document.getElementById('play-btn').addEventListener('click', startCampaign);
document.getElementById('how-btn').addEventListener('click', handlers.help);
document.getElementById('help-close').addEventListener('click', handlers.help);
document.getElementById('help-btn').addEventListener('click', handlers.help);
document.getElementById('mute-btn').addEventListener('click', handlers.mute);
document.getElementById('next-btn').addEventListener('click', () => {
  if (state.mapIndex >= 2 || alive('player').length === 0) { startCampaign(); return; }
  setupMap(state.mapIndex + 1);
  state.screen = 'battle';
  hideOverlays();
  nextActivation();
});
document.getElementById('retry-btn').addEventListener('click', () => {
  setupMap(state.mapIndex);
  state.screen = 'battle';
  hideOverlays();
  nextActivation();
});

// ---------- screenshot staging: real, reachable mid-battle states ----------
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.rx = x; unit.ry = y;
  if (hp) unit.hp = hp;
}
function stageShot(name) {
  hideOverlays();
  state.screen = 'battle';
  if (name === 'cover') {
    setupMap(0);
    const [knight, archer, mage, cleric, rogue] = alive('player');
    place(knight, 7, 4, 29); place(archer, 6, 3, 24); place(mage, 4, 5, 19);
    place(cleric, 4, 3, 26); place(rogue, 9, 4, 21);
    const byCls = (cls, i = 0) => alive('enemy').filter((u) => u.cls === cls)[i];
    place(byCls('raider', 0), 8, 5, 17); place(byCls('spear'), 9, 3, 22);
    place(byCls('bowman'), 10, 2, 22); place(byCls('brute'), 9, 5, 34);
    place(byCls('cultist'), 10, 6, 21); place(byCls('raider', 1), 8, 6, 25);
    place(byCls('hexer'), 11, 4, 24); place(byCls('captain'), 10, 4, 46);
    state.round = 3;
    buildQueue();
    for (const u of state.units) if (u.spd > archer.spd) u.acted = true;
    state.active = archer;
    state.phase = 'move';
    state.reachable = reachableTiles(state.map, state.units, archer, archer.move);
    handlers.hover(5, 2); // path preview to a reachable tile
    handlers.hover(9, 3); // forecast on the spearman in the forest
    log('Sella lines up a shot through the trees.');
    log('Bram holds the bridge. Pip flanks from the road.');
  } else if (name === 'battle') {
    setupMap(1);
    const [knight, archer, mage, cleric, rogue] = alive('player');
    place(knight, 4, 4, 31); place(archer, 2, 2, 24); place(mage, 2, 6, 22);
    place(cleric, 3, 6, 23); place(rogue, 4, 2, 26);
    const foes = alive('enemy');
    place(foes[0], 7, 4, 24); place(foes[1], 8, 3, 30); place(foes[2], 10, 1, 22);
    place(foes[3], 9, 6, 21); place(foes[4], 11, 5, 24); place(foes[5], 7, 6, 19);
    place(foes[6], 8, 2, 28); place(foes[7], 10, 4, 52);
    state.round = 2;
    buildQueue();
    for (const u of state.units) if (u.spd > knight.spd) u.acted = true;
    state.active = knight;
    state.phase = 'move';
    state.reachable = reachableTiles(state.map, state.units, knight, knight.move);
    handlers.hover(4, 3);
    log('Ash drifts over the old court. Bram advances between the ruins.');
  } else if (name === 'ability') {
    setupMap(2);
    const [knight, archer, mage, cleric, rogue] = alive('player');
    place(knight, 5, 5, 33); place(archer, 4, 3, 24); place(mage, 5, 4, 22);
    place(cleric, 3, 5, 26); place(rogue, 6, 6, 20);
    const byCls = (cls, i = 0) => alive('enemy').filter((u) => u.cls === cls)[i];
    place(byCls('raider', 0), 7, 5, 18); place(byCls('spear', 0), 8, 4, 26);
    place(byCls('bowman'), 9, 1, 22); place(byCls('brute'), 8, 7, 34);
    place(byCls('cultist'), 7, 1, 21); place(byCls('hexer'), 9, 7, 24);
    place(byCls('raider', 1), 6, 3, 25); place(byCls('spear', 1), 8, 2, 28);
    place(byCls('captain'), 9, 4, 44);
    state.round = 4;
    buildQueue();
    for (const u of state.units) if (u.spd > mage.spd) u.acted = true;
    state.active = mage;
    state.phase = 'move';
    state.reachable = reachableTiles(state.map, state.units, mage, mage.move);
    handlers.ability('fireball');
    handlers.hover(8, 4);
    log('Ivo gathers a fireball over the dock guard.');
  } else if (name === 'victory') {
    setupMap(2);
    const [knight, archer, mage, cleric, rogue] = alive('player');
    place(knight, 8, 4, 27); place(archer, 7, 3, 24); place(mage, 6, 5, 18);
    place(cleric, 7, 5, 26); place(rogue, 9, 4, 22);
    for (const foe of alive('enemy')) { foe.alive = false; foe.hp = 0; foe.dying = 0; }
    state.round = 5;
    state.kills = 9; state.campaignKills = 25;
    buildQueue();
    state.active = knight;
    state.phase = 'anim';
    state.screen = 'battle';
    checkEnd();
    log('Admiral Rho\u2019s guard breaks. The harbor is free.');
  }
  refresh();
}

// ---------- main loop ----------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const e of state.effects) {
    e.life -= dt;
    if (e.kind === 'particle') { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 2.2 * dt; }
    if (e.kind === 'projectile') { e.x += e.vx * dt; e.y += e.vy * dt; }
  }
  state.effects = state.effects.filter((e) => e.life > 0);
  for (const f of state.floaters) f.life -= dt;
  state.floaters = state.floaters.filter((f) => f.life > 0);
  for (const u of state.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
    if (u.dying > 0) u.dying = Math.max(0, u.dying - dt * 1.6);
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.4);
  drawBoard(ctx, state, now / 1000);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else {
  setupMap(0);
  document.getElementById('title-overlay').classList.add('show');
  refresh();
}
requestAnimationFrame(frame);
window.__ready = true;
