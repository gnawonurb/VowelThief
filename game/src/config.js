// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds on the clock each round, and words to solve in a round. */
export const ROUND = { seconds: 60, words: 8 };

/** The game's arc is exactly this many rounds: solve the last word of the last round and
 * the thief is caught; run out of time in any round and the thief gets away. */
export const ROUNDS_TOTAL = 3;

/** Points: each correct vowel placed, each word solved, the streak bonus per word, each second left. */
export const POINTS = { letter: 10, word: 100, streak: 25, timeBonus: 5 };

/** The streak bonus stops growing here: 25 per clean word in a row, capped at 4 steps (+100). */
export const STREAK_BONUS_CAP = 4;

/** Time lost on a wrong placement, in seconds. */
export const WRONG_COST = 1;

/** How long the "SOLVED!" banner shows before the next word, in seconds. */
export const CELEBRATE_SECONDS = 1.4;

/** Rounds that use each word tier, and the round the hostage consonant first appears in. */
export const TIERS = { round1: 1, round2: 2, round3plus: 3 };
export const HOSTAGE_ROUND = 3;

/** Vowels the thief steals; a hostage blank takes any letter. */
export const VOWELS = ['A', 'E', 'I', 'O', 'U'];

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'vowel-thief.best';

export const PALETTE = {
  backdrop: '#101f38',
  skyTop: '#172a47',
  skyBottom: '#0e1a2e',
  star: '#dfe8ff',
  moon: '#f6e7b2',
  lantern: '#f5c542',
  lanternSoft: '#f8d97a',
  panel: '#1e334f',
  panelEdge: '#35598a',
  text: '#f2f5fa',
  muted: '#a9bad2',
  clue: '#ffd98a',
  tile: '#f5c542',
  tileText: '#231a05',
  tileUsed: '#3a4a63',
  consonantTile: '#5b7a99',
  consonantText: '#0e1a2e',
  blank: '#2c4470',
  blankSelected: '#f5c542',
  correct: '#58c96b',
  wrong: '#e5534b',
  hostage: '#b78cf2',
};

/** Plain sans stack: Arial in a real browser, Noto Sans in the Node renderer. */
export const FONT = 'Arial, "Noto Sans", sans-serif';
