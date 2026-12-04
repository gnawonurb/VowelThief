// The background music: one original looping melody, played with the WebAudio API
// and nothing else — no audio files, no network, no library. A music-box arpeggio
// over a soft bass, in C major, eight bars of I–vi–IV–V. The AudioContext is created
// on the first user gesture (browsers block audio before one); in Node, where no
// AudioContext exists, every call is a silent no-op so the headless tools still run.
const BPM = 112;
const EIGHTH = 60 / BPM / 2;

/** MIDI note number to frequency in Hz. */
function freq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

// One bar per chord: [root, third, fifth] as MIDI numbers, low enough for the bass
// and high enough for the arpeggio an octave above.
const CHORDS = [
  [48, 52, 55], // C
  [45, 48, 52], // Am
  [41, 45, 48], // F
  [43, 47, 50], // G
  [48, 52, 55], // C
  [45, 48, 52], // Am
  [41, 45, 48], // F
  [43, 47, 50], // G
];

// The arpeggio pattern inside a bar, as steps above the chord's root: up, down, up.
const PATTERN = [12, 16, 19, 16, 12, 16, 19, 24];

export function createMusic() {
  let context = null;
  let master = null;
  let timer = null;
  let nextTime = 0;
  let step = 0;
  const music = { on: false };

  function note(midi, at, length, type, gainValue) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq(midi);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(gainValue, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  function scheduleBar(bar, at) {
    const chord = CHORDS[bar % CHORDS.length];
    note(chord[0], at, EIGHTH * 8, 'sine', 0.10);
    for (let i = 0; i < PATTERN.length; i += 1) {
      note(chord[0] + PATTERN[i], at + i * EIGHTH, EIGHTH * 1.8, 'triangle', 0.07);
    }
  }

  function tick() {
    // While the music is off nothing is scheduled, so toggling it back on starts
    // a clean bar instead of a burst of catch-up notes.
    if (context === null || !music.on) return;
    while (nextTime < context.currentTime + 0.25) {
      scheduleBar(step, nextTime);
      nextTime += EIGHTH * 8;
      step += 1;
    }
  }

  /** Create the context on a user gesture and start the loop (a no-op in Node). */
  function start() {
    if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return;
    if (context === null) {
      const Ctor = typeof AudioContext !== 'undefined' ? AudioContext : webkitAudioContext;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      timer = setInterval(tick, 100);
    }
    if (context.state === 'suspended') void context.resume();
    // Only (re)start the bar clock when the music was off: calling start on every
    // tap while it already plays must not shift the loop.
    if (!music.on) nextTime = context.currentTime + 0.1;
    music.on = true;
  }

  /** Silence the loop without destroying it, so it can come back on the same gesture. */
  function stop() {
    music.on = false;
    if (context !== null && master !== null) master.gain.value = 0;
  }

  /** Flip the music on or off; starting it needs a user gesture, so the first call
   * from a tap or keypress both starts and enables it. */
  function toggle() {
    if (music.on) {
      stop();
      return;
    }
    if (context !== null && master !== null) master.gain.value = 0.5;
    start();
  }

  // Return the state object itself (not a copy), so `music.on` always reads the
  // current value after start/stop/toggle change it.
  return Object.assign(music, { start, stop, toggle });
}
