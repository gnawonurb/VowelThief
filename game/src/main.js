// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the word order. ?shot=start|play|feedback|end|timeout (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN, EVENT_WORD } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, layoutPlay, MUSIC_BTN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createMusic } from './music.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const music = createMusic();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 5, music.on);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Solve 8 words in 60 seconds.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Time's up. Score ${world.state.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Caught! Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions !== 0) music.start();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleTaps() {
    const taps = input.takeTaps();
    for (const tap of taps) {
      // The music button, bottom-right on every screen: it toggles what is actually
      // playing, so a tap while the music is blocked starts it (the tap is a gesture)
      // instead of flipping it straight off.
      if (
        tap.x >= MUSIC_BTN.x && tap.x <= MUSIC_BTN.x + MUSIC_BTN.size
        && tap.y >= MUSIC_BTN.y && tap.y <= MUSIC_BTN.y + MUSIC_BTN.size
      ) {
        music.toggle();
        continue;
      }
      music.start();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      const layout = layoutPlay(world.state);
      let hit = false;
      for (const slot of layout.cells) {
        if (tap.x >= slot.x && tap.x <= slot.x + slot.width && tap.y >= slot.y && tap.y <= slot.y + slot.height) {
          const cell = world.state.current.cells[slot.index];
          if (cell.filled !== null) world.removeLetter(slot.index);
          else world.selectBlank(slot.index);
          hit = true;
          break;
        }
      }
      if (hit) continue;
      for (const slot of layout.tiles) {
        if (tap.x >= slot.x && tap.x <= slot.x + slot.size && tap.y >= slot.y && tap.y <= slot.y + slot.size) {
          const tile = world.state.current.rack[slot.index];
          if (tile !== undefined && !tile.used) world.placeLetter(tile.letter);
          hit = true;
          break;
        }
      }
      if (hit) continue;
    }
  }

  function handleKeys() {
    const keys = input.takeKeys();
    for (const key of keys) {
      // M toggles the music on any screen: while it is blocked it starts it (the
      // keypress is a gesture), while it plays it stops it.
      if (key === 'M') {
        music.toggle();
        continue;
      }
      music.start();
      if (screen !== SCREEN_PLAY) continue;
      if (key === 'ArrowLeft') world.moveSelection(-1);
      else if (key === 'ArrowRight' || key === 'Tab') world.moveSelection(1);
      else if (key === 'Backspace') {
        const selected = world.state.current.selected;
        if (selected !== null) world.removeLetter(selected);
      } else if (key.length === 1) world.placeLetter(key);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const events = world.step(STEP);
    if (events & EVENT_WIN) winGame();
    else if (events & EVENT_OVER) endGame();
    else if (events & EVENT_WORD) {
      const state = world.state;
      announce(`Solved. Score ${state.score}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    elapsed += delta;
    handleActions();
    handleTaps();
    handleKeys();
    if (screen === SCREEN_PLAY) {
      accumulator += delta;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The button shows what is really playing, not just what was asked for: while
    // autoplay is blocked it stays muted until the first gesture lets it run.
    renderer.draw(world.state, screen, best, elapsed, music.playing);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Try to start the music as soon as the page opens: on a return visit (or a browser
  // that allows it) it sounds at once; on a first visit the context starts suspended
  // and the first click or keypress inside the game resumes it — browsers block
  // audible audio before any user gesture, so that is the earliest the music can
  // actually sound. Every handler below calls start() again, so the first gesture
  // is what lets it run.
  music.start();

  announce('Vowel Thief. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
