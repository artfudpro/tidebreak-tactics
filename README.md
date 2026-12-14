# Tidebreak Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/artfudpro/tidebreak-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/artfudpro/tidebreak-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game that runs fully offline in a desktop
browser — no build step, no network requests, every sound synthesized live.

Lead five tide-wardens — Knight, Archer, Mage, Cleric and Rogue — through a
three-battle campaign: a river crossing, the ash ruins, and a harbor at dusk.
Units activate one at a time in a speed-based initiative queue shown in the
sidebar, so player and enemy turns interleave. Terrain decides fights:
forests and ruins give cover, hills extend range and accuracy, rivers block
movement except at bridges and docks. Every attack shows a damage forecast
(hit %, damage range, crit %, counter-attack, and each terrain/flank/height
modifier itemized), and a miss tells you why it missed.

## Features

- 12×9 grid, 3 campaign maps with distinct themes, objectives, victory/defeat
  screens and S/A/B ranks
- 5 player classes with distinct silhouettes and abilities: Shield Bash
  (push + stun), Volley, Fireball (3×3, cooldown), Heal + Smite, backstab
  crits and Dash
- 7–9 enemies per map including a captain, with real AI: terrain-cost
  pathfinding, target selection (wounded units and healers first), ability
  use, archers keeping their distance, enemy clerics healing
- Move overlay with path preview, undo move before acting, attack overlay,
  floating damage numbers, projectiles, particles, screen shake
- Keyboard + mouse: WASD/arrows move the cursor, Enter/Space confirm,
  Tab cycles ready units, 1–4 abilities, E wait, H help, M mute, Esc cancel
- WebAudio synthesized effects and ambient loop, mute with M

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Any static file server pointed at `game/` works too.

## Hand in (make.fun)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
using the vendored `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — page shell and styles
- `game/src/main.js` — bootstrap and battle state machine
- `game/src/board.js` — terrain, maps, pathfinding
- `game/src/units.js` — classes and rosters
- `game/src/combat.js` — forecast and resolution
- `game/src/ai.js` — enemy decision making
- `game/src/render.js` — canvas drawing
- `game/src/input.js` — keyboard and mouse
- `game/src/ui.js` — DOM panels (turn order, unit card, forecast, log)
- `game/src/audio.js` — synthesized sound

MIT licensed. Built for the make.fun bounty
`best-turn-based-tactics-game-20261213-1600`.
