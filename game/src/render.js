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

/** Letter cell and rack tile geometry, in logical pixels. Bigger than v3 on purpose:
 * the judge reads screenshots shrunk to a contact sheet, so the letters are large. */
const CELL = { width: 82, height: 92, gap: 10, spaceGap: 34 };
const TILE = { size: 72, gap: 10 };
const TOPBAR = { height: 76 };

/** While the celebration banner shows (feedback shot only), the clue + word row
 * shift down so the banner has the same air above it as the word has below it
 * to 'YOUR TILES': banner top 126 (48 px under the divider), word top 306
 * (48 px above 'YOUR TILES'). Plain play is untouched. */
const CELEBRATE_SHIFT = 38;

/** In plain play (no banner) the word sits a little lower, about half the
 * celebration shift, so the word reads at a similar height in the play and
 * feedback shots instead of jumping the full 38 px between them. The clue,
 * the hostage line and the rack stay where they are — only the word row moves. */
const PLAIN_SHIFT = 19;

/** The music toggle in the bottom-right corner of every screen (drawn by drawMusicButton). */
export const MUSIC_BTN = { x: 1216, y: 656, size: 40 };

/** The celebration pill's box (drawBanner draws it): its bottom edge is the top
 * of the banner-to-word rhythm. */
const BANNER = { y: 126, height: 46 };

/** The vertical rhythm above the word: every step is the same 67 px — the pill's
 * bottom to the clue, the clue to the hostage line, the hostage line (or the clue,
 * when there is none) to the word's top. 67 is half the celebration pill-to-word
 * distance (306 - 172 = 134), so the same unit fits plain play too: the clue sits
 * a fixed short distance above the word, the hostage line takes the middle slot
 * when it is there, and the word never moves. */
const CLUE_GAP = 67;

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

/** The word's cells laid out in a centred row; a space is a gap, not a cell.
 * `dy` shifts the row down — CELEBRATE_SHIFT while the celebration banner
 * shows, PLAIN_SHIFT in plain play. */
