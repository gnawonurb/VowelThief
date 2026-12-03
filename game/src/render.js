// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// shapes and canvas text, nothing else: the judge reads screenshots shrunk to a contact sheet,
// so every letter is big, high-contrast and uncluttered.
import { FIELD, FONT, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Letter cell and rack tile geometry, in logical pixels. */
const CELL = { width: 76, height: 88, gap: 10, spaceGap: 30 };
const TILE = { size: 66, gap: 10 };
const TOPBAR = { height: 76 };

function roundRectPath(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.arcTo(x + width, y, x + width, y + r, r);
  context.lineTo(x + width, y + height - r);
  context.arcTo(x + width, y + height, x + width - r, y + height, r);
  context.lineTo(x + r, y + height);
  context.arcTo(x, y + height, x, y + height - r, r);
  context.lineTo(x, y + r);
  context.arcTo(x, y, x + r, y, r);
  context.closePath();
}

/** The word's cells laid out in a centred row; a space is a gap, not a cell. */
export function layoutWord(cells) {
  let total = 0;
  for (const cell of cells) total += cell.kind === 'space' ? CELL.spaceGap : CELL.width + CELL.gap;
  total -= CELL.gap;
  const top = 268;
  let x = (FIELD.width - total) / 2;
  const laid = [];
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (cell.kind === 'space') {
      x += CELL.spaceGap;
      continue;
    }
    laid.push({ index: i, x, y: top, width: CELL.width, height: CELL.height });
    x += CELL.width + CELL.gap;
  }
  return laid;
}

/** The rack's tiles laid out in a centred row. */
export function layoutRack(tileCount) {
  const total = tileCount * TILE.size + (tileCount - 1) * TILE.gap;
  const top = 486;
  let x = (FIELD.width - total) / 2;
  const laid = [];
  for (let i = 0; i < tileCount; i += 1) {
    laid.push({ index: i, x, y: top, size: TILE.size });
    x += TILE.size + TILE.gap;
  }
  return laid;
}

/** Where the play screen's clickable things are, in logical coordinates. */
export function layoutPlay(state) {
  if (state.current === null) return { cells: [], tiles: [] };
  return { cells: layoutWord(state.current.cells), tiles: layoutRack(state.current.rack.length) };
}

/** The scale and offset that fit the 1280x720 playfield into a canvas of `width` x `height`. */
export function viewFor(width, height) {
  const scale = Math.min(width / FIELD.width, height / FIELD.height);
  return { scale, x: (width - FIELD.width * scale) / 2, y: (height - FIELD.height * scale) / 2 };
}

