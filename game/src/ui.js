// ui.js — DOM sidebar: top bar, initiative turn-order queue, active unit
// card with ability buttons, damage forecast panel and the battle log.
import { terrainAt } from './board.js';
import { CLASSES, cooldownLeft } from './units.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function updateTopBar(state) {
  $('map-name').textContent = state.map.name;
  $('objective').textContent = state.map.objective;
  $('round-label').textContent = 'Round ' + state.round;
  const left = state.units.filter((u) => u.alive && u.team === 'enemy').length;
  $('enemies-label').textContent = left + (left === 1 ? ' enemy left' : ' enemies left');
  $('mute-btn').textContent = state.sfx.muted ? '\u{1F507} Muted (M)' : '\u{1F50A} Sound (M)';
}

// The initiative queue: living units in activation order, active highlighted,
// already-acted dimmed with a tick. This is the turn order the rules promise.
export function updateQueue(state) {
  const el = $('queue');
  const order = state.queue.map((id) => state.units.find((u) => u.id === id)).filter((u) => u && u.alive);
  el.innerHTML = order.map((u) => {
    const c = CLASSES[u.cls];
    const cls = ['queue-row', u.team, state.active === u ? 'active' : '', u.acted && state.active !== u ? 'acted' : ''].join(' ');
    const frac = Math.max(0, Math.round(u.hp / u.maxHp * 100));
    return `<div class="${cls}">
      <span class="q-badge" style="background:${c.color}">${c.symbol}</span>
      <span class="q-name">${esc(u.name)} <small>${c.label} · SPD ${u.spd}</small></span>
      <span class="q-hp"><i style="width:${frac}%;background:${frac > 50 ? '#58d158' : frac > 25 ? '#f2c94c' : '#e4572e'}"></i></span>
      <span class="q-num">${u.hp}/${u.maxHp}${u.stun ? ' \u2605' : ''}${u.acted && state.active !== u ? ' \u2713' : ''}</span>
    </div>`;
  }).join('');
}

export function updateUnitPanel(state, handlers) {
  const el = $('unit-panel');
  const u = state.active;
  if (!u) { el.innerHTML = '<p class="hint">Preparing battle\u2026</p>'; return; }
  const c = CLASSES[u.cls];
  const terrain = terrainAt(state.map, u.x, u.y);
  const phaseText = state.screen !== 'battle' ? ''
    : u.team === 'enemy' ? 'Enemy is acting\u2026'
    : state.phase === 'move' ? 'Move (blue), then act \u2014 or act now'
    : state.phase === 'action' ? 'Choose an action, or Wait'
    : state.phase === 'target' ? 'Pick a target (Esc cancels)'
    : state.phase === 'dash' ? 'Dash: pick a tile'
    : '';
  let buttons = '';
  if (u.team === 'player' && state.screen === 'battle' && state.phase !== 'anim') {
    buttons = c.abilities.map((ability, i) => {
      const cd = cooldownLeft(u, ability);
      const selected = state.selectedAbility === ability ? ' selected' : '';
      return `<button class="ability${selected}" data-ability="${ability.id}" ${cd ? 'disabled' : ''}>
        <b>${i + 1} · ${ability.icon} ${ability.name}</b><small>${cd ? 'Cooldown ' + cd + ' turn(s)' : esc(ability.desc)}</small>
      </button>`;
    }).join('')
      + `<button class="ability" data-act="wait"><b>3 · \u23F3 Wait</b><small>End this unit\u2019s turn (E)</small></button>`
      + (state.canUndo ? `<button class="ability" data-act="undo"><b>4 · \u21A9 Undo move</b><small>Return to start tile (U)</small></button>` : '');
  }
  el.innerHTML = `
    <div class="unit-head">
      <span class="q-badge big" style="background:${c.color}">${c.symbol}</span>
      <div><b>${esc(u.name)}</b> <span class="dim">${c.label} Lv${u.level}${u.boss ? ' \u2605 BOSS' : ''}</span>
      <div class="dim small">${esc(c.blurb)}</div></div>
    </div>
    <div class="stat-grid">
      <span>HP <b>${u.hp}/${u.maxHp}</b></span><span>ATK <b>${u.atk}</b></span>
      <span>DEF <b>${u.def}</b></span><span>Move <b>${u.move}</b></span>
      <span>Speed <b>${u.spd}</b></span><span>Terrain <b>${terrain.name}</b></span>
    </div>
    <div class="phase">${esc(phaseText)}</div>
    <div class="abilities">${buttons}</div>`;
  el.querySelectorAll('[data-ability]').forEach((btn) =>
    btn.addEventListener('click', () => handlers.ability(btn.dataset.ability)));
  el.querySelectorAll('[data-act]').forEach((btn) =>
    btn.addEventListener('click', () => handlers[btn.dataset.act]()));
}

export function updateForecast(state) {
  const el = $('forecast');
  const f = state.forecast;
  if (f && f.kind === 'attack') {
    const mods = f.data.mods.map((m) =>
      `<div class="mod"><span>${esc(m.label)}</span><b>${typeof m.value === 'number' ? (m.value > 0 ? '+' : '') + m.value : esc(m.value)}</b></div>`).join('');
    const counter = f.data.counter
      ? `<div class="counter">Counter (${esc(f.data.counter.name)}): ${f.data.counter.hit}% for ${f.data.counter.dmgMin}-${f.data.counter.dmgMax}</div>`
      : '<div class="counter safe">No counter-attack</div>';
    el.innerHTML = `<h3>${esc(f.title)}</h3>
      <div class="fc-main"><span class="fc-hit">${f.data.hit}%</span> hit ·
      <b>${f.data.dmgMin}-${f.data.dmgMax}</b> dmg · ${f.data.crit}% crit
      ${f.data.lethal ? '<span class="lethal">LETHAL</span>' : ''}</div>
      ${mods}${counter}`;
    return;
  }
  if (f && f.kind === 'aoe') {
    const rows = f.rows.length
      ? f.rows.map((r) => `<div class="mod"><span>${esc(r.name)}</span><b>${r.hit}% · ${r.dmgMin}-${r.dmgMax}</b></div>`).join('')
      : '<div class="dim">No units in the blast.</div>';
    el.innerHTML = `<h3>${esc(f.title)}</h3>${rows}<div class="counter">Splash hits everyone in 3x3 \u2014 including allies.</div>`;
    return;
  }
  if (f && f.kind === 'heal') {
    el.innerHTML = `<h3>${esc(f.title)}</h3><div class="fc-main">Restores <b>${f.min}-${f.max}</b> HP</div>`;
    return;
  }
  if (f && f.kind === 'tile') {
    el.innerHTML = `<h3>${esc(f.title)}</h3><div class="dim">${esc(f.text)}</div>`;
    return;
  }
  el.innerHTML = `<h3>Forecast</h3><div class="dim">Hover an enemy in range to see hit chance,
    damage, crit and counter-attack \u2014 with every terrain modifier itemized.
    Forest and ruins give cover; hills give high ground; flanking boosts hit.</div>`;
}

export function updateLog(state) {
  $('log').innerHTML = state.log.slice(-4).map((line) => `<div>${esc(line)}</div>`).join('');
}

export function refreshUI(state, handlers) {
  updateTopBar(state);
  updateQueue(state);
  updateUnitPanel(state, handlers);
  updateForecast(state);
  updateLog(state);
}
