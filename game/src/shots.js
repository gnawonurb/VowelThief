// The screenshot scenes behind ?shot=start|play|feedback|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a scripted player that puts
// the right letters in the right blanks, so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const END_LIMIT_SECONDS = 600;

/** Place the correct letter in every empty blank of the current word, one step apart. */
function solveWord(world) {
  const state = world.state;
  let guard = 0;
  while (guard < 40) {
    guard += 1;
    const next = world.firstEmptyBlank();
    if (next === -1) return true;
    const cell = state.current.cells[next];
    world.selectBlank(next);
    world.placeLetter(cell.answer);
    world.step(STEP);
    if (state.phase !== 'play') return state.phase === 'celebrate';
  }
  return false;
}

/** Play `seconds` of the game with the scripted player solving words as they come. */
function playFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const state = world.state;
    if (state.phase === 'over') break;
    if (state.phase === 'celebrate') {
      world.step(STEP);
      continue;
    }
    const next = world.firstEmptyBlank();
    if (next !== -1) {
      const cell = state.current.cells[next];
      world.selectBlank(next);
      world.placeLetter(cell.answer);
    }
    world.step(STEP);
  }
}

/** Play until the clock runs out, solving a couple of words first, then idling. */
function playToEnd(world) {
  solveWord(world);
  // Let the celebration pass and the next word load.
  for (let index = 0; index < Math.round(2 / STEP); index += 1) world.step(STEP);
  solveWord(world);
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.step(STEP) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, feedback or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'feedback' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Play a while, then stop mid-word: two letters placed, the rest of the rack still full,
    // the clock and the score already moving. A round in progress, not a celebration.
    playFor(world, 20);
    let guard = 0;
    while (world.state.phase === 'celebrate' && guard < 200) {
      world.step(STEP);
      guard += 1;
    }
    if (world.state.phase === 'play') {
      const blanks = world.state.current.cells.filter(
        (cell) => (cell.kind === 'blank' || cell.kind === 'hostage') && cell.filled === null,
      ).length;
      const toPlace = Math.max(0, Math.min(2, blanks - 1));
      for (let n = 0; n < toPlace; n += 1) {
        const next = world.firstEmptyBlank();
        if (next === -1) break;
        const cell = world.state.current.cells[next];
        world.selectBlank(next);
        world.placeLetter(cell.answer);
        world.step(STEP);
      }
      for (let index = 0; index < Math.round(0.3 / STEP); index += 1) world.step(STEP);
    }
    return { screen: world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'feedback') {
    // Solve three words and stop early in the third word's celebration: OCEAN's three vowels
    // all still carry their green flash, the streak is showing, and the rack reads as used up.
    for (let word = 0; word < 3; word += 1) {
      solveWord(world);
      const wait = word === 2 ? 0.15 : 2;
      for (let index = 0; index < Math.round(wait / STEP); index += 1) world.step(STEP);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  playToEnd(world);
  return { screen: SCREEN_OVER, best: world.state.score };
}
