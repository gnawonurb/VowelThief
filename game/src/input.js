// Keyboard and pointer input. Letter keys and one-shot presses (start, restart, pause) are
// queued and taken once by the loop, so a press between two frames is never lost and never
// counted twice; taps are queued with their logical coordinates.
import { FIELD } from './config.js';
import { viewFor } from './render.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const LETTERS = new Set(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => `Key${letter}`),
);

export function createInput(canvas) {
  let actions = 0;
  const taps = [];
  const keys = [];

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const view = viewFor(rect.width, rect.height);
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (LETTERS.has(event.code)) {
      if (!event.repeat) keys.push(event.code.slice(3));
    } else if (event.code === 'Backspace' || event.code === 'Delete') {
      if (!event.repeat) keys.push('Backspace');
    } else if (event.code === 'ArrowLeft') {
      if (!event.repeat) keys.push('ArrowLeft');
    } else if (event.code === 'ArrowRight') {
      if (!event.repeat) keys.push('ArrowRight');
    } else if (event.code === 'Tab') {
      if (!event.repeat) keys.push('Tab');
    } else return;
    event.preventDefault();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    taps.push(point);
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Taps since the last call, in logical playfield coordinates. */
    takeTaps() {
      return taps.splice(0, taps.length);
    },
    /** Letter and control keys since the last call, in press order. */
    takeKeys() {
      return keys.splice(0, keys.length);
    },
  };
}
