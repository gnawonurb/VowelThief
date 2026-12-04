// The background music: one original looping melody, played with the WebAudio API
// and nothing else — no audio files, no network, no library. A music-box arpeggio
// over a soft bass, in C major, eight bars of I–vi–IV–V. The music is OFF by
// default: the game opens silent, the button shows muted, and no AudioContext is
// even created until the player opts in with the M key or the music button
// (toggle() calls start()). `music.on` is the wish to play, `music.playing` is
// the fact — the button reads `playing`, so it stays muted until the player turns
// it on. In Node, where no AudioContext exists, every call is a silent no-op so
// the headless tools still run.
const BPM = 112;
const EIGHTH = 60 / BPM / 2;

// Output level: the loop must be clearly audible as background music, not a
// whisper. Master at unity, arpeggio 0.15 and bass 0.20 peak — about −14 dBFS at
// the loudest voice (the bass) — loud enough to hear at normal system volume,
// with ~14 dB of headroom so the two voices can never clip the output. The tone
// stays a gentle music box: triangle arpeggio and sine bass, no harsh edge.
const MASTER_GAIN = 1.0;
const ARP_GAIN = 0.15;
const BASS_GAIN = 0.20;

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
  const music = { on: false, playing: false };

  /** Whether sound is really coming out: `on` is the wish, `playing` is the fact.
   * A context blocked by the autoplay policy sits 'suspended', not 'running'. */
  function syncPlaying() {
    music.playing = music.on && context !== null && context.state === 'running';
  }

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
    note(chord[0], at, EIGHTH * 8, 'sine', BASS_GAIN);
    for (let i = 0; i < PATTERN.length; i += 1) {
      note(chord[0] + PATTERN[i], at + i * EIGHTH, EIGHTH * 1.8, 'triangle', ARP_GAIN);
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

  /** Create the context and start the loop (a no-op in Node). Called only from
   * toggle() — the player's opt-in — never at boot and never from a tap or a
   * letter key. The toggle call lands inside a gesture, so the resume is allowed
   * and the context runs at once. */
  function start() {
    if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return;
    if (context === null) {
      const Ctor = typeof AudioContext !== 'undefined' ? AudioContext : webkitAudioContext;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(context.destination);
      timer = setInterval(tick, 100);
      context.onstatechange = syncPlaying;
    }
    // stop() silences by dropping the master gain to 0, so every (re)start must
    // raise it again: a mute followed by another toggle calls start(), and without
    // this the loop would schedule notes into a silenced master — the button would
    // read "playing" while nothing sounds. start() ⇒ audible, always.
    master.gain.value = MASTER_GAIN;
    if (context.state === 'suspended') {
      // Outside a gesture this stays pending and the state listener flips
      // `playing` on when the context really runs; inside one it resumes at once.
      const resumed = context.resume();
      if (resumed !== undefined && typeof resumed.then === 'function') {
        resumed.then(syncPlaying, syncPlaying);
      }
    }
    // Only (re)start the bar clock when the music was off: toggle() only calls
    // start() while it is off, so a call here always means a fresh start.
    if (!music.on) nextTime = context.currentTime + 0.1;
    music.on = true;
    syncPlaying();
  }

  /** Silence the loop without destroying it, so it can come back on the same gesture. */
  function stop() {
    music.on = false;
    syncPlaying();
    if (context !== null && master !== null) master.gain.value = 0;
  }

  /** Flip what the player hears: if it is actually playing, stop it; if it is
   * silent — off by default, or muted — start it. This is the only way the
   * music starts: the M keypress or music-button tap that calls it is a gesture,
   * so the resume inside start() is allowed. */
  function toggle() {
    if (music.playing) {
      stop();
      return;
    }
    // start() restores the master gain, so this also un-mutes.
    start();
  }

  // Return the state object itself (not a copy), so `music.on` and `music.playing`
  // always read the current values after start/stop/toggle change them.
  return Object.assign(music, { start, stop, toggle });
}
