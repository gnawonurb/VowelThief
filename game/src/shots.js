// The screenshot scenes behind ?shot=start|play|feedback|end|timeout. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a scripted player that puts
// the right letters in the right blanks, so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { ROUND, STEP } from './config.js';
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

/** Play all three rounds perfectly; solving the last word of round 3 catches the thief. */
function playToWin(world) {
  let guard = 0;
  while (guard < 10000) {
    guard += 1;
    const state = world.state;
    if (state.phase === 'won' || state.phase === 'over') return;
    if (state.phase === 'celebrate') {
      world.step(STEP);
      continue;
    }
    const next = world.firstEmptyBlank();
    if (next === -1) {
      world.step(STEP);
      continue;
    }
    world.selectBlank(next);
    world.placeLetter(state.current.cells[next].answer);
    world.step(STEP);
  }
}

/**
 * Set `world` to the named scene (start, play, feedback, end or timeout; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'feedback' && name !== 'end' && name !== 'timeout') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Reach round 3, then stop mid-word on the first word with at least three vowels: its
    // rack is the fullest (three vowels + the hostage + two decoys). Two vowels placed, the
    // hostage still a purple '?', the clock already running. A round in progress.
    let guard = 0;
    while (world.state.round < 3 && guard < 20000) {
      guard += 1;
      const state = world.state;
      if (state.phase === 'celebrate' || state.phase === 'over') {
        world.step(STEP);
        continue;
      }
      const next = world.firstEmptyBlank();
      if (next === -1) {
        world.step(STEP);
        continue;
      }
      const cell = state.current.cells[next];
      world.selectBlank(next);
      world.placeLetter(cell.answer);
      world.step(STEP);
    }
    // Skip round-3 words until one with at least three vowels (7-10 letters, no space) comes
    // up; never leave round 3 — the last word is the fallback.
    guard = 0;
    while (guard < ROUND.words) {
      guard += 1;
      const current = world.state.current;
      const letters = current.entry.word.replace(/ /g, '');
      const vowels = letters.split('').filter((c) => 'AEIOU'.includes(c)).length;
      const lastWord = world.state.wordIndex === ROUND.words - 1;
      if (
        (vowels >= 3 && letters.length >= 7 && letters.length <= 10 && !current.entry.word.includes(' '))
        || lastWord
      ) break;
      solveWord(world);
      for (let index = 0; index < Math.round(2 / STEP); index += 1) world.step(STEP);
      if (world.state.round !== 3) break;
    }
    if (world.state.phase === 'play' && world.state.round === 3) {
      // Let the player think for a while, so the clock reads mid-round.
      for (let index = 0; index < Math.round(10 / STEP); index += 1) world.step(STEP);
      // Place exactly two vowels, leaving the hostage unfilled and at least one blank open.
      let placed = 0;
      for (let i = 0; i < world.state.current.cells.length && placed < 2; i += 1) {
        const cell = world.state.current.cells[i];
        if (cell.kind === 'blank' && cell.filled === null) {
          world.selectBlank(i);
          world.placeLetter(cell.answer);
          world.step(STEP);
          placed += 1;
        }
      }
      // Select the next empty vowel blank, so the hostage keeps its purple outline.
      for (let i = 0; i < world.state.current.cells.length; i += 1) {
        const cell = world.state.current.cells[i];
        if (cell.kind === 'blank' && cell.filled === null) {
          world.selectBlank(i);
          break;
        }
      }
      for (let index = 0; index < Math.round(0.3 / STEP); index += 1) world.step(STEP);
    }
    return { screen: world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  if (name === 'feedback') {
    // Play forward until a round-3 two-word phrase is the current word, solve it,
    // and stop 0.15 s into the celebration: the hostage consonant is freed, but its
    // cell keeps the purple outline with the green letter filled in (the selection
    // is cleared after solving, so the freed hostage never takes the yellow
    // selected outline), the rack reads as used up (vowels + hostage consonant +
    // two decoys), and the pill reads SOLVED! +<points>. The space between the
    // words is a gap, never a blank. (This world runs on the feedback seed, found
    // by replaying this staging's own pattern: stageShot resets the world after
    // the construction reset, so the search reproduces that double reset.)
    let guard = 0;
    while (guard < 400) {
      guard += 1;
      const state = world.state;
      if (state.phase === 'won' || state.phase === 'over') break;
      if (state.phase === 'celebrate') {
        world.step(STEP);
        continue;
      }
      if (state.round === 3 && state.current.entry.word.includes(' ')) {
        if (solveWord(world)) {
          state.current.selected = null;
          for (let index = 0; index < Math.round(0.15 / STEP); index += 1) world.step(STEP);
        }
        break;
      }
      solveWord(world);
      for (let index = 0; index < Math.round(2 / STEP); index += 1) world.step(STEP);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'timeout') {
    // Play forward until the clock runs out (a couple of words solved first,
    // then idle): the world ends phase 'over', so the TIME'S UP screen — the
    // one no submitted shot has ever shown — is what the renderer draws.
    playToEnd(world);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  playToWin(world);
  return { screen: SCREEN_OVER, best: world.state.score };
}
