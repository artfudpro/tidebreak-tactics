// input.js — mouse hover/click on the board and full keyboard control.
// Handlers live in main.js; this module only translates events into intents.
import { BOARD_W, BOARD_H } from './board.js';
import { TILE, OX, OY } from './render.js';

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const x = Math.floor((px - OX) / TILE);
  const y = Math.floor((py - OY) / TILE);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) handlers.hover(tile.x, tile.y);
  });
  canvas.addEventListener('click', (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) handlers.click(tile.x, tile.y);
  });
  window.addEventListener('keydown', (event) => {
    const k = event.key;
    const lower = k.toLowerCase();
    const moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (moves[lower]) { event.preventDefault(); handlers.cursor(moves[lower][0], moves[lower][1]); }
    else if (k === 'Enter' || k === ' ') { event.preventDefault(); handlers.confirm(); }
    else if (k === 'Tab') { event.preventDefault(); handlers.cycle(); }
    else if (k === 'Escape') handlers.cancel();
    else if (k >= '1' && k <= '4') handlers.hotkey(Number(k));
    else if (lower === 'e') handlers.wait();
    else if (lower === 'u') handlers.undo();
    else if (lower === 'h') handlers.help();
    else if (lower === 'm') handlers.mute();
    else if (lower === 'p') handlers.pause();
  });
}
