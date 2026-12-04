// The game's rules and state, with no drawing and no browser in it: the thief's stolen vowels,
// the rack of tiles, the clock, the score and the streak. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import { CELEBRATE_SECONDS, HOSTAGE_ROUND, POINTS, ROUND, ROUNDS_TOTAL, STREAK_BONUS_CAP, VOWELS, WRONG_COST } from './config.js';
import { shuffled } from './random.js';
import { tierWords } from './wordlist.js';

export const EVENT_PLACE_OK = 1;
export const EVENT_PLACE_BAD = 2;
export const EVENT_WORD = 4;
export const EVENT_ROUND = 8;
export const EVENT_OVER = 16;
/** The last word of the last round was solved: the thief is caught, the game is won. */
export const EVENT_WIN = 32;

/** A consonant the thief could steal as a hostage: never a vowel, never a letter in the word —
 * and never M or P. M toggles the music and P pauses the game, so an M or P tile in the rack
 * could never be typed into place: the keypress would hit the hotkey instead. Neither letter
 * ever appears as a rack tile at all. */
const CONSONANTS = 'BCDFGHJKLNQRSTVWXYZ'.split('');

function isVowel(letter) {
  return VOWELS.indexOf(letter) !== -1;
}

/** The vowels of `word`, in order, spaces skipped. */
function vowelsOf(word) {
  const found = [];
  for (const letter of word) if (isVowel(letter)) found.push(letter);
  return found;
}

/** The consonant positions of `word`, as indexes into the word. */
function consonantSpots(word) {
  const spots = [];
  for (let i = 0; i < word.length; i += 1) {
    const letter = word[i];
    if (letter !== ' ' && !isVowel(letter)) spots.push(i);
  }
  return spots;
}