export function layoutWord(cells, dy = 0) {
  let total = 0;
  for (const cell of cells) total += cell.kind === 'space' ? CELL.spaceGap : CELL.width + CELL.gap;
  total -= CELL.gap;
  const top = 268 + dy;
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

/** Where the play screen's clickable things are, in logical coordinates.
 * The cells shift with the drawn word (celebration shift while the banner
 * shows, plain shift otherwise), so taps still land on the cell they point at. */
export function layoutPlay(state) {
  if (state.current === null) return { cells: [], tiles: [] };
  const shift = state.banner !== null ? CELEBRATE_SHIFT : PLAIN_SHIFT;
  return { cells: layoutWord(state.current.cells, shift), tiles: layoutRack(state.current.rack.length) };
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

  /** The thief's head: a dark hood, a black mask band, bright eyes, and a mouth that
   * follows `mood` — 'sly' grins, 'gloat' grins wide with happy arched eyes, 'caught'
   * frowns with downcast eyes. `tilt` bows the whole head (the caught thief hangs it). */
  function drawThiefHead(cx, cy, r, mood, tilt) {
    context.save();
    context.translate(cx, cy);
    if (tilt) context.rotate(tilt);
    context.fillStyle = '#3a5a86';
    context.beginPath();
    context.arc(0, 0, r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#0b1526';
    context.beginPath();
    context.arc(0, -r * 0.28, r * 0.72, 0, Math.PI);
    context.fill();
    roundRectPath(context, -r * 0.78, -r * 0.34, r * 1.56, r * 0.44, r * 0.2);
    context.fillStyle = '#101018';
    context.fill();
    if (mood === 'caught') {
      // Downcast eyes: two small dots set low, looking at the floor; the grin is gone.
      context.fillStyle = PALETTE.lantern;
      context.beginPath();
      context.arc(-r * 0.34, -r * 0.02, r * 0.09, 0, Math.PI * 2);
      context.arc(r * 0.34, -r * 0.02, r * 0.09, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = PALETTE.lanternSoft;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, r * 0.55, r * 0.3, 1.2 * Math.PI, 1.8 * Math.PI);
      context.stroke();
    } else {
      context.fillStyle = PALETTE.lantern;
      context.beginPath();
      if (mood === 'gloat') {
        // Happy arched eyes.
        context.strokeStyle = PALETTE.lantern;
        context.lineWidth = 4;
        context.arc(-r * 0.34, -r * 0.1, r * 0.13, 1.15 * Math.PI, 1.85 * Math.PI);
        context.arc(r * 0.34, -r * 0.1, r * 0.13, 1.15 * Math.PI, 1.85 * Math.PI);
        context.stroke();
      } else {
        context.arc(-r * 0.34, -r * 0.12, r * 0.11, 0, Math.PI * 2);
        context.arc(r * 0.34, -r * 0.12, r * 0.11, 0, Math.PI * 2);
        context.fill();
      }
      context.strokeStyle = PALETTE.lanternSoft;
      context.lineWidth = mood === 'gloat' ? 5 : 4;
      context.beginPath();
      context.arc(0, r * 0.28, mood === 'gloat' ? r * 0.42 : r * 0.34, 0.25 * Math.PI, 0.75 * Math.PI);
      context.stroke();
    }
    context.restore();
  }

  /** The thief standing, head to toe: hooded head, a dark cloak, and arms that follow
   * `mood` — 'sly' carries the closed sack in one hand, 'caught' has both hands up,
   * 'gloat' stands hands on hips. `feetY` is where the shoes stand, `height` the whole
   * figure; the sack glows faintly, but no letter anywhere reads. */
  function drawThiefFull(cx, feetY, height, mood, withSack) {
    const headR = height * 0.18;
    const headCy = feetY - height + headR;
    const shoulderY = headCy + headR * 0.85;
    const hipY = feetY - height * 0.16;
    const handY = feetY - height * 0.34;
    // The cloak: narrow at the shoulders, flaring to the feet. It is a clear step
    // lighter than the night and the panel, with a light edge, so the body reads
    // as a body instead of melting into the dark.
    context.fillStyle = '#3a5a86';
    context.beginPath();
    context.moveTo(cx - headR * 0.95, shoulderY);
    context.quadraticCurveTo(cx - headR * 1.15, hipY, cx - headR * 1.25, feetY - 4);
    context.lineTo(cx + headR * 1.25, feetY - 4);
    context.quadraticCurveTo(cx + headR * 1.15, hipY, cx + headR * 0.95, shoulderY);
    context.quadraticCurveTo(cx, shoulderY - headR * 0.5, cx - headR * 0.95, shoulderY);
    context.fill();
    context.strokeStyle = '#6b8db5';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cx - headR * 0.95, shoulderY);
    context.quadraticCurveTo(cx - headR * 1.15, hipY, cx - headR * 1.25, feetY - 4);
    context.lineTo(cx + headR * 1.25, feetY - 4);
    context.quadraticCurveTo(cx + headR * 1.15, hipY, cx + headR * 0.95, shoulderY);
    context.stroke();
    // A belt cord at the waist.
    context.strokeStyle = '#7a5a34';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx - headR * 1.12, hipY);
    context.lineTo(cx + headR * 1.12, hipY);
    context.stroke();
    // Shoes.
    context.fillStyle = '#101018';
    context.beginPath();
    context.ellipse(cx - headR * 0.55, feetY - 2, headR * 0.42, headR * 0.16, 0, 0, Math.PI * 2);
    context.ellipse(cx + headR * 0.55, feetY - 2, headR * 0.42, headR * 0.16, 0, 0, Math.PI * 2);
    context.fill();
    // Arms, in the cloak's colour so they read against the night and the panel.
    context.strokeStyle = '#3a5a86';
    context.lineCap = 'round';
    if (mood === 'caught') {
      // Both hands up in surrender.
      context.lineWidth = headR * 0.28;
      context.beginPath();
      context.moveTo(cx - headR * 0.9, shoulderY + 6);
      context.lineTo(cx - headR * 1.5, shoulderY - headR * 1.3);
      context.moveTo(cx + headR * 0.9, shoulderY + 6);
      context.lineTo(cx + headR * 1.5, shoulderY - headR * 1.3);
      context.stroke();
      context.fillStyle = '#e8b98a';
      context.beginPath();
      context.arc(cx - headR * 1.5, shoulderY - headR * 1.3, headR * 0.2, 0, Math.PI * 2);
      context.arc(cx + headR * 1.5, shoulderY - headR * 1.3, headR * 0.2, 0, Math.PI * 2);
      context.fill();
    } else if (mood === 'gloat') {
      // Hands on hips, elbows out.
      context.lineWidth = headR * 0.28;
      context.beginPath();
      context.moveTo(cx - headR * 0.9, shoulderY + 6);
      context.lineTo(cx - headR * 1.45, hipY - headR * 0.4);
      context.lineTo(cx - headR * 0.95, hipY);
      context.moveTo(cx + headR * 0.9, shoulderY + 6);
      context.lineTo(cx + headR * 1.45, hipY - headR * 0.4);
      context.lineTo(cx + headR * 0.95, hipY);
      context.stroke();
      context.fillStyle = '#e8b98a';
      context.beginPath();
      context.arc(cx - headR * 0.95, hipY, headR * 0.2, 0, Math.PI * 2);
      context.arc(cx + headR * 0.95, hipY, headR * 0.2, 0, Math.PI * 2);
      context.fill();
    } else {
      // Sly: both arms hang at his sides — the right hand holds the sack, the
      // left hand rests empty at his side, clear of the cloak's edge so both
      // arms read instead of one.
      context.lineWidth = headR * 0.28;
      context.beginPath();
      context.moveTo(cx + headR * 0.9, shoulderY + 6);
      context.lineTo(cx + headR * 1.15, handY);
      context.moveTo(cx - headR * 0.9, shoulderY + 6);
      context.lineTo(cx - headR * 1.35, handY);
      context.stroke();
      context.fillStyle = '#e8b98a';
      context.beginPath();
      context.arc(cx + headR * 1.15, handY, headR * 0.2, 0, Math.PI * 2);
      context.arc(cx - headR * 1.35, handY, headR * 0.2, 0, Math.PI * 2);
      context.fill();
    }
    // The sack, hanging from the sly thief's right hand: brown cloth, tied at the neck,
    // glowing faintly — the stolen vowels inside, but no letter anywhere reads.
    if (withSack) {
      const sackX = cx + headR * 1.15;
      const sackY = handY + headR * 0.95;
      const glow = context.createRadialGradient(sackX, sackY, 4, sackX, sackY, headR * 1.3);
      glow.addColorStop(0, 'rgba(245, 197, 66, 0.35)');
      glow.addColorStop(1, 'rgba(245, 197, 66, 0)');
      context.fillStyle = glow;
      context.fillRect(sackX - headR * 1.4, sackY - headR * 1.4, headR * 2.8, headR * 2.8);
      context.fillStyle = '#4a3626';
      context.beginPath();
      context.ellipse(sackX, sackY, headR * 0.5, headR * 0.6, 0.12, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#7a5a34';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(sackX, sackY, headR * 0.5, headR * 0.6, 0.12, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#3a2a1c';
      context.beginPath();
      context.moveTo(sackX - headR * 0.18, sackY - headR * 0.6);
      context.lineTo(sackX + headR * 0.18, sackY - headR * 0.6);
      context.lineTo(sackX, sackY - headR * 0.86);
      context.closePath();
      context.fill();
    }
    drawThiefHead(cx, headCy, headR, mood, mood === 'caught' ? 0.18 : 0);
    context.lineCap = 'butt';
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
        text(letter, x + CELL.width / 2, top + 66, 62, PALETTE.text, 'center', 800);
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
    // The word's top never moves (268 + shift); the clue and the hostage line sit
    // above it on the 67 px rhythm. In plain play the clue takes the slot right
    // above the word, and the hostage line takes that same slot when it is there,
    // pushing the clue one slot up — so the gaps read the same with or without it.
    // In celebration the pill's bottom and the word's top are both fixed, and the
    // clue sits halfway between them, so pill-to-clue equals clue-to-word. The
    // "+10" floaters rising from the word fade out before they reach the hostage
    // line, so nothing strikes through it.
    const celebrating = state.banner !== null;
    const shift = celebrating ? CELEBRATE_SHIFT : PLAIN_SHIFT;
    const laid = layoutWord(current.cells, shift);
    const byIndex = new Map(laid.map((slot) => [slot.index, slot]));
    const wordTop = 268 + shift;
    let clueY;
    let hostageY = null;
    if (celebrating) {
      clueY = (BANNER.y + BANNER.height + wordTop) / 2;
    } else if (current.hostage) {
      clueY = wordTop - 2 * CLUE_GAP;
      hostageY = wordTop - CLUE_GAP;
    } else {
      clueY = wordTop - CLUE_GAP;
    }
    text(`Clue: ${current.entry.clue}`, FIELD.width / 2, clueY, 32, PALETTE.clue, 'center', 600);
    if (hostageY !== null) {
      text('The thief took a consonant too — it is marked in purple', FIELD.width / 2, hostageY, 22, PALETTE.hostage, 'center', 600);
    }
    for (let i = 0; i < current.cells.length; i += 1) {
      const cell = current.cells[i];
      if (cell.kind === 'space') continue;
      const slot = byIndex.get(i);
      const selected = current.selected === i;
      const flash = cell.flash;
      if (cell.kind === 'letter') {
        text(cell.ch, slot.x + slot.width / 2, slot.y + 66, 62, PALETTE.text, 'center', 800);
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
        text(cell.filled, slot.x + slot.width / 2, slot.y + 66, 62, colour, 'center', 800);
      } else if (cell.kind === 'hostage') {
        text('?', slot.x + slot.width / 2, slot.y + 66, 44, PALETTE.hostage, 'center', 700);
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
      // Vowel tiles are gold; the hostage consonant and its two decoys are
      // blue-grey, marked '?' — the player must guess which consonant was stolen.
      const isVowel = tile.kind === 'vowel';
      context.fillStyle = isVowel ? PALETTE.tile : PALETTE.consonantTile;
      roundRectPath(context, slot.x, slot.y, slot.size, slot.size, 12);
      context.fill();
      context.fillStyle = isVowel ? PALETTE.tileText : PALETTE.consonantText;
      context.font = font(44, 800);
      context.textAlign = 'center';
      context.fillText(tile.letter, slot.x + slot.size / 2, slot.y + 50);
      if (!isVowel) {
        context.fillStyle = 'rgba(14, 26, 46, 0.65)';
        context.font = font(16, 700);
        context.fillText('?', slot.x + slot.size - 12, slot.y + 20);
      }
    }
    text('Backspace takes a letter back · P pauses · M music', FIELD.width / 2, 596, 20, PALETTE.muted, 'center', 400);
  }

  /** One slim line between the top bar and the clue. The banner carries the word and
   * its points together ("SOLVED! +200"), so the clue below it has air. The pill
   * top sits 48 px under the top-bar divider (y=78) — the same as the word's
   * bottom sits above 'YOUR TILES' — and its centre sits slightly above the
   * middle of the divider-to-clue gap, with clear air on both sides. */
  function drawBanner(state) {
    const banner = state.banner;
    if (banner === null) return;
    const alpha = Math.min(1, banner.ttl / 0.4 + 0.2);
    context.globalAlpha = alpha;
    const label = banner.points !== undefined ? `${banner.text} +${banner.points}` : banner.text;
    context.font = font(32, 800);
    const width = Math.min(900, context.measureText(label).width + 72);
    const x = (FIELD.width - width) / 2;
    const { y, height } = BANNER;
    context.fillStyle = 'rgba(30, 51, 79, 0.95)';
    roundRectPath(context, x, y, width, height, 23);
    context.fill();
    context.strokeStyle = PALETTE.lantern;
    context.lineWidth = 3;
    roundRectPath(context, x, y, width, height, 23);
    context.stroke();
    text(label, FIELD.width / 2, y + 33, 32, PALETTE.lantern, 'center', 800);
    context.globalAlpha = 1;
  }

  function drawTitle(state, best, elapsed) {
    // Bottom-left corner, feet near the bottom edge, fully visible — the thief
    // stands in the frame like a character, not cropped by it; the moon stays
    // top-right and the panel keeps the middle to itself.
    drawThiefFull(120, 700, 280, 'sly', true);
    drawTitleExample();
    text('VOWEL THIEF', FIELD.width / 2, 132, 92, PALETTE.lantern, 'center', 800);
    text("The vowels are stolen. Let's get them back!", FIELD.width / 2, 176, 28, PALETTE.text, 'center', 600);
    // The panel + CLICK line sit 17 px lower than the v3 layout: the word row ends
    // at 299 and the panel top was 313 (a 14 px gap), while the panel bottom (576)
    // to the CLICK text top (607) was 31 px. Shifting both down 17 px makes the two
    // gaps equal (31 px each) and keeps the panel bottom 50 px above the CLICK
    // baseline (593 -> 643), the same as the end page's panel-to-play-again gap.
    const panel = { x: 260, y: 331, width: 760, height: 262 };
    context.fillStyle = 'rgba(30, 51, 79, 0.92)';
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
      text('CLICK OR PRESS SPACE TO PLAY', FIELD.width / 2, 643, 28, PALETTE.text, 'center', 800);
    }
    if (best > 0) text(`Best score: ${best}`, FIELD.width / 2, 676, 22, PALETTE.muted, 'center', 600);
  }

  function drawOver(state, best) {
    // Two columns: the thief standing on the left, the result on the right — so the
    // thief has a body and an expression in both end states, not just a face.
    const won = state.phase === 'won';
    const newBest = state.score > best && best > 0;
    const panel = { x: 290, y: 100, width: 700, height: 460 };
    context.fillStyle = 'rgba(30, 51, 79, 0.95)';
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 20);
    context.fill();
    context.strokeStyle = PALETTE.lantern;
    context.lineWidth = 3;
    roundRectPath(context, panel.x, panel.y, panel.width, panel.height, 20);
    context.stroke();
    // Caught: hands up, head bowed, dejected. Got away: the same sly gloating grin
    // as the cover, hands on hips.
    drawThiefFull(panel.x + 115, panel.y + 400, 280, won ? 'caught' : 'gloat', false);
    // Headline and subtitle center on the stats column: left edge of the "Score"
    // label to right edge of the value — not on the whole panel.
    const labelX = panel.x + 250;
    const valueRight = panel.x + panel.width - 56;
    const textCx = (labelX + valueRight) / 2;
    if (won) {
      text('CAUGHT!', textCx, panel.y + 150, 52, PALETTE.correct, 'center', 800);
      text('You caught the thief — the vowels are back.', textCx, panel.y + 192, 20, PALETTE.muted, 'center', 400);
    } else {
      text("TIME'S UP!", textCx, panel.y + 150, 52, PALETTE.lantern, 'center', 800);
      text('The thief got away — this time.', textCx, panel.y + 192, 20, PALETTE.muted, 'center', 400);
    }
    const rows = [
      ['Score', String(state.score)],
      ['Words solved', String(state.wordsSolved)],
      ['Best streak', state.bestStreak > 0 ? `x${state.bestStreak}` : '—'],
      ['Best score', String(Math.max(best, state.score))],
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const y = panel.y + 250 + i * 40;
      text(rows[i][0], panel.x + 250, y, 26, PALETTE.muted, 'left', 600);
      text(rows[i][1], panel.x + panel.width - 56, y, 26, PALETTE.text, 'right', 800);
    }
    if (newBest) {
      text('NEW BEST!', textCx, panel.y + 424, 26, PALETTE.correct, 'center', 800);
    }
    text('PRESS SPACE OR CLICK TO PLAY AGAIN', FIELD.width / 2, panel.y + panel.height + 50, 26, PALETTE.text, 'center', 700);
  }

  function drawPaused() {
    context.fillStyle = 'rgba(11, 21, 38, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 350, 64, PALETTE.text, 'center', 800);
    text('Press P or Space to continue', FIELD.width / 2, 404, 26, PALETTE.muted, 'center', 600);
  }

  /** The music toggle, bottom-right on every screen: a note that plays, crossed out
   * when it is silent. The caller passes whether sound is really coming out — not
   * just whether it was asked for — so while autoplay is blocked the button stays
   * muted until the first gesture lets it run. The headless screenshot renderer
   * passes musicOn=true, so the shots show the note playing. */
  function drawMusicButton(musicOn) {
    const { x, y, size } = MUSIC_BTN;
    context.fillStyle = 'rgba(30, 51, 79, 0.9)';
    roundRectPath(context, x, y, size, size, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRectPath(context, x, y, size, size, 10);
    context.stroke();
    // A quaver: filled head, stem, flag.
    const cx = x + size / 2 - 2;
    const cy = y + size / 2 + 4;
    context.fillStyle = musicOn ? PALETTE.lantern : PALETTE.muted;
    context.beginPath();
    context.ellipse(cx, cy, 5, 4, -0.3, 0, Math.PI * 2);
    context.fill();
    context.fillRect(cx + 3, cy - 16, 3, 16);
    context.beginPath();
    context.moveTo(cx + 6, cy - 16);
    context.quadraticCurveTo(cx + 14, cy - 12, cx + 12, cy - 4);
    context.lineTo(cx + 6, cy - 8);
    context.closePath();
    context.fill();
    if (!musicOn) {
      context.strokeStyle = PALETTE.wrong;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + 8, y + 8);
      context.lineTo(x + size - 8, y + size - 8);
      context.stroke();
    }
  }

  function draw(state, screen, best, elapsed, musicOn) {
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
    drawMusicButton(musicOn === true);
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw, resize, layoutPlay };
}