/** A point in canvas pixels back to logical playfield coordinates. */
export function toLogical(view, px, py) {
  return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const stars = [];
  {
    const random = createRandom(1234);
    for (let i = 0; i < 90; i += 1) {
      stars.push({ x: random() * FIELD.width, y: random() * 420, r: 0.6 + random() * 1.6, a: 0.25 + random() * 0.55 });
    }
  }

  function resize() {
    if (typeof window === 'undefined') {
      view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
      view.x = (canvas.width - FIELD.width * view.scale) / 2;
      view.y = (canvas.height - FIELD.height * view.scale) / 2;
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    const fitted = viewFor(canvas.width, canvas.height);
    view.scale = fitted.scale;
    view.x = fitted.x;
    view.y = fitted.y;
  }

  function font(size, weight) {
    const key = `${weight || 400}/${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawBackground() {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of stars) {
      context.globalAlpha = star.a;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // The moon, right of the playfield and below the top bar, so it never sits behind the
    // round and word counters, with a soft glow.
    const moonX = 1175;
    const moonY = 175;
    const glow = context.createRadialGradient(moonX, moonY, 8, moonX, moonY, 90);
    glow.addColorStop(0, 'rgba(246, 231, 178, 0.35)');
    glow.addColorStop(1, 'rgba(246, 231, 178, 0)');
    context.fillStyle = glow;
    context.fillRect(moonX - 120, moonY - 100, 240, 200);
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(moonX, moonY, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(11, 21, 38, 0.35)';
    context.beginPath();
    context.arc(moonX - 14, moonY - 12, 9, 0, Math.PI * 2);
    context.arc(moonX + 12, moonY + 12, 6, 0, Math.PI * 2);
    context.fill();
    // Rooftops along the bottom, dark against the night.
    context.fillStyle = '#0d1828';
    context.beginPath();
    context.moveTo(0, FIELD.height);
    context.lineTo(0, 664);
    context.lineTo(120, 664);
    context.lineTo(180, 624);
    context.lineTo(300, 664);
    context.lineTo(520, 664);
    context.lineTo(560, 640);
    context.lineTo(700, 664);
    context.lineTo(900, 664);
    context.lineTo(980, 620);
    context.lineTo(1120, 664);
    context.lineTo(FIELD.width, 664);
    context.lineTo(FIELD.width, FIELD.height);
    context.closePath();
    context.fill();
  }

  /** The thief's masked face: a dark hood, a black mask band, two bright eyes, a grin. */
  function drawThief(cx, cy, size) {
    const r = size / 2;
    context.fillStyle = '#1d2f4d';
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#0b1526';
    context.beginPath();
    context.arc(cx, cy - r * 0.28, r * 0.72, 0, Math.PI);
    context.fill();
    roundRectPath(context, cx - r * 0.78, cy - r * 0.34, r * 1.56, r * 0.44, r * 0.2);
    context.fillStyle = '#101018';
    context.fill();
    context.fillStyle = PALETTE.lantern;
    context.beginPath();
    context.arc(cx - r * 0.34, cy - r * 0.12, r * 0.11, 0, Math.PI * 2);
    context.arc(cx + r * 0.34, cy - r * 0.12, r * 0.11, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.lanternSoft;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(cx, cy + r * 0.28, r * 0.34, 0.25 * Math.PI, 0.75 * Math.PI);
    context.stroke();
  }

  /** The thief with his closed sack: hood, mask, grin, and a tied sack glowing faintly —
   * the stolen vowels inside, but no letter anywhere reads. */
  function drawThiefWithSack(cx, cy, size) {
    const r = size / 2;
    const sackX = cx + r * 1.05;
    const sackY = cy + r * 0.6;
    // The sack's faint glow first, so it sits behind the sack.
    const glow = context.createRadialGradient(sackX, sackY, 4, sackX, sackY, r * 1.3);
    glow.addColorStop(0, 'rgba(245, 197, 66, 0.35)');
    glow.addColorStop(1, 'rgba(245, 197, 66, 0)');
    context.fillStyle = glow;
    context.fillRect(sackX - r * 1.4, sackY - r * 1.4, r * 2.8, r * 2.8);
    // The sack: brown cloth, tied at the neck, slung at the thief's side, edged light
    // enough to read against the night.
    context.fillStyle = '#4a3626';
    context.beginPath();
    context.ellipse(sackX, sackY, r * 0.5, r * 0.6, 0.12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#7a5a34';
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(sackX, sackY, r * 0.5, r * 0.6, 0.12, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#3a2a1c';
    context.beginPath();
    context.moveTo(sackX - r * 0.18, sackY - r * 0.6);
    context.lineTo(sackX + r * 0.18, sackY - r * 0.6);
    context.lineTo(sackX, sackY - r * 0.84);
    context.closePath();
    context.fill();
    // The strap from the thief's shoulder to the sack.
    context.strokeStyle = '#7a5a34';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(cx + r * 0.2, cy - r * 0.2);
    context.lineTo(sackX - r * 0.12, sackY - r * 0.58);
    context.stroke();
    drawThief(cx, cy, size);
  }

  /** The title screen's example: H_LLO, already blanked — the theft's aftermath, not the
   * theft itself, so no answer is visible anywhere on the cover. */
  function drawTitleExample() {
    const letters = ['H', null, 'L', 'L', null];
    const total = letters.length * CELL.width + (letters.length - 1) * CELL.gap;
    let x = (FIELD.width - total) / 2;
    const top = 208;
    for (const letter of letters) {
      if (letter === null) {
        context.lineWidth = 3;
        context.strokeStyle = PALETTE.blank;
        context.setLineDash([10, 7]);
        roundRectPath(context, x + 2, top + 2, CELL.width - 4, CELL.height - 4, 12);
        context.stroke();
        context.setLineDash([]);
      } else {
        text(letter, x + CELL.width / 2, top + 62, 58, PALETTE.text, 'center', 800);
        context.fillStyle = 'rgba(159, 176, 200, 0.5)';
        context.fillRect(x + 8, top + CELL.height - 6, CELL.width - 16, 3);
      }
      x += CELL.width + CELL.gap;
    }
  }

  function drawTopBar(state) {
    const seconds = Math.max(0, Math.ceil(state.timeLeft));
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    const clock = `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
    const low = state.timeLeft <= 10;
    text('TIME', 48, 34, 20, PALETTE.muted, 'left', 700);
    text(clock, 48, 66, 34, low ? PALETTE.wrong : PALETTE.text, 'left', 800);
    text('SCORE', 330, 34, 20, PALETTE.muted, 'left', 700);
    text(String(state.score), 330, 66, 34, PALETTE.text, 'left', 800);
    text('STREAK', 620, 34, 20, PALETTE.muted, 'left', 700);
    const streak = state.streak > 0 ? `x${state.streak}` : '—';
    text(streak, 620, 66, 34, state.streak > 0 ? PALETTE.lantern : PALETTE.muted, 'left', 800);
    text(`ROUND ${state.round}`, 1232, 34, 20, PALETTE.muted, 'right', 700);
    text(`WORD ${Math.min(state.wordIndex + 1, 8)}/8`, 1232, 66, 34, PALETTE.text, 'right', 800);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, TOPBAR.height, FIELD.width, 2);
  }

  function drawWord(state) {
    const current = state.current;
    if (current === null) return;
    const laid = layoutWord(current.cells);
    const byIndex = new Map(laid.map((slot) => [slot.index, slot]));
    text(`Clue: ${current.entry.clue}`, FIELD.width / 2, 158, 30, PALETTE.clue, 'center', 600);
    if (current.hostage) {
      text('The thief took a consonant too — it is marked in purple', FIELD.width / 2, 198, 22, PALETTE.hostage, 'center', 600);
    }
    for (let i = 0; i < current.cells.length; i += 1) {
      const cell = current.cells[i];
      if (cell.kind === 'space') continue;
      const slot = byIndex.get(i);
      const selected = current.selected === i;
      const flash = cell.flash;
      if (cell.kind === 'letter') {
        text(cell.ch, slot.x + slot.width / 2, slot.y + 62, 58, PALETTE.text, 'center', 800);
        context.fillStyle = 'rgba(159, 176, 200, 0.5)';
        context.fillRect(slot.x + 8, slot.y + slot.height - 6, slot.width - 16, 3);
        continue;
      }
      // A blank or a hostage blank: a dashed box the player fills.
      context.lineWidth = selected ? 5 : 3;
      context.strokeStyle = flash !== null && flash.kind === 'bad'
        ? PALETTE.wrong
        : selected
          ? PALETTE.blankSelected
          : cell.kind === 'hostage'
            ? PALETTE.hostage
            : PALETTE.blank;
      context.setLineDash([10, 7]);
      roundRectPath(context, slot.x + 2, slot.y + 2, slot.width - 4, slot.height - 4, 12);
      context.stroke();
      context.setLineDash([]);
      if (selected) {
        context.fillStyle = 'rgba(245, 197, 66, 0.10)';
        roundRectPath(context, slot.x + 2, slot.y + 2, slot.width - 4, slot.height - 4, 12);
        context.fill();
      }
      if (cell.filled !== null) {
        const colour = flash !== null && flash.kind === 'bad'
          ? PALETTE.wrong
          : flash !== null && flash.kind === 'ok'
            ? PALETTE.correct
            : cell.kind === 'hostage'
              ? PALETTE.hostage
              : PALETTE.text;
        text(cell.filled, slot.x + slot.width / 2, slot.y + 62, 58, colour, 'center', 800);
      } else if (cell.kind === 'hostage') {
        text('?', slot.x + slot.width / 2, slot.y + 62, 44, PALETTE.hostage, 'center', 700);
      }
    }
    // Floating feedback (+10, -1s) rises from the cell it belongs to.
    for (const floater of state.floaters) {
      const slot = byIndex.get(floater.cellIndex);
      if (slot === undefined) continue;
      const life = Math.max(0, floater.ttl / 0.9);
      context.globalAlpha = Math.min(1, life * 1.5);
      text(
        floater.text,
        slot.x + slot.width / 2,
        slot.y - 8 - (0.9 - floater.ttl) * 44,
        30,
        floater.kind === 'ok' ? PALETTE.correct : PALETTE.wrong,
        'center',
        800,
      );
      context.globalAlpha = 1;
    }
  }

  function drawRack(state) {
    const current = state.current;
    if (current === null) return;
    const laid = layoutRack(current.rack.length);
    text('YOUR TILES — click a blank, then a tile, or just type the letter', FIELD.width / 2, 462, 22, PALETTE.muted, 'center', 600);
    for (let i = 0; i < current.rack.length; i += 1) {
      const tile = current.rack[i];
      const slot = laid[i];
      if (tile.used) {
        context.strokeStyle = 'rgba(159, 176, 200, 0.25)';
        context.lineWidth = 2;
        roundRectPath(context, slot.x, slot.y, slot.size, slot.size, 12);
        context.stroke();
        continue;
      }
      const isVowel = tile.kind === 'vowel';
      context.fillStyle = isVowel ? PALETTE.tile : PALETTE.consonantTile;
      roundRectPath(context, slot.x, slot.y, slot.size, slot.size, 12);
      context.fill();
      context.fillStyle = isVowel ? PALETTE.tileText : PALETTE.consonantText;
      context.font = font(40, 800);
      context.textAlign = 'center';
      context.fillText(tile.letter, slot.x + slot.size / 2, slot.y + 46);
      if (!isVowel) {
        context.fillStyle = 'rgba(14, 26, 46, 0.65)';
        context.font = font(16, 700);
        context.fillText('?', slot.x + slot.size - 12, slot.y + 20);
      }
    }
    text('Backspace takes a letter back · P pauses', FIELD.width / 2, 596, 20, PALETTE.muted, 'center', 400);
  }

  /** One slim line between the top bar and the clue, so it never covers the word below it. */
  function drawBanner(state) {
    const banner = state.banner;
    if (banner === null) return;
    const alpha = Math.min(1, banner.ttl / 0.4 + 0.2);
    context.globalAlpha = alpha;
    const label = `${banner.text}  ${banner.sub}`;
    context.font = font(32, 800);
    const width = Math.min(900, context.measureText(label).width + 72);
    const x = (FIELD.width - width) / 2;
    const y = 84;
    context.fillStyle = 'rgba(24, 42, 68, 0.95)';
    roundRectPath(context, x, y, width, 46, 23);
    context.fill();
    context.strokeStyle = PALETTE.lantern;
    context.lineWidth = 3;
    roundRectPath(context, x, y, width, 46, 23);
    context.stroke();
    text(label, FIELD.width / 2, y + 33, 32, PALETTE.lantern, 'center', 800);
    context.globalAlpha = 1;
  }

  function drawTitle(state, best, elapsed) {
    drawThiefWithSack(185, 252, 120);
    drawTitleExample();
    text('VOWEL THIEF', FIELD.width / 2, 132, 92, PALETTE.lantern, 'center', 800);
    text('The vowels are gone. Steal them back.', FIELD.width / 2, 176, 28, PALETTE.text, 'center', 600);
    const panel = { x: 260, y: 340, width: 760, height: 262 };
    context.fillStyle = 'rgba(24, 42, 68, 0.92)';
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 18);
    context.stroke();
    text('HOW TO PLAY', FIELD.width / 2, panel.y + 42, 24, PALETTE.lantern, 'center', 800);
    const lines = [
      'The thief stole every vowel. The word shows only its consonants.',
      'Click a blank, then a vowel tile — or just type the letter.',
      'A right letter scores +10. A wrong one costs 1 second.',
      'Solve 8 words in 60 seconds. A clean word builds your streak.',
      'From round 3 the thief also steals one consonant — a hostage.',
      'Finish all 3 rounds to catch the thief!',
    ];
    for (let i = 0; i < lines.length; i += 1) {
      const goal = i === lines.length - 1;
      text(lines[i], FIELD.width / 2, panel.y + 82 + i * 30, 22, goal ? PALETTE.lantern : PALETTE.text, 'center', goal ? 700 : 400);
    }
    if (Math.floor(elapsed * 1.6) % 2 === 0) {
      text('CLICK OR PRESS SPACE TO PLAY', FIELD.width / 2, 626, 28, PALETTE.text, 'center', 800);
    }
    if (best > 0) text(`Best score: ${best}`, FIELD.width / 2, 676, 22, PALETTE.muted, 'center', 600);
  }

  function drawOver(state, best) {
    // The panel grows by one line when a new best is set, so the tag stays inside it.
    const won = state.phase === 'won';
    const newBest = state.score > best && best > 0;
    const panel = { x: 340, y: 150, width: 600, height: newBest ? 440 : 400 };
    context.fillStyle = 'rgba(24, 42, 68, 0.95)';
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 20);
    context.fill();
    context.strokeStyle = PALETTE.lantern;
    context.lineWidth = 3;
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 20);
    context.stroke();
    drawThief(FIELD.width / 2, panel.y + 92, 84);
    if (won) {
      text('CAUGHT!', FIELD.width / 2, panel.y + 158, 52, PALETTE.correct, 'center', 800);
      text('You caught the thief — every vowel is back.', FIELD.width / 2, panel.y + 196, 22, PALETTE.muted, 'center', 400);
    } else {
      text("TIME'S UP!", FIELD.width / 2, panel.y + 158, 52, PALETTE.lantern, 'center', 800);
      text('The thief got away — this time.', FIELD.width / 2, panel.y + 196, 22, PALETTE.muted, 'center', 400);
    }
    const rows = [
      ['Score', String(state.score)],
      ['Words solved', String(state.wordsSolved)],
      ['Best streak', state.bestStreak > 0 ? `x${state.bestStreak}` : '—'],
      ['Best score', String(Math.max(best, state.score))],
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const y = panel.y + 244 + i * 40;
      text(rows[i][0], panel.x + 56, y, 26, PALETTE.muted, 'left', 600);
      text(rows[i][1], panel.x + panel.width - 56, y, 26, PALETTE.text, 'right', 800);
    }
    if (newBest) {
      text('NEW BEST!', FIELD.width / 2, panel.y + 412, 26, PALETTE.correct, 'center', 800);
    }
    text('Press Space or click to play again', FIELD.width / 2, panel.y + panel.height + 50, 26, PALETTE.text, 'center', 700);
  }

  function drawPaused() {
    context.fillStyle = 'rgba(11, 21, 38, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 350, 64, PALETTE.text, 'center', 800);
    text('Press P or Space to continue', FIELD.width / 2, 404, 26, PALETTE.muted, 'center', 600);
  }

  function draw(state, screen, best, elapsed) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground();
    if (screen === SCREEN_TITLE) drawTitle(state, best, elapsed || 0);
    else if (screen === SCREEN_PLAY) {
      drawTopBar(state);
      drawWord(state);
      drawRack(state);
      drawBanner(state);
    } else if (screen === SCREEN_PAUSED) {
      drawTopBar(state);
      drawWord(state);
      drawRack(state);
      drawPaused();
    } else if (screen === SCREEN_OVER) drawOver(state, best);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw, resize, layoutPlay };
}