export function createWorld(random) {
  const usedWords = new Set();
  const state = {
    score: 0,
    streak: 0,
    bestStreak: 0,
    wordsSolved: 0,
    round: 1,
    wordIndex: 0,
    timeLeft: ROUND.seconds,
    phase: 'play',
    celebrate: 0,
    deck: [],
    current: null,
    banner: null,
    floaters: [],
  };

  /** Eight fresh words for `round`: tier 1 first, then tier 2, then a tier 2/3 mix. */
  function buildDeck(round) {
    let pool;
    if (round === 1) pool = tierWords(1);
    else if (round === 2) pool = tierWords(2);
    else pool = tierWords(2).concat(tierWords(3));
    let fresh = pool.filter((entry) => !usedWords.has(entry.word));
    if (fresh.length < ROUND.words) {
      usedWords.clear();
      fresh = pool.slice();
    }
    const deck = shuffled(random, fresh).slice(0, ROUND.words);
    for (const entry of deck) usedWords.add(entry.word);
    return deck;
  }

  /** The rack for a word: exactly its stolen vowels, shuffled, plus the hostage set when armed. */
  function buildRack(entry, hostage) {
    const tiles = vowelsOf(entry.word).map((letter) => ({ letter, kind: 'vowel', used: false }));
    if (hostage !== null) {
      const inWord = new Set(entry.word.replace(/ /g, '').split(''));
      const decoys = shuffled(
        random,
        CONSONANTS.filter((letter) => !inWord.has(letter)),
      ).slice(0, 2);
      tiles.push({ letter: hostage.letter, kind: 'consonant', used: false });
      for (const letter of decoys) tiles.push({ letter, kind: 'consonant', used: false });
    }
    return shuffled(random, tiles);
  }

  /** Set up `deck[wordIndex]` as the current word, with its blanks and its rack. */
  function loadWord(index) {
    const entry = state.deck[index];
    const hostage = state.round >= HOSTAGE_ROUND ? pickHostage(entry.word) : null;
    const cells = [];
    for (let i = 0; i < entry.word.length; i += 1) {
      const letter = entry.word[i];
      if (letter === ' ') cells.push({ kind: 'space', ch: ' ', filled: null, flash: null });
      else if (hostage !== null && i === hostage.index) {
        cells.push({ kind: 'hostage', ch: null, answer: letter, filled: null, flash: null });
      } else if (isVowel(letter)) {
        cells.push({ kind: 'blank', ch: null, answer: letter, filled: null, flash: null });
      } else {
        cells.push({ kind: 'letter', ch: letter, filled: null, flash: null });
      }
    }
    const firstBlank = cells.findIndex((cell) => cell.kind === 'blank' || cell.kind === 'hostage');
    state.current = {
      entry,
      cells,
      rack: buildRack(entry, hostage),
      selected: firstBlank,
      mistakes: 0,
      hostage: hostage !== null,
    };
  }

  /** One consonant spot to steal as a hostage, or null when the word has none. */
  function pickHostage(word) {
    const spots = consonantSpots(word);
    if (spots.length === 0) return null;
    const index = spots[Math.floor(random() * spots.length)];
    return { index, letter: word[index] };
  }

  function startRound(round) {
    state.round = round;
    state.wordIndex = 0;
    state.timeLeft = ROUND.seconds;
    state.phase = 'play';
    state.celebrate = 0;
    state.banner = null;
    state.deck = buildDeck(round);
    loadWord(0);
  }

  function reset() {
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.wordsSolved = 0;
    state.phase = 'play';
    state.celebrate = 0;
    state.banner = null;
    state.floaters = [];
    usedWords.clear();
    startRound(1);
  }

  /** The first empty blank or hostage cell, or -1 when the word is full. */
  function firstEmptyBlank() {
    const { cells } = state.current;
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      if ((cell.kind === 'blank' || cell.kind === 'hostage') && cell.filled === null) return i;
    }
    return -1;
  }

  /** The next empty blank after `from` (wrapping), or -1 when the word is full. */
  function nextEmptyBlank(from) {
    const { cells } = state.current;
    for (let step = 1; step <= cells.length; step += 1) {
      const i = (from + step) % cells.length;
      const cell = cells[i];
      if ((cell.kind === 'blank' || cell.kind === 'hostage') && cell.filled === null) return i;
    }
    return -1;
  }

  function addFloater(cellIndex, text, kind) {
    state.floaters.push({ cellIndex, text, kind, ttl: 0.9 });
  }

  function finishWord() {
    const current = state.current;
    state.wordsSolved += 1;
    let points = POINTS.word;
    if (current.mistakes === 0) {
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
      points += POINTS.streak * Math.min(state.streak, STREAK_BONUS_CAP);
    } else {
      state.streak = 0;
    }
    state.score += points;
    const last = state.wordIndex === ROUND.words - 1;
    const finalRound = state.round >= ROUNDS_TOTAL;
    const bonus = last ? POINTS.timeBonus * Math.ceil(state.timeLeft) : 0;
    state.score += bonus;
    state.banner = {
      text: last ? (finalRound ? 'CAUGHT!' : 'ROUND CLEAR!') : 'SOLVED!',
      sub: bonus > 0 ? `+${points}  ·  time bonus +${bonus}` : `+${points}`,
      points,
      ttl: CELEBRATE_SECONDS,
    };
    state.phase = 'celebrate';
    state.celebrate = CELEBRATE_SECONDS;
    return EVENT_WORD | (last ? EVENT_ROUND : 0);
  }

  function selectBlank(index) {
    const { cells } = state.current;
    if (index < 0 || index >= cells.length) return;
    const cell = cells[index];
    if (cell.kind === 'blank' || cell.kind === 'hostage') state.current.selected = index;
  }

  function moveSelection(step) {
    const { cells, selected } = state.current;
    const from = selected === null ? -1 : selected;
    for (let n = 1; n <= cells.length; n += 1) {
      const i = (from + step * n + cells.length * 2) % cells.length;
      const cell = cells[i];
      if (cell.kind === 'blank' || cell.kind === 'hostage') {
        state.current.selected = i;
        return;
      }
    }
  }

  function placeLetter(letter) {
    if (state.phase !== 'play' || state.current === null) return 0;
    const current = state.current;
    let target = current.selected;
    const selectedCell = target === null ? null : current.cells[target];
    if (selectedCell === null || (selectedCell.kind !== 'blank' && selectedCell.kind !== 'hostage') || selectedCell.filled !== null) {
      target = firstEmptyBlank();
      if (target === -1) return 0;
      current.selected = target;
    }
    const cell = current.cells[target];
    const tile = current.rack.find((t) => !t.used && t.letter === letter);
    if (tile === undefined) return 0;
    if (letter === cell.answer) {
      tile.used = true;
      cell.filled = letter;
      cell.flash = { kind: 'ok', ttl: 0.5 };
      state.score += POINTS.letter;
      addFloater(target, `+${POINTS.letter}`, 'ok');
      const next = firstEmptyBlank();
      if (next === -1) return finishWord();
      current.selected = next;
      return EVENT_PLACE_OK;
    }
    cell.flash = { kind: 'bad', ttl: 0.5 };
    state.timeLeft = Math.max(0, state.timeLeft - WRONG_COST);
    current.mistakes += 1;
    addFloater(target, `-${WRONG_COST}s`, 'bad');
    if (state.timeLeft <= 0) {
      state.phase = 'over';
      return EVENT_PLACE_BAD | EVENT_OVER;
    }
    return EVENT_PLACE_BAD;
  }

  function removeLetter(index) {
    if (state.phase !== 'play' || state.current === null) return;
    const current = state.current;
    if (index < 0 || index >= current.cells.length) return;
    const cell = current.cells[index];
    if (cell.filled === null) return;
    const tile = current.rack.find((t) => t.used && t.letter === cell.filled);
    if (tile !== undefined) tile.used = false;
    cell.filled = null;
    cell.flash = null;
    current.selected = index;
  }

  function step(dt) {
    let events = 0;
    for (const floater of state.floaters) floater.ttl -= dt;
    state.floaters = state.floaters.filter((f) => f.ttl > 0);
    if (state.current !== null) {
      for (const cell of state.current.cells) {
        if (cell.flash !== null) {
          cell.flash.ttl -= dt;
          if (cell.flash.ttl <= 0) cell.flash = null;
        }
      }
    }
    if (state.phase === 'celebrate') {
      state.celebrate -= dt;
      // The last word of the last round is already solved — the thief is caught,
      // so the clock stops with the game decided instead of stealing the win
      // during the CAUGHT! reveal.
      const decided = state.wordIndex === ROUND.words - 1 && state.round >= ROUNDS_TOTAL;
      if (!decided) state.timeLeft -= dt;
      if (state.banner !== null) {
        state.banner.ttl -= dt;
        if (state.banner.ttl <= 0) state.banner = null;
      }
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.phase = 'over';
        return EVENT_OVER;
      }
      if (state.celebrate <= 0) {
        if (state.wordIndex === ROUND.words - 1) {
          if (state.round >= ROUNDS_TOTAL) {
            state.phase = 'won';
            return EVENT_WIN;
          }
          startRound(state.round + 1);
          return EVENT_ROUND;
        }
        state.wordIndex += 1;
        state.phase = 'play';
        loadWord(state.wordIndex);
      }
      return events;
    }
    // A wrong letter can run the clock to 0 inside placeLetter, which reports
    // OVER to a caller that may ignore it — so an already-over world keeps
    // reporting OVER on step() until the screen flips, instead of going
    // quiet forever while the screen stays PLAY, frozen.
    if (state.phase === 'over') return EVENT_OVER;
    if (state.phase !== 'play') return events;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'over';
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    startRound,
    selectBlank,
    moveSelection,
    placeLetter,
    removeLetter,
    step,
    firstEmptyBlank,
    nextEmptyBlank,
  };
}
