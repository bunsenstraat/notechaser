// NoteChaser — Application Logic
function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
function freqToMidi(freq) { return 69 + 12 * Math.log2(freq / 440); }
function midiToName(midi) {
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return note + octave;
}
function midiToNoteLetter(midi) {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}
// Jazz-friendly enharmonic for MIDI display (e.g. "Bb3" instead of "A#3",
// weighted per ENHARMONIC_FLAT_WEIGHT). Random per call — cache the result
// if you need a stable label while the note is on screen.
function midiToNameJazz(midi) {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return jazzNoteName(pc) + octave;
}

// Default ranges
const DEFAULTS = {
  vocalLow: 48, vocalHigh: 64,       // C3 – E4
  chordSingLow: 45, chordSingHigh: 63, // A2 – Eb4
  instLow: 48, instHigh: 72,          // C3 – C5
  bassLow: 36, bassHigh: 72,          // C2 – C5
  cents: 50, holdMs: 500, mistakeHoldMs: 700,
  sensitivity: 5, confidence: 20,
  announceVoice: true, autoPlayIntro: true, hidePiano: false, hideTarget: false,
  playKeyboard: true, manualAdvance: false, waitNext: false,
  midiOutId: '', midiOutName: '', midiOutChannel: 0, midiOutBuiltin: false,
};

// Toggleable behaviors (loaded from settings)
let ANNOUNCE_VOICE = true;
let AUTO_PLAY_INTRO = true;
let HIDE_PIANO = false;
let HIDE_TARGET = false;
let PLAY_KEYBOARD = true;
let MANUAL_ADVANCE = false;
let WAIT_NEXT = false; // listen-and-answer modes: stay on the answer until you ask for the next one
let MIDI_OUT_CFG = { id: '', name: '', channel: 0, builtin: false };

// Mutable ranges (loaded from settings)
let RANGE_LOW = 48;
let RANGE_HIGH = 57;
let RANGE_ABS_LOW = 48;
let RANGE_ABS_HIGH = 64;

let INST_RANGE_LOW = 48;
let INST_RANGE_HIGH = 60;
let INST_RANGE_ABS_LOW = 48;
let INST_RANGE_ABS_HIGH = 72;

// Chord sing range
let CHORD_SING_LOW = 45;
let CHORD_SING_HIGH = 63;

// Bass range
let BASS_RANGE_LOW = 36;
let BASS_RANGE_HIGH = 72;

// Tuner settings
let CENTS_TOLERANCE = 50;
let RMS_THRESHOLD = 0.005;
let CONFIDENCE_THRESHOLD = 0.2;

// Range helpers based on mode
function isInstrumentMode() { return (gameMode === 'instrument' || gameMode === 'harmonic' || gameMode === 'chord' || gameMode === 'bass' || gameMode === 'progression') && !(gameMode === 'chord' && chordPlayback === 'sing'); }
function isChordSing() { return gameMode === 'chord' && chordPlayback === 'sing'; }
function isChordCall() { return gameMode === 'chord' && chordPlayback === 'call'; }
function isChordVoiceMode() { return isChordSing() || isChordCall(); }
function isChordIdentify() { return gameMode === 'chord' && chordPlayback === 'identify'; }
function isScaleWide() { return gameMode === 'scale' && scaleRangeWide; }
function isLickWide() { return gameMode === 'licks' && lickRangeWide; }
function getRangeLow() { if (gameMode === 'bass') return BASS_RANGE_LOW; if (isChordSing()) return CHORD_SING_LOW; if (isScaleWide() || isLickWide()) return INST_RANGE_LOW; return isInstrumentMode() ? INST_RANGE_LOW : RANGE_LOW; }
function getRangeHigh() { if (gameMode === 'bass') return BASS_RANGE_LOW + 12; if (isChordSing()) return CHORD_SING_LOW + 8; if (isScaleWide() || isLickWide()) return INST_RANGE_HIGH; return isInstrumentMode() ? INST_RANGE_HIGH : RANGE_HIGH; }
function getRangeAbsLow() { if (gameMode === 'bass') return BASS_RANGE_LOW; if (isChordSing()) return CHORD_SING_LOW; if (isScaleWide() || isLickWide()) return INST_RANGE_ABS_LOW; return isInstrumentMode() ? INST_RANGE_ABS_LOW : RANGE_ABS_LOW; }
function getRangeAbsHigh() { if (gameMode === 'bass') return BASS_RANGE_HIGH; if (isChordSing()) return CHORD_SING_HIGH; if (isScaleWide() || isLickWide()) return INST_RANGE_ABS_HIGH; return isInstrumentMode() ? INST_RANGE_ABS_HIGH : RANGE_ABS_HIGH; }

// ── MIDI INPUT ──
let useMidi = false;
let midiAccess = null;
let midiHeldNotes = new Set(); // currently held MIDI notes
let midiInput = null;

async function initMidi() {
  // Without Web MIDI (iOS/Safari) or with access denied we can still play:
  // the on-screen keyboard dock feeds the same note-on/off path.
  const fallbackToOnScreen = () => {
    if (!PLAY_KEYBOARD || typeof togglePlayKeyboard !== 'function') return false;
    togglePlayKeyboard(true);
    return true;
  };
  if (!navigator.requestMIDIAccess) {
    if (fallbackToOnScreen()) return true;
    alert('Web MIDI is not supported in this browser. Please use Chrome or Edge.');
    return false;
  }
  try {
    midiAccess = await navigator.requestMIDIAccess();
    connectMidiInputs();
    midiAccess.onstatechange = () => connectMidiInputs();
    return true;
  } catch(e) {
    if (fallbackToOnScreen()) return true;
    alert('MIDI access denied. Please allow MIDI access and try again.');
    return false;
  }
}

function connectMidiInputs() {
  if (!midiAccess) return;
  for (const input of midiAccess.inputs.values()) {
    input.onmidimessage = handleMidiMessage;
  }
}

function handleMidiMessage(msg) {
  // MIDI in and MIDI out are never both on: with MIDI out sending, anything
  // arriving here could be our own notes coming back
  if (!useMidi) return;
  const [status, note, velocity] = msg.data;
  const command = status & 0xf0;
  if (command === 0x90 && velocity > 0) {
    // Note on
    midiHeldNotes.add(note);
    onMidiNoteChange();
  } else if (command === 0x80 || (command === 0x90 && velocity === 0)) {
    // Note off
    midiHeldNotes.delete(note);
  }
}

function onMidiNoteChange() {
  if (!gameActive || melodyPlaying || !useMidi) return;
  if (!listenGateOpen()) return; // waiting for the player to start the assignment
  if (isChordIdentify() || isProgEar()) return;  // answers come from the buttons

  if (gameMode === 'chord') {
    // Chord mode: check if held notes match all target notes
    updateChordPiano(null, midiHeldNotes);
    updateMidiChordDisplay();

    let allHit = true;
    for (const t of chordTargetNotes) {
      if (!midiHeldNotes.has(t)) { allHit = false; break; }
    }
    if (allHit && chordTargetNotes.size > 0) {
      chordTargetNotes.forEach(t => logSung(t, true));
      chordHitNotes = new Set(chordTargetNotes);
      chordTargetNotes = new Set();
      updateDisplay();
      onSuccess();
    } else if (chordTargetNotes.size > 0 && midiHeldNotes.size > 0) {
      // Any held note not in the target voicing taints this chord round.
      let wrong = false;
      for (const n of midiHeldNotes) {
        if (!chordTargetNotes.has(n) && !chordHitNotes.has(n)) { logSung(n, false); wrong = true; }
      }
      if (wrong) markAssignmentMistake();
    }
  } else if (gameMode === 'progression') {
    // Progression mode: check if held notes match current chord target
    updateProgressionPiano();
    updateMidiChordDisplay();

    // Octave-independent: match pitch classes only
    const heldPCs = new Set([...midiHeldNotes].map(n => n % 12));
    const targetPCs = new Set([...progTargetNotes].map(n => n % 12));
    let allHit = true;
    for (const pc of targetPCs) {
      if (!heldPCs.has(pc)) { allHit = false; break; }
    }
    if (allHit && progTargetNotes.size > 0) {
      progHitNotes = new Set(progTargetNotes);
      progTargetNotes = new Set();
      playChordConfirmBeep();
      updateDisplay();

      // Commit THIS chord's progress before we advance the index
      commitAssignmentResult(false);

      // Move to next chord in progression
      progChordIndex++;
      if (progChordIndex >= currentProgression.chords.length) {
        // Progression complete!
        onSuccess();
      } else {
        // Set up next chord, reset timer
        setupProgChord();
        beginAssignmentAttempt();
        buildPiano();
        updateDisplay();
        roundStart = performance.now();
      }
    } else if (progTargetNotes.size > 0 && midiHeldNotes.size > 0) {
      // Any held pitch class that is NOT a target or already-hit taints the round
      const allowed = new Set([...progTargetNotes, ...progHitNotes].map(n => n % 12));
      for (const pc of heldPCs) {
        if (!allowed.has(pc)) { markAssignmentMistake(); break; }
      }
    }
  } else {
    // Single note modes: use the latest note played
    if (midiHeldNotes.size === 0) return;
    const latestNote = [...midiHeldNotes].pop();

    if (gameMode === 'bass') {
      // Match pitch class
      const targetMidi = bassNotes[bassIndex];
      if (latestNote % 12 === targetMidi % 12) {
        // Commit THIS bass note's progress before advancing
        commitAssignmentResult(false);
        bassIndex++;
        playChordConfirmBeep();
        updateDisplay();
        if (bassIndex >= bassNotes.length) {
          onSuccess();
        } else {
          beginAssignmentAttempt();
        }
      } else {
        markAssignmentMistake();
      }
    } else if (gameMode === 'licks') {
      if (latestNote === lickNotes[lickNoteIndex]) {
        onSuccess();
      } else {
        markAssignmentMistake();
      }
    } else if (gameMode === 'scale') {
      if (latestNote === scaleNotes[scaleNoteIndex]) {
        onSuccess();
      } else {
        markAssignmentMistake();
      }
    } else if (gameMode === 'melody' || gameMode === 'harmonic') {
      if (latestNote === melodyNotes[melodyIndex]) {
        onSuccess();
      } else {
        markAssignmentMistake();
      }
    } else if (gameMode === 'target') {
      const t = targetSequence[targetSeqIndex];
      if (t && latestNote === t.midi) onSuccess();
      else markAssignmentMistake();
    } else if (gameMode === 'instrument') {
      if (latestNote === currentTargetMidi) {
        onSuccess();
      } else {
        markAssignmentMistake();
      }
    } else if (gameMode === 'voice') {
      // Voice mode via MIDI: allow playing the target note on a keyboard.
      // In root style, match by pitch class so jazz extensions (b13/13) can
      // be played at any octave. In chain style, require the exact MIDI note.
      const match = intervalStyle === 'root'
        ? (latestNote % 12 === currentTargetMidi % 12)
        : (latestNote === currentTargetMidi);
      if (match) onSuccess();
      else markAssignmentMistake();
    }
  }
}

function updateMidiChordDisplay() {
  const singingEl = document.getElementById('singingNote');
  if (midiHeldNotes.size > 0) {
    const names = [...midiHeldNotes].sort((a,b) => a-b).map(m => midiToName(m));
    singingEl.innerHTML = `You: <span>${names.join(' ')}</span>`;
  } else {
    singingEl.innerHTML = '&nbsp;';
  }
}

function setInputMode(midi) {
  if (midi && MIDI_OUT_CFG.id) {
    // Last choice wins — MIDI keyboard input means MIDI out goes off
    setMidiOutConfig({ id: '', name: '', channel: MIDI_OUT_CFG.channel, builtin: MIDI_OUT_CFG.builtin });
    inputHintNotice = 'MIDI out turned off';
  }
  useMidi = midi;
  document.querySelectorAll('.input-mode-btn').forEach(b => {
    b.classList.toggle('selected', (b.dataset.input === 'midi') === midi);
  });
  refreshInputHint();
}

let inputHintNotice = ''; // one-off "X was turned off" message, cleared on start

function refreshInputHint() {
  let text = isChordIdentify() || isProgEar()
    ? 'No microphone needed — listen, then pick the answer'
    : useMidi
      ? 'Connect a MIDI keyboard — or use the on-screen keyboard at the bottom'
      : 'Microphone access required for pitch detection';
  if (MIDI_OUT_CFG.id) {
    const dev = midiOutActive()
      ? midiOutDeviceName()
      : `${MIDI_OUT_CFG.name || 'device'} (not connected — built-in sound)`;
    text += ` · MIDI out → ${dev}`;
  }
  if (inputHintNotice) text = `${inputHintNotice} · ${text}`;
  document.getElementById('micHint').textContent = text;
}

// Called by the audio engine when a MIDI device appears or disappears
function onMidiOutChanged() {
  refreshInputHint();
}

// Apply and persist a MIDI out choice without touching the rest of settings
function setMidiOutConfig(cfg) {
  MIDI_OUT_CFG = { id: cfg.id || '', name: cfg.name || '', channel: cfg.channel | 0, builtin: !!cfg.builtin };
  const saved = JSON.parse(localStorage.getItem('notechaser_settings') || 'null') || { ...DEFAULTS };
  Object.assign(saved, {
    midiOutId: MIDI_OUT_CFG.id, midiOutName: MIDI_OUT_CFG.name,
    midiOutChannel: MIDI_OUT_CFG.channel, midiOutBuiltin: MIDI_OUT_CFG.builtin,
  });
  localStorage.setItem('notechaser_settings', JSON.stringify(saved));
  return configureMidiOut(MIDI_OUT_CFG);
}

// ── STATE ──
let selectedIntervals = new Set();
let dirUp = true, dirDown = true;
let gameMode = 'voice'; // 'voice', 'instrument', or 'melody'

// Interval style — 'chain' (target becomes next base) or 'root' (stay on a root for N rounds, always up)
let intervalStyle = 'chain';
let intervalRoundsOnRoot = 0;
let intervalRoundsPerRoot = 4;

// Melody mode state
let melodyNotes = [];
let melodyIndex = 0;
let melodyLength = 2;
let melodyRound = 0;
let melodySpeed = 3; // rounds before adding a note (4=chill, 3=normal, 2=fast, 1=insane)
let melodyPlaying = false;
let hiScoreMelody = parseInt(localStorage.getItem('notechaser_hi_melody') || '0');

// Lick mode state
let selectedLicks = new Set();
let lickRangeWide = false;
let lickCycle = 3; // new lick every N keys
let currentLick = null;
let lickNotes = []; // actual MIDI notes to play/detect
let lickNoteIndex = 0;
let lickRoot = null;
let lickKeysPlayed = 0; // how many keys done for current lick
let lickKeyOrder = []; // shuffled key order
let lickKeyIndex = 0;
let lickFeel = 'straight'; // 'straight', 'swing', 'hard'
let lickBPM = 140;
let hiScoreLick = parseInt(localStorage.getItem('notechaser_hi_lick') || '0');

// Progression mode state
let selectedProgressions = new Set();
let currentProgression = null;
let progChordIndex = 0;        // which chord in the progression we're on
let progKeyRoot = 0;           // pitch class of the key (0=C, 1=C#, etc.)
let progCurrentChordType = null; // the CHORD_TYPES entry for current chord
let progCurrentRoot = null;    // MIDI root of the current chord
let progTargetNotes = new Set();
let progHitNotes = new Set();
let hiScoreProgression = parseInt(localStorage.getItem('notechaser_hi_progression') || '0');

// Harmonic mode state
let selectedScale = null;
let harmonicRoot = null;
let hiScoreHarmonic = parseInt(localStorage.getItem('notechaser_hi_harmonic') || '0');

// Chord mode state
let selectedChords = new Set();
let chordRoot = null;
let chordRoundsOnRoot = 0;
let chordRoundsPerRoot = 1;
let currentChordType = null;
let chordTargetNotes = new Set();
let chordHitNotes = new Set();
let holdingForMidi = null;
let chordPlayback = 'arpeggio'; // 'arpeggio' or 'stack'
let hiScoreChord = parseInt(localStorage.getItem('notechaser_hi_chord') || '0');

// Bass mode state
let selectedCadences = new Set();
let bassKeyRoot = null;
let currentCadence = null;
let bassNotes = [];
let bassIndex = 0;
let bassCadenceChords = [];
let bassUseTypeB = false;
let bassAnnounceKey = true;
let hiScoreBass = parseInt(localStorage.getItem('notechaser_hi_bass') || '0');

// Scale sing mode state
let selectedScalesForSing = new Set();
let scaleNotes = [];
let scaleNoteIndex = 0;
let currentScaleForSing = null;
let scaleRoot = null;
let scaleDirUp = true, scaleDirDown = true, scaleDirBoth = false;
let scaleCurrentDir = 'up'; // tracks actual direction for voice announcement
let scaleRangeWide = false; // false = vocal range, true = instrument/keyboard range
let hiScoreScale = parseInt(localStorage.getItem('notechaser_hi_scale') || '0');

// Target Notes mode state
// Training: a sequence of "cards", each a major (for now) triad sung as a
// permutation of 1-3-5. The LAST note of card N is the same MIDI note as the
// FIRST note of card N+1 — the new card's chosen pattern decides what degree
// the shared note plays (1, 3 or 5), which in turn picks the new root.
const TARGET_PERMUTATIONS = [
  ['1','3','5'], ['1','5','3'], ['3','1','5'],
  ['3','5','1'], ['5','1','3'], ['5','3','1'],
];
const TARGET_DEGREE_SEMITONES = { '1': 0, '3': 4, '5': 7 };
let targetQuality = 'major';      // currently only 'major' supported
let targetCountPerRound = 6;      // cards per round
let targetPatternSet = 'all';     // 'all' or 'ascdesc'
let targetSequence = [];          // flat list of {midi, degree, cardIdx, posInCard, cardRoot, cardPattern}
let targetSeqIndex = 0;           // current position in flat sequence
let hiScoreTarget = parseInt(localStorage.getItem('notechaser_hi_target') || '0');

let currentKeyDisplay = ''; // jazz-friendly key name for current round

// audioCtx / masterGain live in js/audio.js
let analyser = null;
let micStream = null;
let gameActive = false;
let score = 0;
let hiScore = parseInt(localStorage.getItem('notechaser_hi') || '0');
let currentBaseMidi = Math.floor(Math.random() * (RANGE_HIGH - RANGE_LOW + 1)) + RANGE_LOW;
let currentTargetMidi = 49;
let currentBaseName = '';   // cached jazz-friendly display (e.g. "Bb3")
let currentTargetName = ''; // cached jazz-friendly display
let currentInterval = null;
let currentDir = 1;
let holdStart = 0;
let HOLD_REQUIRED = 500; // ms to hold correct pitch
let MISTAKE_HOLD_REQUIRED = 700; // ms to sustain an off-target pitch before it counts as a mistake
let TIMEOUT = 7000; // ms before game over
let roundStart = 0;
let animFrame = null;
let pitchBuffer = new Float32Array(2048);

// ── GAME SESSION ──
// A game is a chain of timers, speech callbacks and note sequences. Leaving
// one mid-flight (Back to menu) bumps the epoch: every pending continuation
// from the old game checks it and quietly does nothing, so an intro can't
// carry on playing — or start a round — on the menu screen.
let gameEpoch = 0;

function later(fn, ms) {
  const epoch = gameEpoch;
  return setTimeout(() => { if (epoch === gameEpoch) fn(); }, ms);
}

// ── LISTEN GATE ──
// While the gate is shut the mic is ignored and the round clock is frozen.
// Two ways it shuts: MANUAL_ADVANCE closes it after every success (so the next
// assignment can't be answered by the note you're still holding from the last
// one), and ENTER pauses/resumes listening at any time.
let awaitingContinue = false;
let listenPaused = false;
// "Wait before the next question" (Chord Identify, progressions by ear): once
// answered, the game stays on the answer — replay it, think it over — and the
// next question waits here until ENTER / a tap. The clock is frozen meanwhile.
let pendingNext = null;

function listenGateOpen() { return !awaitingContinue && !listenPaused && !pendingNext; }

// Move on after a revealed answer: straight away (after `ms`), or — with the
// setting on — when the player asks for it
function nextQuestion(fn, ms) {
  if (!WAIT_NEXT) { later(fn, ms); return; }
  const epoch = gameEpoch;
  pendingNext = () => { if (epoch === gameEpoch) fn(); };
  updateContinueHint();
}

function goToNextQuestion() {
  const fn = pendingNext;
  if (!fn || !gameActive) return false;
  pendingNext = null;
  roundStart = performance.now();
  updateContinueHint();
  fn();
  return true;
}

// Arming during playback is allowed — the round still can't start until the
// playback finishes (gameLoop gates on melodyPlaying), but the keypress isn't
// swallowed, so pressing ENTER over an announcement does what you'd expect.
function armListening() {
  if (!gameActive) return;
  awaitingContinue = false;
  listenPaused = false;
  // Start the assignment clean — nothing carried over from the previous note
  holdStart = 0;
  holdingForMidi = null;
  wrongHoldStart = 0;
  wrongHoldingPC = null;
  roundStart = performance.now();
  updateContinueHint();
}

function pauseListening() {
  if (!gameActive) return;
  listenPaused = true;
  holdStart = 0;
  holdingForMidi = null;
  updateContinueHint();
}

function toggleListening() {
  if (!gameActive) return;
  if (goToNextQuestion()) return;
  if (listenGateOpen()) pauseListening();
  else armListening();
}

let _continueHintState = null;

function updateContinueHint() {
  const el = document.getElementById('continueHint');
  if (!el) return;
  // Cheap to call from the game loop: only touches the DOM when it changes
  const state = !gameActive ? 'off'
    : pendingNext ? 'next'
    : awaitingContinue ? 'waiting'
    : listenPaused ? 'paused'
    : MANUAL_ADVANCE ? 'live' : 'hidden';
  if (state === _continueHintState) return;
  _continueHintState = state;

  if (!gameActive) { el.style.display = 'none'; return; }
  if (pendingNext) {
    el.className = 'continue-hint waiting';
    el.innerHTML = '&#9654; Next: press <kbd>ENTER</kbd> or tap here &middot; <kbd>SPACE</kbd> hears it again';
  } else if (awaitingContinue) {
    el.className = 'continue-hint waiting';
    el.innerHTML = '&#9654; Press <kbd>ENTER</kbd> or tap here when you\'re ready';
  } else if (listenPaused) {
    el.className = 'continue-hint paused';
    el.innerHTML = '&#10073;&#10073; Paused — press <kbd>ENTER</kbd> or tap here to listen';
  } else if (MANUAL_ADVANCE) {
    el.className = 'continue-hint live';
    el.innerHTML = '&#127908; Listening — <kbd>ENTER</kbd> to pause';
  } else {
    el.style.display = 'none';
    return;
  }
  el.style.display = '';
}

// ── SETUP UI ──
const grid = document.getElementById('intervalGrid');
INTERVALS.forEach((iv, i) => {
  const btn = document.createElement('button');
  btn.className = 'interval-btn';
  btn.textContent = iv.name;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedIntervals.has(i)) {
      selectedIntervals.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedIntervals.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  grid.appendChild(btn);
});

// Build scale grid
const scaleGrid = document.getElementById('scaleGrid');
SCALES.forEach((scale, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn';
  btn.innerHTML = `${scale.name}<span class="chord-label">I${scale.chordName}</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    // Single-select (radio behavior)
    document.querySelectorAll('.scale-btn').forEach(b => b.classList.remove('selected'));
    if (selectedScale === i) {
      selectedScale = null;
    } else {
      selectedScale = i;
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  scaleGrid.appendChild(btn);
});

// Build chord grid
const chordGrid = document.getElementById('chordGrid');
CHORD_TYPES.forEach((ct, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn chord-type-btn';
  btn.innerHTML = `${ct.name}<span class="chord-label">${ct.short}</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedChords.has(i)) {
      selectedChords.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedChords.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  chordGrid.appendChild(btn);
});

function chordPreset(p) {
  const btns = chordGrid.querySelectorAll('.chord-type-btn');
  selectedChords.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'all') {
    CHORD_TYPES.forEach((ct, i) => { selectedChords.add(i); btns[i].classList.add('selected'); });
  } else if (p !== 'none') {
    // Preset buttons are plural ('triads', '7ths'); the data's categories are not.
    // 'positions' takes all three of A, B and C.
    const cat = { triads: 'triad', '7ths': '7th' }[p] || p;
    const match = ct => (cat === 'positions' ? ct.cat.startsWith('pos-') : ct.cat === cat);
    CHORD_TYPES.forEach((ct, i) => { if (match(ct)) { selectedChords.add(i); btns[i].classList.add('selected'); } });
  }
  updateStartBtn();
}

// Build cadence grid
const cadenceGrid = document.getElementById('cadenceGrid');
CADENCES.forEach((cad, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn cadence-btn';
  btn.innerHTML = `${cad.name}<span class="chord-label">${cad.short.replace(/→/g, '→\u200b')}</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedCadences.has(i)) {
      selectedCadences.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedCadences.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  cadenceGrid.appendChild(btn);
});

function cadencePreset(p) {
  const btns = cadenceGrid.querySelectorAll('.cadence-btn');
  selectedCadences.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'major') {
    CADENCES.forEach((c, i) => { if (c.cat === 'major') { selectedCadences.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'minor') {
    CADENCES.forEach((c, i) => { if (c.cat === 'minor') { selectedCadences.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'single') {
    CADENCES.forEach((c, i) => { if (c.cat === 'single') { selectedCadences.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'positions') {
    CADENCES.forEach((c, i) => { if (c.abc) { selectedCadences.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'all') {
    CADENCES.forEach((_, i) => { selectedCadences.add(i); btns[i].classList.add('selected'); });
  }
  updateStartBtn();
}

// Build scale sing grid (multi-select)
const scaleSingGrid = document.getElementById('scaleSingGrid');
SCALES.forEach((scale, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn scale-sing-btn';
  btn.innerHTML = `${scale.name}<span class="chord-label">${scale.intervals.length} notes</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedScalesForSing.has(i)) {
      selectedScalesForSing.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedScalesForSing.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  scaleSingGrid.appendChild(btn);
});

function scaleSingPreset(p) {
  const btns = scaleSingGrid.querySelectorAll('.scale-sing-btn');
  selectedScalesForSing.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'modes') {
    SCALES.forEach((s, i) => { if (s.cat === 'church') { selectedScalesForSing.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'minor') {
    SCALES.forEach((s, i) => { if (s.cat === 'minor') { selectedScalesForSing.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'jazz') {
    SCALES.forEach((s, i) => { if (s.cat === 'jazz') { selectedScalesForSing.add(i); btns[i].classList.add('selected'); } });
  } else if (p === 'all') {
    SCALES.forEach((_, i) => { selectedScalesForSing.add(i); btns[i].classList.add('selected'); });
  }
  updateStartBtn();
}

// Build lick grid
const licksGrid = document.getElementById('licksGrid');
LICKS.forEach((lick, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn lick-btn';
  btn.innerHTML = `${lick.name}<span class="chord-label">${lick.notes.length} notes</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedLicks.has(i)) {
      selectedLicks.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedLicks.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  licksGrid.appendChild(btn);
});

function licksPreset(p) {
  const btns = licksGrid.querySelectorAll('.lick-btn');
  selectedLicks.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'all') {
    LICKS.forEach((_, i) => { selectedLicks.add(i); btns[i].classList.add('selected'); });
  } else if (p !== 'none') {
    LICKS.forEach((l, i) => { if (l.cat === p) { selectedLicks.add(i); btns[i].classList.add('selected'); } });
  }
  updateStartBtn();
}

function setLickRange(wide) {
  lickRangeWide = wide;
  document.querySelectorAll('.lick-range-btn').forEach(b => {
    b.classList.toggle('selected', (b.dataset.lrange === 'wide') === wide);
  });
}

function setLickCycle(n) {
  lickCycle = n;
  document.querySelectorAll('.lick-cycle-btn').forEach(b => {
    b.classList.toggle('selected', parseInt(b.dataset.lcycle) === n);
  });
}

function setLickFeel(feel) {
  lickFeel = feel;
  document.querySelectorAll('.lick-feel-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.feel === feel);
  });
}

// ── ARPEGGIO SPEED ──
// Seconds between the notes of a broken chord, shared by every chord
// arpeggio: chord playback, Identify, and Play Answer (which runs a bit
// slower than the rest, as it always has). Saved in this browser.
const ARP_DEFAULT = 0.25;
let arpSpacing = (() => {
  try {
    const v = parseFloat(localStorage.getItem('notechaser_arp_spacing'));
    if (v >= 0.15 && v <= 1.2) return v;
  } catch (e) {}
  return ARP_DEFAULT;
})();

// Each note rings long enough to run into the next, so a slow arpeggio still
// sounds like one chord rather than a row of separate plucks
function arpNoteDur(min) { return Math.max(min, arpSpacing * 2.2); }

// Compact, like the Time per Note label: seconds between arpeggio notes
function arpSpeedLabel(v) {
  return `${v.toFixed(2)}s`;
}

function setArpSpacing(value) {
  arpSpacing = Math.max(0.15, Math.min(1.2, parseFloat(value) || ARP_DEFAULT));
  try { localStorage.setItem('notechaser_arp_spacing', String(arpSpacing)); } catch (e) {}
  document.getElementById('arpSpeedLabel').textContent = arpSpeedLabel(arpSpacing);
}

// Hear the speed you just picked: a Cmaj7 broken chord. Plain playSequence,
// not playChord, so it can never touch a game's melodyPlaying state.
function previewArpSpeed() {
  initAudio();
  const notes = [60, 64, 67, 71];
  playSequence(notes.map((m, i) => ({ notes: m, at: i * arpSpacing, dur: arpNoteDur(1.2) })));
}

function updateLickTempoLabel() {
  lickBPM = parseInt(document.getElementById('lickTempoSlider').value);
  document.getElementById('lickTempoLabel').textContent = lickBPM + ' BPM';
}

function shuffleKeys() {
  // Shuffle array of 0-11 (pitch classes)
  const keys = Array.from({length: 12}, (_, i) => i);
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys;
}

function buildLickNotes(lick, rootMidi) {
  return lick.notes.map(s => rootMidi + s);
}

function pickLickRoot(pitchClass) {
  // Place the lick so all notes fit in range
  const lo = lickRangeWide ? INST_RANGE_ABS_LOW : RANGE_ABS_LOW;
  const hi = lickRangeWide ? INST_RANGE_ABS_HIGH : RANGE_ABS_HIGH;
  const minNote = Math.min(...currentLick.notes);
  const maxNote = Math.max(...currentLick.notes);
  // Find a root with this pitch class that fits
  for (let oct = 2; oct <= 6; oct++) {
    const root = pitchClass + oct * 12;
    if (root + minNote >= lo && root + maxNote <= hi) return root;
  }
  // Fallback: just use the lowest octave that fits
  const root = lo + pitchClass - (lo % 12);
  return root >= lo ? root : root + 12;
}

// Build progression grid
const progressionGrid = document.getElementById('progressionGrid');
PROGRESSIONS.forEach((prog, i) => {
  const btn = document.createElement('button');
  btn.className = 'scale-btn progression-btn';
  btn.innerHTML = `${prog.name}<span class="chord-label">${prog.short}</span>`;
  btn.dataset.idx = i;
  btn.addEventListener('click', () => {
    if (selectedProgressions.has(i)) {
      selectedProgressions.delete(i);
      btn.classList.remove('selected');
    } else {
      selectedProgressions.add(i);
      btn.classList.add('selected');
    }
    updateStartBtn();
  });
  progressionGrid.appendChild(btn);
});

function progressionPreset(p) {
  const btns = progressionGrid.querySelectorAll('.progression-btn');
  selectedProgressions.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'all') {
    PROGRESSIONS.forEach((_, i) => { selectedProgressions.add(i); btns[i].classList.add('selected'); });
  } else if (p !== 'none') {
    PROGRESSIONS.forEach((pr, i) => { if (pr.cat === p) { selectedProgressions.add(i); btns[i].classList.add('selected'); } });
  }
  updateStartBtn();
}

// Resolve a progression chord name to a CHORD_TYPES entry
function resolveChordType(chordName) {
  return CHORD_TYPES.find(ct => ct.name === chordName);
}

function toggleScaleDir(d) {
  if (d === 'both') {
    scaleDirBoth = !scaleDirBoth;
    if (scaleDirBoth) { scaleDirUp = false; scaleDirDown = false; }
    else { scaleDirUp = true; scaleDirDown = true; }
  } else if (d === 'up') {
    scaleDirUp = !scaleDirUp;
    scaleDirBoth = false;
    if (!scaleDirUp && !scaleDirDown) scaleDirDown = true;
  } else {
    scaleDirDown = !scaleDirDown;
    scaleDirBoth = false;
    if (!scaleDirUp && !scaleDirDown) scaleDirUp = true;
  }
  document.querySelectorAll('.scale-dir-btn').forEach(b => {
    if (b.dataset.sdir === 'up') b.classList.toggle('selected', scaleDirUp);
    if (b.dataset.sdir === 'down') b.classList.toggle('selected', scaleDirDown);
    if (b.dataset.sdir === 'both') b.classList.toggle('selected', scaleDirBoth);
  });
}

function setScaleRange(wide) {
  scaleRangeWide = wide;
  document.querySelectorAll('.scale-range-btn').forEach(b => {
    b.classList.toggle('selected', (b.dataset.srange === 'wide') === wide);
  });
}

function buildScaleNotes(rootMidi, scale) {
  // Build the scale notes
  let notes = [];
  // ascending: root + each interval
  const ascending = scale.intervals.map(s => rootMidi + s);
  // add octave
  ascending.push(rootMidi + 12);

  if (scaleDirBoth) {
    // Up then down (skip duplicate top note)
    notes = [...ascending, ...ascending.slice(0, -1).reverse()];
    scaleCurrentDir = 'up and down';
  } else if (scaleDirUp && scaleDirDown) {
    // Random pick each round
    if (Math.random() < 0.5) {
      notes = [...ascending];
      scaleCurrentDir = 'up';
    } else {
      notes = [...ascending].reverse();
      scaleCurrentDir = 'down';
    }
  } else if (scaleDirDown) {
    notes = [...ascending].reverse();
    scaleCurrentDir = 'down';
  } else {
    notes = [...ascending];
    scaleCurrentDir = 'up';
  }
  return notes;
}

function toggleBassAnnounce(on) {
  bassAnnounceKey = on;
  document.querySelectorAll('.bass-announce-btn').forEach(b => {
    b.classList.toggle('selected', (b.dataset.ann === 'on') === on);
  });
}

let speechWarmedUp = false;
function warmUpSpeech() {
  if (speechWarmedUp) return;
  speechWarmedUp = true;
  // Unlock speechSynthesis on first user interaction (crucial for mobile)
  speechSynthesis.cancel();
  const w = new SpeechSynthesisUtterance(' ');
  w.volume = 0;
  w.rate = 2;
  speechSynthesis.speak(w);
  speechSynthesis.getVoices();
}

function setMode(m) {
  warmUpSpeech(); // unlock speech early on first tap
  gameMode = m;
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.mode === m);
  });
  const isHarmonic = (m === 'harmonic');
  const isChord = (m === 'chord');
  const isBass = (m === 'bass');
  const isScale = (m === 'scale');
  const isLicks = (m === 'licks');
  const isProgression = (m === 'progression');
  const isTarget = (m === 'target');
  const isMelody = (m === 'melody' || m === 'harmonic');
  document.getElementById('intervalSetup').style.display = (isHarmonic || isChord || isBass || isScale || isLicks || isProgression || isTarget) ? 'none' : '';
  document.getElementById('scaleSetup').style.display = isHarmonic ? '' : 'none';
  document.getElementById('chordSetup').style.display = isChord ? '' : 'none';
  document.getElementById('bassSetup').style.display = isBass ? '' : 'none';
  document.getElementById('scaleSingSetup').style.display = isScale ? '' : 'none';
  document.getElementById('licksSetup').style.display = isLicks ? '' : 'none';
  document.getElementById('progressionSetup').style.display = isProgression ? '' : 'none';
  document.getElementById('targetSetup').style.display = isTarget ? '' : 'none';
  refreshInputHint();
  document.querySelectorAll('.melody-only-setting').forEach(el => {
    el.style.display = isMelody ? '' : 'none';
  });
  // Hide the Chain/Root style picker in melody mode (doesn't apply there)
  document.querySelectorAll('.interval-style-only').forEach(el => {
    el.style.display = isMelody ? 'none' : '';
  });
  // In melody mode, also hide root-cycle row since style=chain is forced
  if (isMelody) {
    document.getElementById('rootCycleLabel').style.display = 'none';
    document.getElementById('rootCycleRow').style.display = 'none';
    document.getElementById('dirSectionLabel').style.display = '';
    document.getElementById('dirRow').style.display = '';
  } else {
    // Restore whatever the current intervalStyle wants
    setIntervalStyle(intervalStyle);
  }
  updateStartBtn();
}

function toggleDir(d) {
  if (d === 'up') dirUp = !dirUp;
  else dirDown = !dirDown;
  if (!dirUp && !dirDown) {
    if (d === 'up') dirDown = true;
    else dirUp = true;
  }
  document.querySelector('[data-dir="up"]').classList.toggle('selected', dirUp);
  document.querySelector('[data-dir="down"]').classList.toggle('selected', dirDown);
}

function preset(p) {
  const btns = grid.querySelectorAll('.interval-btn');
  selectedIntervals.clear();
  btns.forEach(b => b.classList.remove('selected'));
  if (p === 'easy') {
    [1,2,4,6].forEach(i => { selectedIntervals.add(i); btns[i].classList.add('selected'); });
  } else if (p === 'triads') {
    [2,3,4,6].forEach(i => { selectedIntervals.add(i); btns[i].classList.add('selected'); });
  } else if (p === 'diatonic') {
    // m2, M2, m3, M3, P4, P5, m6, M6, m7, M7, octave (skip tritone)
    [0,1,2,3,4,6,7,8,9,10,11].forEach(i => { selectedIntervals.add(i); btns[i].classList.add('selected'); });
  } else if (p === 'jazz') {
    // Octave + tensions: P8, b9, 9, #9, 11, #11, b13, 13
    [11,12,13,14,15,16,17,18].forEach(i => {
      if (INTERVALS[i]) { selectedIntervals.add(i); btns[i].classList.add('selected'); }
    });
  } else if (p === 'all') {
    INTERVALS.forEach((_, i) => { selectedIntervals.add(i); btns[i].classList.add('selected'); });
  }
  updateStartBtn();
}

function setIntervalStyle(style) {
  intervalStyle = style;
  document.querySelectorAll('[data-istyle]').forEach(b => {
    b.classList.toggle('selected', b.dataset.istyle === style);
  });
  // Root mode is always "up" — hide the direction row, show rounds-per-root
  const isRoot = (style === 'root');
  document.getElementById('dirSectionLabel').style.display = isRoot ? 'none' : '';
  document.getElementById('dirRow').style.display = isRoot ? 'none' : '';
  document.getElementById('rootCycleLabel').style.display = isRoot ? '' : 'none';
  document.getElementById('rootCycleRow').style.display = isRoot ? '' : 'none';
}

function setIntervalRoundsPerRoot(n) {
  intervalRoundsPerRoot = n;
  document.querySelectorAll('[data-rcyc]').forEach(b => {
    b.classList.toggle('selected', parseInt(b.dataset.rcyc) === n);
  });
}

function updateStartBtn() {
  if (gameMode === 'harmonic') {
    document.getElementById('startBtn').disabled = selectedScale === null;
  } else if (gameMode === 'chord') {
    // Answering by position/quality plays only A/B/C position chords
    document.getElementById('startBtn').disabled = identifyPlayable().length === 0;
    const note = document.getElementById('identifyByNote');
    if (note) {
      const needPos = isChordIdentify() && identifyAnswerBy !== 'type';
      note.textContent = needPos
        ? (identifyPlayable().length ? `Plays only the ${identifyPlayable().length} A/B/C position chords you've selected.` : 'Select some A/B/C position chords (the A pos / B pos / C pos presets).')
        : '';
    }
  } else if (gameMode === 'bass') {
    const naming = isProgEar();
    document.getElementById('startBtn').disabled = naming ? pePlayable().length === 0 : selectedCadences.size === 0;
    const note = document.getElementById('bassExNote');
    if (note) note.textContent = naming && pePlayable().length === 0 && selectedCadences.size > 0
      ? 'Single chords have no progression to name — select some progressions.' : '';
  } else if (gameMode === 'scale') {
    document.getElementById('startBtn').disabled = selectedScalesForSing.size === 0;
  } else if (gameMode === 'licks') {
    document.getElementById('startBtn').disabled = selectedLicks.size === 0;
  } else if (gameMode === 'progression') {
    document.getElementById('startBtn').disabled = selectedProgressions.size === 0;
  } else if (gameMode === 'target') {
    document.getElementById('startBtn').disabled = false; // always enabled (defaults are set)
  } else {
    document.getElementById('startBtn').disabled = selectedIntervals.size === 0;
  }
}

// ── TARGET NOTES helpers ──
function setTargetQuality(q) {
  targetQuality = q;
  document.querySelectorAll('.target-qual-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.tqual === q);
  });
}
function setTargetCount(n) {
  targetCountPerRound = n;
  document.querySelectorAll('.target-count-btn').forEach(b => {
    b.classList.toggle('selected', parseInt(b.dataset.tcount) === n);
  });
}
function setTargetPatternSet(p) {
  targetPatternSet = p;
  document.querySelectorAll('.target-pattern-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.tpatset === p);
  });
}

// Build a voice-led sequence of `numCards` chord-tone cards. Each card is a
// permutation of {1, 3, 5} sung in order. The last note of card N is the
// SAME MIDI NOTE as the first note of card N+1 — the next card's chosen
// pattern then decides what degree role that shared note plays, which in
// turn picks the new root. If the resulting notes drift outside the vocal
// range, we octave-shift the whole card (breaks voice leading at that
// seam, but that's rare and lets the exercise continue).
function generateTargetSequence(numCards) {
  const patternPool = (targetPatternSet === 'ascdesc')
    ? [['1','3','5'], ['5','3','1']]
    : TARGET_PERMUTATIONS;

  const lo = getRangeAbsLow();
  const hi = getRangeAbsHigh();

  const sequence = [];
  // Start low so the first card has headroom to climb
  let root = lo + 2; // slightly off the floor
  // Ensure the first card's full 1-3-5 fits
  while (root + 7 > hi && root > lo) root -= 12;
  if (root + 7 > hi) root = lo;
  if (root < lo) root = lo;

  let pattern = patternPool[Math.floor(Math.random() * patternPool.length)];

  for (let c = 0; c < numCards; c++) {
    // Compute notes for this card
    let notes = pattern.map(d => root + TARGET_DEGREE_SEMITONES[d]);
    // If any note is out of range, octave-shift the whole card toward center
    while (Math.max(...notes) > hi) { root -= 12; notes = notes.map(n => n - 12); }
    while (Math.min(...notes) < lo) { root += 12; notes = notes.map(n => n + 12); }

    notes.forEach((midi, pos) => {
      sequence.push({
        midi,
        degree: pattern[pos],
        cardIdx: c,
        posInCard: pos,
        cardRoot: root,
        cardPattern: pattern.join('-'),
      });
    });

    if (c === numCards - 1) break;

    // Choose the next pattern — try to avoid immediate repeat
    let nextPattern = patternPool[Math.floor(Math.random() * patternPool.length)];
    if (patternPool.length > 1) {
      for (let k = 0; k < 4 && nextPattern === pattern; k++) {
        nextPattern = patternPool[Math.floor(Math.random() * patternPool.length)];
      }
    }

    // Shared note = last note of previous card. Next card's first degree
    // determines the new root: if pattern[0]='1', root = shared; if '3',
    // root = shared - 4 (shared is major 3rd of new chord); if '5',
    // root = shared - 7 (shared is perfect 5th of new chord).
    const lastMidi = notes[notes.length - 1];
    const newFirstDegree = nextPattern[0];
    root = lastMidi - TARGET_DEGREE_SEMITONES[newFirstDegree];
    pattern = nextPattern;
  }
  return sequence;
}

// Default: easy
preset('easy');

// ── PIANO BUILD ──
function buildPiano() {
  const piano = document.getElementById('piano');
  piano.innerHTML = '';
  let lo = getRangeAbsLow();
  let hi = getRangeAbsHigh();
  // In chord mode, ensure piano covers the actual voicing notes
  if (gameMode === 'chord' && chordRoot !== null && currentChordType) {
    const voiceLo = chordRoot + Math.min(...currentChordType.intervals);
    const voiceHi = chordRoot + Math.max(...currentChordType.intervals);
    lo = Math.min(lo, voiceLo);
    hi = Math.max(hi, voiceHi);
  }
  // In progression mode, ensure piano covers voicing notes
  if (gameMode === 'progression' && progCurrentRoot !== null && progCurrentChordType) {
    const voiceLo = progCurrentRoot + Math.min(...progCurrentChordType.intervals);
    const voiceHi = progCurrentRoot + Math.max(...progCurrentChordType.intervals);
    lo = Math.min(lo, voiceLo);
    hi = Math.max(hi, voiceHi);
  }
  // In root-style interval mode, the target may be up to a 13th (21 semitones) above the base.
  // Extend the piano upward so the target note is visible on the keyboard.
  if ((gameMode === 'voice' || gameMode === 'instrument') && intervalStyle === 'root' && selectedIntervals.size > 0) {
    let maxInterval = 0;
    for (const idx of selectedIntervals) {
      const iv = INTERVALS[idx];
      if (iv && iv.semitones > maxInterval) maxInterval = iv.semitones;
    }
    if (maxInterval > 0) hi = Math.max(hi, lo + maxInterval);
  }
  for (let midi = lo; midi <= hi; midi++) {
    const noteIdx = midi % 12;
    const isBlack = [1,3,6,8,10].includes(noteIdx);
    const key = document.createElement('div');
    key.className = 'piano-key' + (isBlack ? ' black' : '');
    key.dataset.midi = midi;
    piano.appendChild(key);
  }
}
buildPiano();

// ── REPLAY BASE NOTE ──
function playAnswer() {
  if (!gameActive || melodyPlaying) return;
  let notes;
  if (gameMode === 'progression') {
    if (!progCurrentChordType || progCurrentRoot === null) return;
    notes = progCurrentChordType.intervals.map(s => progCurrentRoot + s);
  } else if (isChordVoiceMode()) {
    notes = currentChordType.intervals.map(s => chordRoot + s);
  } else {
    return;
  }
  melodyPlaying = true;
  // Play all chord tones as arpeggio so the user can hear each note, then
  // stack them together
  const spacing = arpSpacing * 1.6; // 0.4 s at the default speed, as before
  const events = notes.map((midi, i) => ({ notes: midi, at: i * spacing, dur: arpNoteDur(0.6) }));
  const stackAt = notes.length * spacing + 0.3;
  events.push({ notes: [...notes], at: stackAt, dur: 1.2 });

  playSequence(events, {
    totalDur: stackAt + 1.4,
    onEnd: () => { melodyPlaying = false; },
  });
}

function replayBaseNote() {
  if (!gameActive || melodyPlaying) return;
  if (isProgEar()) {
    peReplay();
  } else if (gameMode === 'bass') {
    playCadence(bassCadenceChords, () => {
      roundStart = performance.now();
    });
  } else if (gameMode === 'chord') {
    playChordForMode(chordRoot, currentChordType.intervals, () => {
      roundStart = performance.now();
    });
  } else if (gameMode === 'harmonic') {
    playChord(harmonicRoot, SCALES[selectedScale].chord, () => {
      playMelody(melodyNotes, () => {
        updateDisplay();
        roundStart = performance.now();
      });
    });
  } else if (gameMode === 'scale') {
    // Replay: announce scale name + play root
    const scale = SCALES[currentScaleForSing];
    announceScale(scaleRoot, scale.name, () => {
      playNote(scaleRoot, 0.8);
      later(() => { roundStart = performance.now(); }, 1000);
    });
  } else if (gameMode === 'licks') {
    playLick(lickNotes, () => {
      updateDisplay();
      roundStart = performance.now();
    });
  } else if (gameMode === 'progression') {
    // Replay: play root note of current chord
    playNote(progCurrentRoot, 1.0);
    later(() => { roundStart = performance.now(); }, 1200);
  } else if (gameMode === 'melody') {
    playMelody(melodyNotes, () => {
      updateDisplay();
      roundStart = performance.now();
    });
  } else if (gameMode === 'target') {
    // Replay the current target note (single reference pitch)
    const t = targetSequence[targetSeqIndex];
    if (t) {
      playNote(t.midi, 0.8);
      later(() => { roundStart = performance.now(); }, 900);
    }
  } else {
    playNote(currentBaseMidi, 0.6);
    if (gameMode === 'instrument') {
      later(() => playNote(currentTargetMidi, 0.6), 500);
    }
  }
}
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && gameActive) {
    e.preventDefault();
    replayBaseNote();
  } else if ((e.key === 'x' || e.key === 'X') && gameActive) {
    // Skip / give-up: mark the current assignment as a mistake and move on.
    // Useful in mic modes when you know you blew it but the timer hasn't run out.
    e.preventDefault();
    skipCurrentAssignment();
  } else if (gameActive && isProgEar() && /^[1-9]$/.test(e.key)) {
    const v = peOrder[+e.key - 1];
    if (v !== undefined) { e.preventDefault(); peAnswer(v); }
  } else if (gameActive && isChordIdentify() && /^[1-9]$/.test(e.key)) {
    const idx = identifyOrder[+e.key - 1];
    if (idx !== undefined) { e.preventDefault(); answerIdentify(idx); }
  } else if (e.key === 'Escape' && document.getElementById('game').classList.contains('active')) {
    e.preventDefault();
    quitToMenu();
  } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && gameActive) {
    // Start the waiting assignment, or pause/resume listening mid-round
    e.preventDefault();
    toggleListening();
  }
});
document.getElementById('replayHint')?.addEventListener('click', replayBaseNote);
document.getElementById('skipHint')?.addEventListener('click', () => {
  if (gameActive) skipCurrentAssignment();
});
document.getElementById('continueHint')?.addEventListener('click', toggleListening);

function updatePianoHighlights(fromMidi, targetMidi, singingMidi) {
  // "Hide note to sing" also has to hide it on the keyboard — otherwise the
  // lit key is the answer, and the play-keyboard dock mirrors it too.
  if (HIDE_TARGET) targetMidi = null;
  document.querySelectorAll('.piano-key').forEach(k => {
    k.classList.remove('active-from', 'active-target', 'active-singing');
    const m = parseInt(k.dataset.midi);
    if (m === fromMidi) k.classList.add('active-from');
    if (m === targetMidi) k.classList.add('active-target');
    if (singingMidi !== null && m === singingMidi) k.classList.add('active-singing');
  });
}

// ── AUDIO ──
// ── PITCH DETECTION (Autocorrelation) ──
async function startMic() {
  // On mobile, try without constraints first if strict constraints fail
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
  } catch(e) {
    // Fallback for mobile browsers that reject those constraints
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  }
  micStream = stream;
  initAudio();
  // Resume AudioContext (required on mobile after user gesture)
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  stopPitchChain();
  micSource = audioCtx.createMediaStreamSource(micStream);
  // Larger window for better low-frequency resolution on high sample rate devices
  const sr = audioCtx.sampleRate;
  const size = sr > 44100 ? 8192 : 4096;
  const how = (await startPitchWorker(micSource, size)) ? 'worker' : (startPitchAnalyser(micSource, size), 'main thread');
  console.log('Mic started: sampleRate=' + sr + ', window=' + size + ', detection on ' + how);
}

// Detection normally runs in a Web Worker, fed by an AudioWorklet that taps
// the mic: neither the UI nor the audio thread does the maths. Where that
// isn't available (or fails to start) it falls back to an AnalyserNode read
// on the main thread every frame.
let micSource = null, pitchNode = null, pitchWorker = null;
let pitchLatest = null, pitchLatestAt = 0, pitchWorkletReady = false, pitchWatchdog = null;

async function startPitchWorker(source, size) {
  if (!audioCtx.audioWorklet || typeof Worker === 'undefined' || typeof AudioWorkletNode === 'undefined') return false;
  try {
    if (!pitchWorkletReady) {
      await audioCtx.audioWorklet.addModule('js/pitch-worklet.js');
      pitchWorkletReady = true;
    }
    const worker = new Worker('js/pitch-worker.js');
    const channel = new MessageChannel();
    worker.postMessage({ type: 'init', sampleRate: audioCtx.sampleRate, size, port: channel.port2 }, [channel.port2]);
    const node = new AudioWorkletNode(audioCtx, 'pitch-tap', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: 1, channelCountMode: 'explicit', // mic down-mixed to mono, like the analyser did
    });
    node.port.postMessage({ port: channel.port1 }, [channel.port1]);
    pitchLatest = null;
    pitchLatestAt = 0;
    worker.onmessage = e => { pitchLatest = e.data; pitchLatestAt = performance.now(); };
    const fallBack = why => {
      if (pitchWorker !== worker) return;
      console.warn('Pitch worker unavailable (' + why + ') — detecting on the main thread');
      teardownPitchWorker();
      if (micSource === source) startPitchAnalyser(source, size);
    };
    worker.onerror = e => { e.preventDefault && e.preventDefault(); fallBack('error'); };
    source.connect(node);
    node.connect(audioCtx.destination); // silent — but keeps the node pulled on every browser
    pitchWorker = worker;
    pitchNode = node;
    // Nothing heard back within a couple of seconds → something's blocked
    clearTimeout(pitchWatchdog);
    pitchWatchdog = setTimeout(() => { if (pitchWorker === worker && !pitchLatestAt) fallBack('no data'); }, 2500);
    return true;
  } catch (e) {
    console.warn('AudioWorklet pitch detection failed to start:', e);
    teardownPitchWorker();
    return false;
  }
}

function startPitchAnalyser(source, size) {
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = size;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  pitchBuffer = new Float32Array(analyser.fftSize);
}

function teardownPitchWorker() {
  clearTimeout(pitchWatchdog);
  if (pitchNode) { try { pitchNode.disconnect(); } catch (e) {} pitchNode = null; }
  if (pitchWorker) { pitchWorker.terminate(); pitchWorker = null; }
  pitchLatest = null;
  pitchLatestAt = 0;
}

function stopPitchChain() {
  teardownPitchWorker();
  if (analyser) { try { analyser.disconnect(); } catch (e) {} analyser = null; }
  if (micSource) { try { micSource.disconnect(); } catch (e) {} micSource = null; }
}

function stopMic() {
  stopPitchChain();
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
    micStream = null;
  }
}

function detectPitch() {
  if (pitchWorker) {
    // The worker's latest reading — ignored once stale (it reports ~45×/s)
    const r = pitchLatest;
    if (!r || performance.now() - pitchLatestAt > 250) return null;
    if (r.rms < RMS_THRESHOLD || r.freq === null || r.ratio < CONFIDENCE_THRESHOLD) return null;
    return r.freq;
  }
  if (!analyser) return null;
  analyser.getFloatTimeDomainData(pitchBuffer);

  // Check RMS to filter silence (lower threshold for mobile mics)
  let rms = 0;
  for (let i = 0; i < pitchBuffer.length; i++) rms += pitchBuffer[i] * pitchBuffer[i];
  rms = Math.sqrt(rms / pitchBuffer.length);
  if (rms < RMS_THRESHOLD) return null;

  // Autocorrelation — only over the lags the search below can use
  const SIZE = pitchBuffer.length;
  const sampleRate = audioCtx.sampleRate;
  const minLag = Math.floor(sampleRate / 600); // max ~600Hz
  const maxLag = Math.floor(sampleRate / 55);  // min ~55Hz
  const corr = new Float32Array(SIZE);
  for (let lag = 0; lag <= Math.min(SIZE - 1, maxLag + 1); lag++) {
    let sum = 0;
    for (let i = 0; i < SIZE - lag; i++) {
      sum += pitchBuffer[i] * pitchBuffer[i + lag];
    }
    corr[lag] = sum;
  }

  // Find first dip then peak
  let d = 0;
  while (d < maxLag && corr[d] > corr[d + 1]) d++;

  let maxVal = -1, maxIdx = -1;

  for (let i = Math.max(d, minLag); i < Math.min(SIZE - 1, maxLag); i++) {
    if (corr[i] > maxVal) {
      maxVal = corr[i];
      maxIdx = i;
    }
  }

  if (maxIdx === -1 || maxVal < 0.01) return null;

  // Parabolic interpolation for better accuracy
  const y1 = maxIdx > 0 ? corr[maxIdx - 1] : corr[maxIdx];
  const y2 = corr[maxIdx];
  const y3 = maxIdx < SIZE - 1 ? corr[maxIdx + 1] : corr[maxIdx];
  const shift = (y3 - y1) / (2 * (2 * y2 - y1 - y3));
  const refinedLag = maxIdx + (isFinite(shift) ? shift : 0);

  const freq = sampleRate / refinedLag;
  if (freq < 55 || freq > 600) return null;

  // Confidence check (relaxed for mobile mics)
  if (corr[maxIdx] / corr[0] < CONFIDENCE_THRESHOLD) return null;

  return freq;
}

// ── CHORD PLAYBACK ──
function speak(text, callback) {
  // If voice announcements are disabled, skip speech entirely
  if (!ANNOUNCE_VOICE) {
    if (callback) later(callback, 50);
    return;
  }
  const epoch = gameEpoch;
  // Cancel any queued speech to avoid pile-ups
  speechSynthesis.cancel();

  // Duck music volume during speech so voice is clearly heard. Ref-counted in
  // the engine: an overlapping announcement can't strand the mix quiet, and a
  // stale fallback timer can't un-duck one that's still talking.
  initAudio();
  duckAudio();

  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1;
  utter.pitch = 1;
  utter.volume = 1.0;

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    unduckAudio(); // restore music volume — even if the game was left meanwhile
    if (callback && epoch === gameEpoch) callback();
  };

  utter.onend = finish;
  utter.onerror = finish;
  speechSynthesis.speak(utter);

  // Fallback: if onend/onerror never fire (common on mobile)
  const estimatedMs = Math.max(1500, text.length * 100);
  setTimeout(finish, estimatedMs); // always runs: it un-ducks the mix
}

function announceScale(rootMidi, scaleName, callback) {
  const noteName = midiToName(rootMidi).replace('#', ' sharp').replace('b', ' flat');
  speak(`${noteName} ${scaleName}, ${scaleCurrentDir}`, callback);
}

function playChord(rootMidi, chordIntervals, callback) {
  melodyPlaying = true;
  const arpeggioSpacing = arpSpacing; // seconds — set by the Arpeggio Speed slider
  const holdDuration = arpNoteDur(1.2);

  // Arpeggio up, then the whole voicing stacked
  const events = chordIntervals.map((semitones, i) => ({
    notes: rootMidi + semitones,
    at: i * arpeggioSpacing,
    dur: holdDuration,
  }));
  const stackTime = chordIntervals.length * arpeggioSpacing;
  events.push({
    notes: chordIntervals.map(s => rootMidi + s),
    at: stackTime,
    dur: 1.0,
  });

  playSequence(events, {
    totalDur: stackTime + 1.2,
    onEnd: () => {
      melodyPlaying = false;
      if (callback) callback();
    },
  });
}

// ── HARMONIC MELODY GENERATION ──
function generateHarmonicMelody(length, rootMidi, scale) {
  // Build all valid MIDI notes in this scale within singable range
  const scaleTones = [];
  for (let octaveOffset = -24; octaveOffset <= 24; octaveOffset += 12) {
    for (const interval of scale.intervals) {
      const midi = rootMidi + octaveOffset + interval;
      if (midi >= getRangeAbsLow() && midi <= getRangeAbsHigh()) {
        scaleTones.push(midi);
      }
    }
  }
  const uniqueTones = [...new Set(scaleTones)].sort((a, b) => a - b);
  if (uniqueTones.length === 0) return [rootMidi];

  const notes = [];
  // Start on a random guide tone (1, 3, 5, 7, 9 of the scale)
  const guideDegrees = [0, 2, 4, 6]; // scale degree indices: 1st, 3rd, 5th, 7th
  // Add 9th (2nd degree up an octave concept, but just degree index 1)
  if (scale.intervals.length > 1) guideDegrees.push(1);
  // Pick a random guide tone and find it in our available tones
  const degIdx = guideDegrees[Math.floor(Math.random() * guideDegrees.length)];
  const guideInterval = scale.intervals[degIdx % scale.intervals.length];
  // Find the closest matching tone to rootMidi + guideInterval
  const guideTarget = rootMidi + guideInterval;
  let currentIdx = uniqueTones.findIndex(t => t === guideTarget);
  if (currentIdx === -1) {
    // Find nearest available tone
    let minDist = Infinity;
    uniqueTones.forEach((t, i) => {
      const d = Math.abs(t - guideTarget);
      if (d < minDist) { minDist = d; currentIdx = i; }
    });
  }
  if (currentIdx === -1) currentIdx = Math.floor(uniqueTones.length / 2);
  notes.push(uniqueTones[currentIdx]);

  for (let n = 1; n < length; n++) {
    // Move 1-3 scale steps, random direction (stepwise bias)
    const maxStep = Math.min(3, Math.floor(uniqueTones.length / 2));
    const step = Math.floor(Math.random() * maxStep) + 1;
    const dir = Math.random() < 0.5 ? 1 : -1;
    let newIdx = currentIdx + dir * step;
    newIdx = Math.max(0, Math.min(uniqueTones.length - 1, newIdx));
    // Avoid repeating same note
    if (newIdx === currentIdx && uniqueTones.length > 1) {
      newIdx = currentIdx + (currentIdx > 0 ? -1 : 1);
    }
    currentIdx = newIdx;
    notes.push(uniqueTones[currentIdx]);
  }
  return notes;
}

// ── MELODY HELPERS ──
function generateMelody(length) {
  const intervals = [...selectedIntervals].map(i => INTERVALS[i]);
  const dirs = [];
  if (dirUp) dirs.push(1);
  if (dirDown) dirs.push(-1);

  const notes = [];
  let note = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
  notes.push(note);

  for (let n = 1; n < length; n++) {
    let found = false;
    for (let attempts = 0; attempts < 50; attempts++) {
      const iv = intervals[Math.floor(Math.random() * intervals.length)];
      let d = dirs[Math.floor(Math.random() * dirs.length)];
      const target = note + d * iv.semitones;
      // Bias direction to stay in range
      if (target < getRangeLow() && d === -1 && dirs.includes(1)) d = 1;
      if (target > getRangeHigh() && d === 1 && dirs.includes(-1)) d = -1;
      const finalTarget = note + d * iv.semitones;
      if (finalTarget >= getRangeAbsLow() && finalTarget <= getRangeAbsHigh()) {
        note = finalTarget;
        notes.push(note);
        found = true;
        break;
      }
    }
    if (!found) {
      // Fallback
      const iv = intervals[0];
      const d = note > 52 ? -1 : 1;
      note = note + d * iv.semitones;
      notes.push(note);
    }
  }
  return notes;
}

function playMelody(notes, callback) {
  melodyPlaying = true;
  const spacing = 1.2; // seconds between notes
  const events = notes.map((midi, i) => ({ notes: midi, at: i * spacing, dur: 1 }));
  playSequence(events, {
    totalDur: notes.length * spacing,
    onNote: (ev, i) => {
      // Highlight current note on piano during playback
      updatePianoHighlights(null, ev.notes, null);
      document.getElementById('intervalDisplay').textContent = `Listen... ${i + 1}/${notes.length}`;
    },
    onEnd: () => {
      melodyPlaying = false;
      if (callback) callback();
    },
  });
}

function playLick(notes, callback) {
  melodyPlaying = true;
  // Eighth note duration from BPM: one beat = 60/BPM seconds, eighth = half a beat
  const eighth = (60 / lickBPM) / 2; // seconds
  // Swing ratios: straight = 1:1, swing = ~2:1 (triplet), hard = 3:1
  const swingRatio = lickFeel === 'hard' ? 0.75 : lickFeel === 'swing' ? 0.667 : 0.5;
  // Duration of each note (slightly shorter than spacing for articulation)
  const noteDur = eighth * 1.8;

  // Calculate timing for each note with swing. Handed to the audio clock in
  // one go — at 240 BPM an eighth is 125ms, and setTimeout drift used to eat
  // a chunk of that.
  const events = [];
  let t = 0;
  for (let i = 0; i < notes.length; i++) {
    events.push({ notes: notes[i], at: t, dur: noteDur });
    // Swing: long-short pattern on pairs of eighth notes
    t += i % 2 === 0
      ? eighth * 2 * swingRatio      // long
      : eighth * 2 * (1 - swingRatio); // short
  }

  playSequence(events, {
    totalDur: events[events.length - 1].at + eighth * 2,
    onNote: (ev, i) => {
      updatePianoHighlights(null, ev.notes, null);
      document.getElementById('intervalDisplay').textContent = `Listen... ${i + 1}/${notes.length}`;
    },
    onEnd: () => {
      melodyPlaying = false;
      if (callback) callback();
    },
  });
}

// ── CHORD MODE HELPERS ──
function pickChordRootFor(chordType) {
  // Pick any pitch class, then place the root in the right octave
  const pc = Math.floor(Math.random() * 12);
  if (isChordSing()) {
    return placeChordRootForSinging(pc, chordType);
  }
  return placeChordRoot(pc, chordType);
}

function placeChordRoot(pitchClass, chordType) {
  // Find the octave for this root where the voicing sits around middle C
  // Jazz rule: voicing should include or be near C4 (MIDI 60)
  const middleC = 60;
  let bestRoot = null;
  let bestDist = Infinity;
  for (let oct = 2; oct <= 6; oct++) {
    const root = pitchClass + oct * 12;
    const lowest = root + Math.min(...chordType.intervals);
    const highest = root + Math.max(...chordType.intervals);
    const center = (lowest + highest) / 2;
    const dist = Math.abs(center - middleC);
    if (dist < bestDist) {
      bestDist = dist;
      bestRoot = root;
    }
  }
  return bestRoot;
}

function placeChordRootForSinging(pitchClass, chordType) {
  // For singing: place voicing in the lower part of the vocal range
  // so all notes are comfortably singable
  const lo = CHORD_SING_LOW;
  const hi = CHORD_SING_HIGH;
  let bestRoot = null;
  let bestScore = Infinity;
  for (let oct = 1; oct <= 6; oct++) {
    const root = pitchClass + oct * 12;
    const lowest = root + Math.min(...chordType.intervals);
    const highest = root + Math.max(...chordType.intervals);
    // All notes must fit inside the singing range
    if (lowest < lo || highest > hi) continue;
    // Prefer placing at the lower end of the range
    const score = lowest - lo;
    if (score < bestScore) {
      bestScore = score;
      bestRoot = root;
    }
  }
  return bestRoot !== null ? bestRoot : placeChordRoot(pitchClass, chordType);
}

function chordFitsRoot(chordType, root) {
  // Always fits — we place voicings around middle C
  return true;
}

function chooseNextChord() {
  const indices = identifyPlayable();
  let candidates = indices;
  if (indices.length > 1 && currentChordType) {
    const lastIdx = CHORD_TYPES.indexOf(currentChordType);
    candidates = indices.filter(i => i !== lastIdx);
  }
  const idx = candidates[Math.floor(Math.random() * candidates.length)];
  currentChordType = CHORD_TYPES[idx];
  // Place voicing: around middle C for instruments, lower vocal range for singing
  chordRoot = isChordSing()
    ? placeChordRootForSinging(chordRoot % 12, currentChordType)
    : placeChordRoot(chordRoot % 12, currentChordType);
  chordTargetNotes = new Set(currentChordType.intervals.map(s => chordRoot + s));
  chordHitNotes = new Set();
  holdingForMidi = null;
  chordRoundId++;
  wrongTrackMidi = null;
  if (isChordIdentify()) resetIdentifyGrid();
  buildPiano(); // rebuild piano to fit this voicing
}

function updateChordPiano(singingMidi, heldMidiNotes) {
  // Only show target notes in voice modes (sing/call), and not at all when the
  // player has asked for the notes to be hidden
  const showTargets = isChordVoiceMode() && !HIDE_TARGET;
  document.querySelectorAll('.piano-key').forEach(k => {
    k.classList.remove('active-from', 'active-target', 'active-singing');
    const m = parseInt(k.dataset.midi);
    if (chordHitNotes.has(m)) k.classList.add('active-singing'); // green
    if (showTargets && chordTargetNotes.has(m)) k.classList.add('active-target'); // cyan — only in voice modes
    if (singingMidi !== null && m === singingMidi) k.classList.add('active-from'); // magenta = currently playing
    if (heldMidiNotes && heldMidiNotes.has(m)) k.classList.add('active-from'); // magenta = MIDI held
  });
  // Wrong notes sung on this chord, in red (cleared above with the others)
  const wrong = sungLogRound === chordRoundId ? sungLog.filter(e => !e.ok).map(e => e.midi) : [];
  document.querySelectorAll('.piano-key').forEach(k => {
    k.classList.toggle('active-wrong', wrong.includes(parseInt(k.dataset.midi)));
  });
}

// ── SUNG-NOTE LOG (chord mode) ──
// Every note you land while singing a chord, in order: chord tones you hit,
// and wrong notes held long enough to count. One mistake already spoils the
// round for scoring, so mistake detection stops there — this keeps logging,
// because seeing *what* you sang instead is how you learn from it.
let sungLog = [];           // [{ midi, name, ok }]
let sungLogRound = -1;      // which chord the log is about
let sungLogChord = null;    // { name, root } of that chord
let chordRoundId = 0;       // bumped for every new chord
let wrongTrackMidi = null;
let wrongTrackStart = 0;

const DEGREE_NAMES = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7'];

// Spell a note the way the degree implies, from the chord's root: in B the 5
// is F♯ and the ♭3 is D — not whatever sharp/flat the note happens to get
// elsewhere. The degree's number picks the letter; the pitch decides the
// accidental.
function spellFromRoot(rootName, degree, midi) {
  const LETTERS = 'CDEFGAB';
  const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const rootLetter = LETTERS.indexOf((rootName || '').charAt(0).toUpperCase());
  const num = parseInt(degree.replace(/[^0-9]/g, ''), 10);
  if (rootLetter < 0 || !num) return midiToName(midi);
  const letter = LETTERS[(rootLetter + num - 1) % 7];
  const pc = ((midi % 12) + 12) % 12;
  const diff = ((pc - NATURAL[letter] + 18) % 12) - 6; // -6..5, really -2..2
  if (Math.abs(diff) > 2) return midiToName(midi);
  const acc = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' }[diff];
  const octave = Math.floor((midi - diff) / 12) - 1;   // Cb4 is B3's pitch, but octave 4
  return `${letter}${acc}${octave}`;
}

function logSung(midi, ok) {
  if (sungLogRound !== chordRoundId) {
    // First note of a new chord: the old chord's log has had its moment
    sungLog = [];
    sungLogRound = chordRoundId;
    sungLogChord = { name: currentChordType.name, root: chordRoot, rootName: currentKeyDisplay };
  }
  if (sungLog.some(e => e.midi === midi && e.ok === ok)) return; // once per note
  // Right pitch class, wrong octave? Decided now, while the chord is current,
  // so the label survives into the "Last chord" review
  const pc = n => ((n % 12) + 12) % 12;
  const octave = !ok && [...chordTargetNotes, ...chordHitNotes].some(n => pc(n) === pc(midi));
  const deg = DEGREE_NAMES[(((midi - chordRoot) % 12) + 12) % 12];
  sungLog.push({ midi, ok, octave, name: spellFromRoot(currentKeyDisplay, deg, midi) });
  renderSungLog();
}

// A wrong note goes in the log once it's held as long as a mistake takes
function trackWrongNote(midi, onChordTone, now) {
  if (midi === null || onChordTone) { wrongTrackMidi = null; return; }
  if (wrongTrackMidi !== midi) { wrongTrackMidi = midi; wrongTrackStart = now; return; }
  if (now - wrongTrackStart >= MISTAKE_HOLD_REQUIRED) {
    logSung(midi, false);
    wrongTrackStart = Infinity; // logged; don't count the same held note again
  }
}

function renderSungLog() {
  const el = document.getElementById('sungLog');
  if (!el) return;
  const show = gameMode === 'chord' && !isChordIdentify() && sungLog.length > 0;
  if (!show) { el.style.display = 'none'; el.innerHTML = ''; return; }
  const stale = sungLogRound !== chordRoundId;
  const root = sungLogChord.root;
  const chips = sungLog.map(e => {
    const deg = DEGREE_NAMES[(((e.midi - root) % 12) + 12) % 12];
    const octave = e.octave;
    const cls = e.ok ? 'ok' : (octave ? 'bad octave' : 'bad');
    const tip = e.ok ? `Hit the ${deg}` : octave ? `Right note, wrong octave (${deg})` : `Wrong note: you sang the ${deg}`;
    return `<span class="sung-chip ${cls}" title="${tip}"><span class="sung-mark">${e.ok ? '✓' : '✗'}</span><b>${deg}</b> ${e.name}${octave ? '<span class="sung-oct">octave</span>' : ''}</span>`;
  }).join('');
  const label = stale ? `Last chord · ${sungLogChord.rootName} ${sungLogChord.name}` : 'You sang';
  el.innerHTML = `<span class="sung-label">${label}</span>${chips}`;
  el.classList.toggle('stale', stale);
  el.style.display = '';
}

// ── CHORD IDENTIFY ──
// You hear a chord and name it from the types you selected — answers come
// from buttons, not the mic. Roots are random, so two types with the same
// interval shape are literally the same sound (Major 2nd, Min7 RL-A and
// Guide 7/3/5 Minor are all 0-5-9 above their lowest note). Any of those
// counts as right; marking one of them wrong would punish a correct ear.
let identifyAnswered = false; // right answer given, next chord is coming
let identifyHeard = false;    // the current chord has started sounding — the
                              // next one is chosen ~1s before it plays, and a
                              // tap in that gap must not grade an unheard chord
let identifyOrder = [];       // selected chord-type indices, in button order
let hiScoreChordId = parseInt(localStorage.getItem('notechaser_hi_chord_id') || '0');
// Separate bests per Identify answer mode — naming a position is a different skill
const ID_BEST_KEY = { type: 'notechaser_hi_chord_id', position: 'notechaser_hi_chord_pos', quality: 'notechaser_hi_chord_qual' };
function identifyBest() { return parseInt(localStorage.getItem(ID_BEST_KEY[identifyAnswerBy]) || '0'); }

function chordShapeKey(ct) {
  const lo = Math.min(...ct.intervals);
  return ct.intervals.map(x => x - lo).sort((a, b) => a - b).join(',');
}

// What the answer buttons name:
//   'type'     — the chord type (any selected chord)
//   'position' — A / B / C only; you're told the quality
//   'quality'  — the quality only, positions mixed
// The last two play only the A/B/C position chords in the selection.
let identifyAnswerBy = 'type';

const POSITION_SPELLING = { A: '1 3 5 7', B: '1 7 3 5', C: '1 5 7 3' };

function setIdentifyAnswerBy(mode) {
  identifyAnswerBy = mode;
  document.querySelectorAll('.identify-by-btn').forEach(b => b.classList.toggle('selected', b.dataset.idby === mode));
  updateStartBtn();
}

// Chord indices the game may play: everything selected, or — when answering
// by position or quality — only the selected A/B/C position chords
function identifyPlayable() {
  const sel = [...selectedChords];
  if (!isChordIdentify() || identifyAnswerBy === 'type') return sel;
  return sel.filter(i => CHORD_TYPES[i].pos);
}

// answer: a chord index (as string or number), a position letter, or a quality
function identifyMatches(answer) {
  if (!currentChordType) return false;
  if (identifyAnswerBy === 'position') return String(answer) === currentChordType.pos;
  if (identifyAnswerBy === 'quality') return String(answer) === currentChordType.quality;
  return chordShapeKey(CHORD_TYPES[+answer]) === chordShapeKey(currentChordType);
}

function buildIdentifyGrid() {
  const grid = document.getElementById('identifyGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const playable = identifyPlayable().sort((a, b) => a - b);
  let answers; // [{ answer, label, sub }]
  if (identifyAnswerBy === 'position') {
    const present = new Set(playable.map(i => CHORD_TYPES[i].pos));
    answers = ['A', 'B', 'C'].filter(p => present.has(p))
      .map(p => ({ answer: p, label: `${p} position`, sub: POSITION_SPELLING[p] }));
  } else if (identifyAnswerBy === 'quality') {
    const seen = new Map();
    for (const i of playable) {
      const ct = CHORD_TYPES[i];
      if (!seen.has(ct.quality)) seen.set(ct.quality, ct.qualitySpoken || '');
    }
    answers = [...seen].map(([q, sp]) => ({ answer: q, label: q, sub: sp }));
  } else {
    answers = playable.map(i => ({ answer: String(i), label: CHORD_TYPES[i].name, sub: CHORD_TYPES[i].short }));
  }
  identifyOrder = answers.map(a => a.answer);
  answers.forEach((a, n) => {
    const btn = document.createElement('button');
    btn.className = 'identify-btn';
    btn.dataset.answer = a.answer;
    const key = n < 9 ? `<span class="identify-key">${n + 1}</span>` : '';
    btn.innerHTML = `${key}${a.label}<span class="chord-label">${a.sub}</span>`;
    btn.addEventListener('click', () => answerIdentify(a.answer));
    grid.appendChild(btn);
  });
}

function resetIdentifyGrid() {
  identifyAnswered = false;
  identifyHeard = false;
  document.querySelectorAll('.identify-btn').forEach(b => {
    b.classList.remove('wrong', 'correct', 'also', 'reveal');
    b.disabled = false;
  });
  renderMasteryDisplay();
}

// Light every button that matches the current chord, and show the voicing
function revealIdentify(chosen, cls) {
  identifyAnswered = true;
  document.querySelectorAll('.identify-btn').forEach(b => {
    const ans = b.dataset.answer;
    if (identifyMatches(ans)) b.classList.add(ans === String(chosen) ? cls : 'also');
  });
  chordHitNotes = new Set(chordTargetNotes);
  chordTargetNotes = new Set();
  updateChordPiano(null);
  document.getElementById('noteTarget').textContent = currentChordType.short;
  renderMasteryDisplay(); // safe to name it now
}

// Advance once the chord has finished sounding, so an early answer doesn't
// start the next chord on top of the current one.
function advanceIdentify(delay) {
  const go = () => {
    // Wait out the playback first: on the very first chord the game only
    // goes active once it finishes
    if (melodyPlaying) { later(go, 100); return; }
    if (!gameActive || !isChordIdentify()) return;
    onSuccess();
  };
  if (!WAIT_NEXT) { later(go, delay); return; }
  // Waiting: the reward has to come now, with the answer, not when you
  // eventually move on. The very first chord is answered before the game
  // goes active — hold off until it is, so the wait has somewhere to live.
  if (!currentRoundHasMistake) { celebrate(); celebratedEarly = true; }
  const hold = () => {
    if (!gameActive) { if (isChordIdentify()) later(hold, 100); return; }
    nextQuestion(go, 0);
  };
  hold();
}

function answerIdentify(answer) {
  answer = String(answer);
  // The game screen, not gameActive: the first chord plays before the game
  // goes active, and an answer during it should count like any other
  const onGameScreen = document.getElementById('game').classList.contains('active');
  if (!onGameScreen || !isChordIdentify() || identifyAnswered || !identifyHeard) return;
  if (!listenGateOpen()) armListening();
  if (identifyMatches(answer)) {
    revealIdentify(answer, 'correct');
    advanceIdentify(900);
  } else {
    const btn = [...document.querySelectorAll('.identify-btn')].find(b => b.dataset.answer === answer);
    if (btn) { btn.classList.add('wrong'); btn.disabled = true; }
    markAssignmentMistake(); // keep guessing — but the round no longer counts
  }
}

// ── PROGRESSION MODE HELPERS ──
let progChordRootDisplay = ''; // jazz-friendly name for current chord root

// Where chord i of the current progression is voiced. Normally around middle
// C; position drills keep the octave that moves the upper voices least from
// the previous chord, since a chord placed on its own can jump an octave and
// hide the voice leading the drill is about.
function progVoicedRoot(i) {
  const def = currentProgression.chords[i];
  const type = resolveChordType(def.chordName);
  const pc = (progKeyRoot + def.degRoot) % 12;
  let root = placeChordRoot(pc, type);
  if (currentProgression.cat === 'positions' && i > 0) {
    const prevType = resolveChordType(currentProgression.chords[i - 1].chordName);
    const prevRoot = progVoicedRoot(i - 1);
    const upper = (t, r) => t.intervals.slice(1).map(x => r + x).sort((a, b) => a - b);
    const prevUp = upper(prevType, prevRoot);
    let best = null;
    for (const r of [root - 12, root, root + 12]) {
      const up = upper(type, r);
      const move = up.reduce((sum, n, k) => sum + Math.abs(n - prevUp[k]), 0) + Math.abs(r - root) / 100;
      if (!best || move < best.move) best = { move, r };
    }
    root = best.r;
  }
  return root;
}

function setupProgChord() {
  const chordDef = currentProgression.chords[progChordIndex];
  progCurrentChordType = resolveChordType(chordDef.chordName);
  const chordRootPC = (progKeyRoot + chordDef.degRoot) % 12;
  progCurrentRoot = progVoicedRoot(progChordIndex);
  progTargetNotes = new Set(progCurrentChordType.intervals.map(s => progCurrentRoot + s));
  progHitNotes = new Set();
  progChordRootDisplay = jazzNoteName(chordRootPC);
}

function updateProgressionPiano() {
  document.querySelectorAll('.piano-key').forEach(k => {
    k.classList.remove('active-from', 'active-target', 'active-singing');
    const m = parseInt(k.dataset.midi);
    if (progHitNotes.has(m)) k.classList.add('active-singing');
    if (progTargetNotes.has(m)) k.classList.add('active-target');
    if (useMidi && midiHeldNotes.has(m)) k.classList.add('active-from');
  });
}

// ── BASS MODE HELPERS ──
function pickBassKey() {
  return Math.floor(Math.random() * 12);
}

function buildBassRound() {
  bassUseTypeB = Math.random() < 0.5;
  bassCadenceChords = [];
  bassNotes = [];
  bassIndex = 0;

  currentCadence.chords.forEach(chord => {
    const chordRootPC = (bassKeyRoot + chord.degRoot) % 12;

    // Bass note in octave 2 (MIDI 36-47)
    const bassNote = 36 + chordRootPC;
    bassNotes.push(bassNote);

    // Voicing: place around C4 area (MIDI 48+)
    const voicing = VOICINGS[chord.quality];
    const intervals = bassUseTypeB ? voicing.B : voicing.A;
    const voicingBase = 48 + chordRootPC;
    const voicingMidi = intervals.map(iv => voicingBase + iv);
    console.log(`Bass chord: ${chord.name}, root MIDI ${bassNote}, voicing MIDI ${voicingMidi}`);
    bassCadenceChords.push(voicingMidi);
  });
}

function playCadence(chordArrays, callback) {
  melodyPlaying = true;
  const chordDuration = 1.2;
  const chordSpacing = 1.5; // seconds

  playSequence(chordArrays.map((notes, i) => ({
    notes,
    at: i * chordSpacing,
    dur: chordDuration,
  })), {
    totalDur: chordArrays.length * chordSpacing,
    onEnd: () => {
      melodyPlaying = false;
      if (callback) callback();
    },
  });
}

function announceBassKey(pitchClass, isMinor, callback) {
  const name = speechify(currentKeyDisplay);
  const quality = isMinor ? 'minor' : 'major';
  speak(`${name} ${quality}`, callback);
}

function updateBassPiano(singingMidi) {
  document.querySelectorAll('.piano-key').forEach(k => {
    k.classList.remove('active-from', 'active-target', 'active-singing');
    const m = parseInt(k.dataset.midi);
    // Green for already-hit bass notes
    if (bassNotes.slice(0, bassIndex).includes(m)) k.classList.add('active-singing');
    // Cyan for current target
    if (!HIDE_TARGET && bassIndex < bassNotes.length && m === bassNotes[bassIndex]) k.classList.add('active-target');
    // Magenta for what user is currently playing
    if (singingMidi !== null && m === singingMidi) k.classList.add('active-from');
  });
}

// ── GAME LOGIC ──
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('settings').classList.remove('active');
  const progressEl = document.getElementById('progress');
  if (progressEl) progressEl.classList.remove('active');
  document.getElementById('settingsGear').style.display = id === 'setup' ? '' : 'none';
  const progressBtn = document.getElementById('progressBtn');
  if (progressBtn) progressBtn.style.display = id === 'setup' ? '' : 'none';
  document.getElementById(id).classList.add('active');
  document.querySelector('.header').classList.toggle('with-tools', id === 'setup');
  disarmGameBack();
  // The playable keyboard dock only rides along with the game screen
  if (typeof pkOnScreenChange === 'function') pkOnScreenChange(id);
}

function chooseNextChallenge() {
  const intervals = [...selectedIntervals].map(i => INTERVALS[i]);
  const dirs = [];
  if (intervalStyle === 'root') {
    dirs.push(1); // root mode: always up
  } else {
    if (dirUp) dirs.push(1);
    if (dirDown) dirs.push(-1);
  }

  // Root mode: don't skip oversized intervals — we match pitch class, so target can be
  // displayed high but the singer can sing the note at any octave.
  if (intervalStyle === 'root') {
    // Avoid repeating the exact same interval twice in a row when possible
    let iv = intervals[Math.floor(Math.random() * intervals.length)];
    if (intervals.length > 1 && currentInterval && iv === currentInterval) {
      for (let k = 0; k < 5 && iv === currentInterval; k++) {
        iv = intervals[Math.floor(Math.random() * intervals.length)];
      }
    }
    currentInterval = iv;
    currentDir = 1;
    currentTargetMidi = currentBaseMidi + iv.semitones;
    // If target shares pitch class with the root (octave interval), keep the same
    // enharmonic spelling as the base so "Bb3" → "Bb4", not "A#4".
    const samePC = (currentTargetMidi % 12) === (currentBaseMidi % 12);
    if (samePC && currentBaseName) {
      const letters = currentBaseName.replace(/-?\d+$/, '');
      const octave = Math.floor(currentTargetMidi / 12) - 1;
      currentTargetName = letters + octave;
    } else {
      currentTargetName = midiToNameJazz(currentTargetMidi);
    }
    return;
  }

  // Chain mode: try to pick a valid combo
  for (let attempts = 0; attempts < 50; attempts++) {
    const iv = intervals[Math.floor(Math.random() * intervals.length)];
    let d = dirs[Math.floor(Math.random() * dirs.length)];

    // Bias direction to stay in range
    const target = currentBaseMidi + d * iv.semitones;
    if (target < getRangeLow() && d === -1 && dirs.includes(1)) d = 1;
    if (target > getRangeHigh() && d === 1 && dirs.includes(-1)) d = -1;

    const finalTarget = currentBaseMidi + d * iv.semitones;
    if (finalTarget >= getRangeAbsLow() && finalTarget <= getRangeAbsHigh()) {
      currentInterval = iv;
      currentDir = d;
      currentTargetMidi = finalTarget;
      currentTargetName = midiToNameJazz(currentTargetMidi);
      return;
    }
  }

  // Fallback: just pick something in range
  const iv = intervals[0];
  currentDir = currentBaseMidi > 48 ? -1 : 1;
  currentInterval = iv;
  currentTargetMidi = currentBaseMidi + currentDir * iv.semitones;
  currentTargetName = midiToNameJazz(currentTargetMidi);
}

// Pick a low root that gives headroom for jazz intervals (up to 21 semitones / 13th)
function pickRootBaseMidi() {
  // Stay in the lower third of the available range so large intervals fit comfortably
  const lo = getRangeAbsLow();
  const hi = getRangeAbsHigh();
  // Prefer the bottom octave (or less, if the range is small)
  const span = Math.min(12, Math.max(1, hi - lo));
  return lo + Math.floor(Math.random() * (span + 1));
}

function updateDisplay() {
  const dirLabel = currentDir > 0 ? 'Up' : 'Down';
  document.getElementById('scoreDisplay').textContent = score;
  document.getElementById('hiScoreGame').textContent = `BEST: ${hiScore}`;
  // Hide answer button by default; chord mode will show it for sing
  document.getElementById('answerBtn').style.display = 'none';
  setNoteBoxLabels('From', 'Sing');
  document.getElementById('game').classList.toggle('identify-mode', isChordIdentify() || isProgEar());
  peRenderSlots();
  // Refresh the overlearning mastery ticker for the current assignment
  renderMasteryDisplay();
  updateContinueHint();
  renderSungLog();

  if (isProgEar()) {
    document.getElementById('hiScoreGame').textContent = `BEST: ${peBest()}`;
    peRender();
  } else if (gameMode === 'bass') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreBass}`;
    const isSingle = currentCadence.chords.length === 1;
    const chordName = currentCadence.chords[bassIndex] ? currentCadence.chords[bassIndex].name : '✓';
    document.getElementById('intervalDisplay').textContent = isSingle
      ? `${chordName}`
      : `${currentCadence.name} — ${chordName} (${bassIndex + 1}/${bassNotes.length})`;
    document.getElementById('noteFrom').textContent = `Key: ${currentKeyDisplay}`;
    document.getElementById('noteTarget').textContent = bassIndex >= bassNotes.length
      ? '✓'
      : (HIDE_TARGET ? '?' : midiToName(bassNotes[bassIndex]));
    document.getElementById('arrowDir').innerHTML = '&#127928;';
    document.getElementById('replayHint').innerHTML = isSingle
      ? 'Press <kbd>SPACE</kbd> or tap here to replay chord'
      : 'Press <kbd>SPACE</kbd> or tap here to replay cadence';
    updateBassPiano(null);
  } else if (gameMode === 'chord' && isChordIdentify()) {
    document.getElementById('hiScoreGame').textContent = `BEST: ${identifyBest()}`;
    document.getElementById('intervalDisplay').textContent =
      identifyAnswerBy === 'position' ? `${currentChordType.quality} — which position?`
      : identifyAnswerBy === 'quality' ? 'Which quality?'
      : 'Which chord is this?';
    setNoteBoxLabels('Choices', 'Answer');
    document.getElementById('noteFrom').textContent = identifyOrder.length;
    document.getElementById('noteTarget').textContent = identifyAnswered ? currentChordType.short : '?';
    document.getElementById('arrowDir').innerHTML = '&#127911;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay';
    updateChordPiano(null);
  } else if (gameMode === 'chord') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreChord}`;
    const remaining = chordTargetNotes.size;
    const total = currentChordType.intervals.length;
    if (isChordVoiceMode()) {
      document.getElementById('intervalDisplay').textContent = `${currentChordType.name} — ${remaining} note${remaining !== 1 ? 's' : ''} left`;
      document.getElementById('noteFrom').textContent = `Root: ${currentKeyDisplay}`;
    } else {
      document.getElementById('intervalDisplay').textContent = `${remaining} note${remaining !== 1 ? 's' : ''} left`;
      document.getElementById('noteFrom').textContent = `Root: ${currentKeyDisplay}`;
    }
    document.getElementById('noteTarget').textContent = `${chordHitNotes.size}/${total}`;
    document.getElementById('arrowDir').innerHTML = '&#127927;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay chord';
    document.getElementById('answerBtn').style.display = isChordVoiceMode() ? '' : 'none';
    updateChordPiano(null);
  } else if (gameMode === 'melody' || gameMode === 'harmonic') {
    const hi = gameMode === 'harmonic' ? hiScoreHarmonic : hiScoreMelody;
    document.getElementById('hiScoreGame').textContent = `BEST: ${hi}`;
    if (gameMode === 'harmonic') {
      const scale = SCALES[selectedScale];
      document.getElementById('intervalDisplay').textContent = `${scale.name} | Note ${melodyIndex + 1} / ${melodyNotes.length}`;
      document.getElementById('noteFrom').textContent = `${midiToNoteLetter(harmonicRoot)} ${scale.chordName}`;
    } else {
      document.getElementById('intervalDisplay').textContent = `Note ${melodyIndex + 1} / ${melodyNotes.length}`;
      document.getElementById('noteFrom').textContent = `Rd: ${melodyRound + 1}`;
    }
    document.getElementById('noteTarget').textContent = HIDE_TARGET ? '?' : midiToName(melodyNotes[melodyIndex]);
    document.getElementById('arrowDir').innerHTML = '&#127926;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to hear ' + (gameMode === 'harmonic' ? 'chord + melody' : 'melody') + ' again';
    updatePianoHighlights(null, melodyNotes[melodyIndex], null);
  } else if (gameMode === 'scale') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreScale}`;
    const scale = SCALES[currentScaleForSing];
    const dirArrow = scaleCurrentDir === 'down' ? '↓' : scaleCurrentDir === 'up and down' ? '↕' : '↑';
    document.getElementById('intervalDisplay').textContent = `${scale.name} ${dirArrow} — Note ${scaleNoteIndex + 1} / ${scaleNotes.length}`;
    document.getElementById('noteFrom').textContent = `Root: ${midiToName(scaleRoot)}`;
    document.getElementById('noteTarget').textContent = HIDE_TARGET ? '?' : midiToName(scaleNotes[scaleNoteIndex]);
    document.getElementById('arrowDir').innerHTML = '&#127925;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to hear scale again';
    updatePianoHighlights(null, scaleNotes[scaleNoteIndex], null);
  } else if (gameMode === 'licks') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreLick}`;
    document.getElementById('intervalDisplay').textContent = `${currentLick.name} in ${currentKeyDisplay} — Note ${lickNoteIndex + 1} / ${lickNotes.length}`;
    document.getElementById('noteFrom').textContent = `Key: ${currentKeyDisplay}`;
    document.getElementById('noteTarget').textContent = HIDE_TARGET ? '?' : midiToName(lickNotes[lickNoteIndex]);
    document.getElementById('arrowDir').innerHTML = '&#127927;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay lick';
    updatePianoHighlights(null, lickNotes[lickNoteIndex], null);
  } else if (gameMode === 'target') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreTarget}`;
    const t = targetSequence[targetSeqIndex];
    if (t) {
      const rootPc = ((t.cardRoot % 12) + 12) % 12;
      const rootName = jazzNoteName(rootPc);
      const totalCards = targetCountPerRound;
      document.getElementById('intervalDisplay').textContent = `Target Notes · Card ${t.cardIdx + 1}/${totalCards}`;
      document.getElementById('noteFrom').textContent = `${rootName} ${targetQuality} · ${t.cardPattern}`;
      document.getElementById('noteTarget').textContent = `${t.degree} → ${HIDE_TARGET ? '?' : midiToName(t.midi)}`;
    }
    document.getElementById('arrowDir').innerHTML = '&#127919;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay current note';
    updatePianoHighlights(null, t ? t.midi : null, null);
  } else if (gameMode === 'progression') {
    document.getElementById('hiScoreGame').textContent = `BEST: ${hiScoreProgression}`;
    const chordDef = currentProgression.chords[progChordIndex];
    document.getElementById('intervalDisplay').textContent = `${currentProgression.name} in ${currentKeyDisplay}`;
    document.getElementById('noteFrom').textContent = `Chord ${progChordIndex + 1}/${currentProgression.chords.length}: ${chordDef.chordName}`;
    document.getElementById('noteTarget').textContent = `${progChordRootDisplay} root`;
    document.getElementById('arrowDir').innerHTML = '&#127929;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to hear root';
    document.getElementById('answerBtn').style.display = '';
    updateProgressionPiano();
  } else if (gameMode === 'instrument') {
    document.getElementById('intervalDisplay').textContent = 'Listen & Play';
    document.getElementById('noteFrom').textContent = '?';
    document.getElementById('noteTarget').textContent = '?';
    document.getElementById('arrowDir').innerHTML = '&#127911;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay both notes';
    updatePianoHighlights(null, null, null);
  } else {
    const styleTag = intervalStyle === 'root' ? ' · Root' : '';
    document.getElementById('intervalDisplay').textContent = `${currentInterval.name} ${dirLabel}${styleTag}`;
    document.getElementById('noteFrom').textContent = currentBaseName || midiToNameJazz(currentBaseMidi);
    document.getElementById('noteTarget').textContent = HIDE_TARGET ? '?' : (currentTargetName || midiToNameJazz(currentTargetMidi));
    document.getElementById('arrowDir').innerHTML = currentDir > 0 ? '&#9650;' : '&#9660;';
    document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay base note';
    updatePianoHighlights(currentBaseMidi, currentTargetMidi, null);
  }
}

function setNoteBoxLabels(from, to) {
  const labels = document.querySelectorAll('.note-box-label');
  if (labels[0] && labels[0].textContent !== from) labels[0].textContent = from;
  if (labels[1] && labels[1].textContent !== to) labels[1].textContent = to;
}

function updateTimeLabel() {
  const v = document.getElementById('timeSlider').value;
  document.getElementById('timeLabel').textContent = v + 's';
}

function setMelodySpeed(speed) {
  melodySpeed = speed;
  document.querySelectorAll('.speed-btn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.speed) === speed);
  });
}

function setChordPlayback(mode) {
  chordPlayback = mode;
  document.querySelectorAll('.chord-play-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.cplay === mode);
  });
  refreshInputHint();
  const idRow = document.getElementById('identifyByRow');
  if (idRow) idRow.style.display = mode === 'identify' ? '' : 'none';
  updateStartBtn();
  if (gameMode === 'chord') buildPiano();
}

function playChordForMode(rootMidi, intervals, callback) {
  if (chordPlayback === 'sing' || chordPlayback === 'call') {
    // Sing mode — voice-announce chord name, play only the root
    melodyPlaying = true;
    const rootLabel = speechify(currentKeyDisplay);
    const spokenName = speechify(currentChordType.name);
    const chordLabel = rootLabel + ' ' + spokenName;
    speak(chordLabel, () => {
      if (AUTO_PLAY_INTRO) {
        playNote(rootMidi, 1.0);
        later(() => {
          melodyPlaying = false;
          if (callback) callback();
        }, 1200);
      } else {
        melodyPlaying = false;
        if (callback) callback();
      }
    });
  } else if (chordPlayback === 'identify') {
    // Block chord first — that's the sound being named — then broken up so
    // the individual tones can be checked. Answering opens as it starts —
    // a fast ear doesn't have to sit through the arpeggio.
    melodyPlaying = true;
    identifyHeard = true;
    const notes = intervals.map(s => rootMidi + s);
    const events = [{ notes, at: 0, dur: 1.3 }];
    notes.forEach((m, i) => events.push({ notes: m, at: 1.5 + i * arpSpacing, dur: arpNoteDur(0.9) }));
    playSequence(events, {
      totalDur: 1.5 + notes.length * arpSpacing + Math.max(0.6, arpSpacing),
      onEnd: () => {
        melodyPlaying = false;
        if (callback) callback();
      },
    });
  } else if (chordPlayback === 'stack') {
    // Stack only — play all notes simultaneously
    melodyPlaying = true;
    playSequence([{ notes: intervals.map(s => rootMidi + s), at: 0, dur: 1.5 }], {
      totalDur: 1.7,
      onEnd: () => {
        melodyPlaying = false;
        if (callback) callback();
      },
    });
  } else {
    // Arpeggio + stack (existing behavior)
    playChord(rootMidi, intervals, callback);
  }
}

async function startGame() {
  gameEpoch++; // nothing left over from a previous game can fire into this one
  TIMEOUT = parseInt(document.getElementById('timeSlider').value) * 1000;
  inputHintNotice = '';
  // Rebind MIDI out if the device was plugged in after the page loaded
  if (MIDI_OUT_CFG.id && !midiOutActive()) await configureMidiOut(MIDI_OUT_CFG);

  if (isChordIdentify() || isProgEar()) {
    initAudio(); // answers come from the buttons — nothing to listen to
  } else if (useMidi) {
    const ok = await initMidi();
    if (!ok) return;
    midiHeldNotes.clear();
    initAudio();
  } else {
    try {
      await startMic();
    } catch (e) {
      alert('Microphone access is required for NoteChaser. Please allow mic access and try again.');
      return;
    }
    initAudio();
  }

  // Ensure speech is warmed up (in case setMode wasn't tapped)
  warmUpSpeech();

  score = 0;
  holdStart = 0;
  sungLog = [];        // a new game starts with a clean log
  sungLogRound = -1;
  listenPaused = false;
  awaitingContinue = MANUAL_ADVANCE; // first assignment waits for you too
  pendingNext = null;
  celebratedEarly = false;

  document.getElementById('streakDots').innerHTML = '';
  document.getElementById('holdProgress').style.width = '0%';
  document.getElementById('singingNote').innerHTML = '&nbsp;';

  beginAssignmentAttempt(); // first round of the game starts clean
  showScreen('game');

  if (isProgEar()) {
    peStartGame(); // name the progression / roots / positions (js/progear.js)
  } else if (gameMode === 'bass') {
    bassKeyRoot = pickBassKey();
    currentKeyDisplay = jazzNoteName(bassKeyRoot);
    const indices = [...selectedCadences];
    currentCadence = CADENCES[indices[Math.floor(Math.random() * indices.length)]];
    score = 0;
    buildPiano();
    buildBassRound();
    updateDisplay();

    const beginGame = () => {
      updateDisplay();
      gameActive = true;
      roundStart = performance.now();
      gameLoop();
    };
    const startListening = () => {
      if (AUTO_PLAY_INTRO) {
        playCadence(bassCadenceChords, beginGame);
      } else {
        beginGame();
      }
    };

    later(() => {
      if (bassAnnounceKey) {
        const isMinor = currentCadence.cat === 'minor' || currentCadence.name === 'Im7';
        announceBassKey(bassKeyRoot, isMinor, startListening);
      } else {
        startListening();
      }
    }, 400);
  } else if (gameMode === 'chord') {
    chordRoot = Math.floor(Math.random() * 12); // random pitch class
    currentKeyDisplay = jazzNoteName(chordRoot);
    currentChordType = null;
    chordRoundsOnRoot = 0;
    score = 0;
    if (isChordIdentify()) buildIdentifyGrid();
    chooseNextChord(); // picks chord + places root around middle C + builds piano
    updateDisplay();

    later(() => {
      const beginGame = () => {
        gameActive = true;
        roundStart = performance.now();
        gameLoop();
      };
      if (chordPlayback === 'sing' || chordPlayback === 'call' || chordPlayback === 'identify') {
        // sing/call always calls playChordForMode — it handles the
        // auto-play toggle for the root note internally, but still speaks.
        // Identify always plays: hearing the chord IS the assignment.
        playChordForMode(chordRoot, currentChordType.intervals, beginGame);
      } else if (AUTO_PLAY_INTRO) {
        speak(speechify(currentKeyDisplay), () => {
          playChordForMode(chordRoot, currentChordType.intervals, beginGame);
        });
      } else {
        speak(speechify(currentKeyDisplay), beginGame);
      }
    }, 400);
  } else if (gameMode === 'progression') {
    score = 0;
    progChordIndex = 0;
    progKeyRoot = Math.floor(Math.random() * 12);
    currentKeyDisplay = jazzNoteName(progKeyRoot);
    // Pick random progression
    const progIndices = [...selectedProgressions];
    currentProgression = PROGRESSIONS[progIndices[Math.floor(Math.random() * progIndices.length)]];
    setupProgChord();
    buildPiano();
    updateDisplay();

    later(() => {
      // Announce progression name and key
      speak(`${speechify(currentProgression.name)}, in ${speechify(currentKeyDisplay)}`, () => {
        const beginGame = () => {
          gameActive = true;
          roundStart = performance.now();
          gameLoop();
        };
        if (AUTO_PLAY_INTRO) {
          playNote(progCurrentRoot, 1.0);
          later(beginGame, 1200);
        } else {
          beginGame();
        }
      });
    }, 400);
  } else if (gameMode === 'scale') {
    score = 0;
    scaleNoteIndex = 0;
    // Pick random scale from selection
    const scaleIndices = [...selectedScalesForSing];
    currentScaleForSing = scaleIndices[Math.floor(Math.random() * scaleIndices.length)];
    const scale = SCALES[currentScaleForSing];
    // Pick root within vocal range
    scaleRoot = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
    scaleNotes = buildScaleNotes(scaleRoot, scale);
    buildPiano();
    updateDisplay();

    later(() => {
      announceScale(scaleRoot, scale.name, () => {
        const beginGame = () => {
          gameActive = true;
          roundStart = performance.now();
          gameLoop();
        };
        if (AUTO_PLAY_INTRO) {
          playNote(scaleRoot, 0.8);
          later(beginGame, 1000);
        } else {
          beginGame();
        }
      });
    }, 400);
  } else if (gameMode === 'licks') {
    score = 0;
    lickNoteIndex = 0;
    lickKeysPlayed = 0;
    lickKeyOrder = shuffleKeys();
    lickKeyIndex = 0;
    currentKeyDisplay = jazzNoteName(lickKeyOrder[0]);
    // Pick first lick
    const lickIndices = [...selectedLicks];
    currentLick = LICKS[lickIndices[Math.floor(Math.random() * lickIndices.length)]];
    lickRoot = pickLickRoot(lickKeyOrder[0]);
    lickNotes = buildLickNotes(currentLick, lickRoot);
    buildPiano();
    updateDisplay();

    later(() => {
      speak(`${currentLick.name}, in ${speechify(currentKeyDisplay)}`, () => {
        const beginGame = () => {
          updateDisplay();
          gameActive = true;
          roundStart = performance.now();
          gameLoop();
        };
        if (AUTO_PLAY_INTRO) {
          playLick(lickNotes, beginGame);
        } else {
          beginGame();
        }
      });
    }, 400);
  } else if (gameMode === 'target') {
    score = 0;
    targetSeqIndex = 0;
    targetSequence = generateTargetSequence(targetCountPerRound);
    buildPiano();
    updateDisplay();

    later(() => {
      const beginGame = () => {
        gameActive = true;
        roundStart = performance.now();
        gameLoop();
      };
      // Intro: speak first chord root + quality, then play the first note as a pitch reference
      const first = targetSequence[0];
      const rootPc = ((first.cardRoot % 12) + 12) % 12;
      const rootName = jazzNoteName(rootPc);
      currentKeyDisplay = rootName;
      speak(`${speechify(rootName)} ${targetQuality}`, () => {
        if (AUTO_PLAY_INTRO) {
          playNote(first.midi, 0.8);
          later(beginGame, 1000);
        } else {
          beginGame();
        }
      });
    }, 400);
  } else if (gameMode === 'melody' || gameMode === 'harmonic') {
    melodyLength = 2;
    melodyRound = 0;
    melodyIndex = 0;

    if (gameMode === 'harmonic') {
      harmonicRoot = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
      melodyNotes = generateHarmonicMelody(melodyLength, harmonicRoot, SCALES[selectedScale]);
    } else {
      melodyNotes = generateMelody(melodyLength);
    }

    score = 0;
    buildPiano(); // rebuild piano for mode's range
    updateDisplay();

    const beginMelodyGame = () => {
      updateDisplay();
      gameActive = true;
      roundStart = performance.now();
      gameLoop();
    };
    const startListening = () => {
      if (AUTO_PLAY_INTRO) {
        playMelody(melodyNotes, beginMelodyGame);
      } else {
        beginMelodyGame();
      }
    };

    later(() => {
      if (gameMode === 'harmonic') {
        // Announce scale name, then play chord, then start
        announceScale(harmonicRoot, SCALES[selectedScale].name, () => {
          if (AUTO_PLAY_INTRO) {
            playChord(harmonicRoot, SCALES[selectedScale].chord, startListening);
          } else {
            startListening();
          }
        });
      } else {
        startListening();
      }
    }, 400);
  } else {
    if (intervalStyle === 'root') {
      currentBaseMidi = pickRootBaseMidi();
      intervalRoundsOnRoot = 0;
    } else {
      currentBaseMidi = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
    }
    currentBaseName = midiToNameJazz(currentBaseMidi);
    buildPiano(); // rebuild piano for mode's range
    chooseNextChallenge();
    updateDisplay();

    // Play notes
    if (AUTO_PLAY_INTRO) {
      later(() => {
        playNote(currentBaseMidi);
        if (gameMode === 'instrument') {
          later(() => playNote(currentTargetMidi), 500);
        }
      }, 300);
    }

    gameActive = true;
    roundStart = performance.now();
    gameLoop();
  }
}

function gameLoop() {
  if (!gameActive) return;

  const now = performance.now();

  // Gate shut: the assignment hasn't started yet. Freeze the clock, ignore the
  // mic completely — a note still ringing from the last answer must not count.
  if (!listenGateOpen()) {
    roundStart = now;
    document.getElementById('timerBar').style.width = '100%';
    document.getElementById('holdProgress').style.width = '0%';
    updateContinueHint();
    animFrame = requestAnimationFrame(gameLoop);
    return;
  }
  updateContinueHint();

  const elapsed = now - roundStart;

  // Timer bar
  const pct = Math.max(0, 1 - elapsed / TIMEOUT);
  document.getElementById('timerBar').style.width = (pct * 100) + '%';

  // Timeout — except in a test, which is about getting it right, not fast
  if (elapsed > TIMEOUT && !(isProgEar() && peTestLength)) {
    endGame();
    return;
  }

  // Echo the display piano's highlights onto the playable keyboard
  if (typeof pkMirrorHighlights === 'function') pkMirrorHighlights();

  // Don't detect pitch while melody is playing back
  if (melodyPlaying) {
    animFrame = requestAnimationFrame(gameLoop);
    return;
  }

  // Same while the on-screen keyboard is sounding — otherwise the mic hears it
  // and scores the keyboard instead of the singer.
  if (typeof playKeyboardMuting === 'function' && playKeyboardMuting()) {
    animFrame = requestAnimationFrame(gameLoop);
    return;
  }

  // Identify / progressions by ear: answers come from the buttons
  if (isChordIdentify() || isProgEar()) {
    animFrame = requestAnimationFrame(gameLoop);
    return;
  }

  // MIDI mode: detection happens via MIDI callbacks, just keep timer running
  if (useMidi) {
    animFrame = requestAnimationFrame(gameLoop);
    return;
  }

  // Pitch detection
  const freq = detectPitch();
  const needle = document.getElementById('pitchNeedle');
  const singingEl = document.getElementById('singingNote');
  const holdBar = document.getElementById('holdProgress');

  if (freq) {
    const midi = freqToMidi(freq);
    const roundedMidi = Math.round(midi);
    const noteName = midiToName(roundedMidi);

    if (gameMode === 'bass') {
      // Bass mode: match pitch class — accept any octave for singing
      const targetMidi = bassNotes[bassIndex];
      const targetPC = targetMidi % 12;
      const sungPC = midi % 12;
      let pcDiff = sungPC - targetPC;
      if (pcDiff > 6) pcDiff -= 12;
      if (pcDiff < -6) pcDiff += 12;
      const centsOff = pcDiff * 100;
      const needlePos = 50 + (centsOff / 400) * 100;
      needle.style.left = Math.max(2, Math.min(98, needlePos)) + '%';
      const absCents = Math.abs(centsOff);
      needle.className = absCents < CENTS_TOLERANCE ? 'pitch-needle' : absCents < CENTS_TOLERANCE * 2 ? 'pitch-needle close' : 'pitch-needle off-pitch';
      singingEl.innerHTML = `You: <span>${noteName}</span>`;
      updateBassPiano(roundedMidi);
      mistakeHoldCheck(roundedMidi, absCents < CENTS_TOLERANCE, now);

      if (absCents < CENTS_TOLERANCE) {
        if (holdStart === 0) holdStart = now;
        const held = now - holdStart;
        holdBar.style.width = Math.min(100, (held / HOLD_REQUIRED) * 100) + '%';
        if (held >= HOLD_REQUIRED) {
          // Bass note confirmed — commit this bass note's progress first.
          commitAssignmentResult(false);
          bassIndex++;
          holdStart = 0;
          holdBar.style.width = '0%';
          playChordConfirmBeep();
          updateDisplay();
          if (bassIndex >= bassNotes.length) {
            onSuccess();
            return;
          }
          beginAssignmentAttempt();
        }
      } else {
        holdStart = 0;
        holdBar.style.width = '0%';
      }
    } else if (gameMode === 'chord') {
      // Chord mode: match against any remaining target note
      let bestTarget = null;
      let bestCents = Infinity;
      for (const t of chordTargetNotes) {
        const c = Math.abs((midi - t) * 100);
        if (c < bestCents) { bestCents = c; bestTarget = t; }
      }

      const centsOff = bestTarget !== null ? (midi - bestTarget) * 100 : 999;
      const needlePos = 50 + (centsOff / 400) * 100;
      needle.style.left = Math.max(2, Math.min(98, needlePos)) + '%';
      const absCents = Math.abs(centsOff);
      needle.className = absCents < CENTS_TOLERANCE ? 'pitch-needle' : absCents < CENTS_TOLERANCE * 2 ? 'pitch-needle close' : 'pitch-needle off-pitch';
      singingEl.innerHTML = `You: <span>${noteName}</span>`;
      updateChordPiano(roundedMidi);

      // Mistake detection: off ALL chord notes (target + already-hit) when sustained.
      // Sitting on a note the singer already nailed is still legit; we only flag
      // a pitch held outside every chord tone.
      let onAnyChordTone = false;
      for (const t of chordTargetNotes) { if (Math.abs((midi - t) * 100) < CENTS_TOLERANCE) { onAnyChordTone = true; break; } }
      if (!onAnyChordTone) {
        for (const t of chordHitNotes) { if (Math.abs((midi - t) * 100) < CENTS_TOLERANCE) { onAnyChordTone = true; break; } }
      }
      mistakeHoldCheck(roundedMidi, onAnyChordTone, now);
      trackWrongNote(roundedMidi, onAnyChordTone, now);

      if (absCents < CENTS_TOLERANCE && bestTarget !== null) {
        if (holdingForMidi !== bestTarget) { holdStart = now; holdingForMidi = bestTarget; }
        const held = now - holdStart;
        holdBar.style.width = Math.min(100, (held / HOLD_REQUIRED) * 100) + '%';
        if (held >= HOLD_REQUIRED) {
          // Note confirmed!
          chordTargetNotes.delete(bestTarget);
          chordHitNotes.add(bestTarget);
          logSung(bestTarget, true);
          holdStart = 0;
          holdingForMidi = null;
          holdBar.style.width = '0%';
          playChordConfirmBeep();
          updateDisplay();
          if (chordTargetNotes.size === 0) {
            onSuccess();
            return;
          }
        }
      } else {
        holdStart = 0;
        holdingForMidi = null;
        holdBar.style.width = '0%';
      }
    } else {
      // All other modes: single target
      const targetMidi = gameMode === 'licks' ? lickNotes[lickNoteIndex]
        : gameMode === 'scale' ? scaleNotes[scaleNoteIndex]
        : (gameMode === 'melody' || gameMode === 'harmonic') ? melodyNotes[melodyIndex]
        : gameMode === 'target' ? (targetSequence[targetSeqIndex] ? targetSequence[targetSeqIndex].midi : 0)
        : currentTargetMidi;
      // In voice mode with root-style intervals, match pitch class (any octave).
      // This lets singers nail a b13 or 13 by singing the correct pitch class at a reachable octave.
      let centsOff;
      if (gameMode === 'voice' && intervalStyle === 'root') {
        let pcDiff = ((midi - targetMidi) % 12 + 12) % 12;
        if (pcDiff > 6) pcDiff -= 12;
        centsOff = pcDiff * 100;
      } else {
        centsOff = (midi - targetMidi) * 100;
      }
      const needlePos = 50 + (centsOff / 400) * 100;
      const clampedPos = Math.max(2, Math.min(98, needlePos));
      needle.style.left = clampedPos + '%';

      const absCents = Math.abs(centsOff);
      if (absCents < CENTS_TOLERANCE) {
        needle.className = 'pitch-needle';
      } else if (absCents < CENTS_TOLERANCE * 2) {
        needle.className = 'pitch-needle close';
      } else {
        needle.className = 'pitch-needle off-pitch';
      }

      singingEl.innerHTML = `You: <span>${noteName}</span>`;
      if (gameMode === 'instrument') {
        updatePianoHighlights(null, null, roundedMidi);
      } else if (gameMode === 'licks' || gameMode === 'scale' || gameMode === 'melody' || gameMode === 'harmonic' || gameMode === 'target') {
        updatePianoHighlights(null, targetMidi, roundedMidi);
      } else {
        updatePianoHighlights(currentBaseMidi, currentTargetMidi, roundedMidi);
      }

      // Mic-mode mistake detection — sustained off-target pitch taints the round
      mistakeHoldCheck(roundedMidi, absCents < CENTS_TOLERANCE, now);

      if (absCents < CENTS_TOLERANCE) {
        if (holdStart === 0) holdStart = now;
        const held = now - holdStart;
        holdBar.style.width = Math.min(100, (held / HOLD_REQUIRED) * 100) + '%';
        if (held >= HOLD_REQUIRED) {
          onSuccess();
          return;
        }
      } else {
        holdStart = 0;
        holdBar.style.width = '0%';
      }
    }
  } else {
    needle.style.left = '50%';
    needle.className = 'pitch-needle';
    singingEl.innerHTML = '&nbsp;';
    holdStart = 0;
    holdingForMidi = null;
    holdBar.style.width = '0%';
    // No signal = reset wrong-hold so a brief pause doesn't count against them
    wrongHoldStart = 0;
    wrongHoldingPC = null;
    wrongTrackMidi = null;
    if (gameMode === 'bass') {
      updateBassPiano(null);
    } else if (gameMode === 'chord') {
      updateChordPiano(null);
    } else if (gameMode === 'licks') {
      updatePianoHighlights(null, lickNotes[lickNoteIndex], null);
    } else if (gameMode === 'scale') {
      updatePianoHighlights(null, scaleNotes[scaleNoteIndex], null);
    } else if (gameMode === 'melody' || gameMode === 'harmonic') {
      const targetMidi = melodyNotes[melodyIndex];
      updatePianoHighlights(null, targetMidi, null);
    } else if (gameMode === 'target') {
      const t = targetSequence[targetSeqIndex];
      updatePianoHighlights(null, t ? t.midi : null, null);
    } else if (gameMode === 'instrument') {
      updatePianoHighlights(null, null, null);
    } else {
      updatePianoHighlights(currentBaseMidi, currentTargetMidi, null);
    }
  }

  animFrame = requestAnimationFrame(gameLoop);
}

// ── Overlearning tracker integration ──
// A round is tainted if the player sang/played a wrong note before completing.
// commitAssignmentResult() is called at success and at timeout; depending on
// the tainted flag we record a mistake or a clean success on the per-assignment
// progress record (see js/progress.js).
let currentRoundHasMistake = false;

// Mic-mode wrong-pitch hold tracking — mirrors the correct-pitch hold mechanic.
// If the singer sustains an off-target pitch for HOLD_REQUIRED ms, treat it as
// an intentional wrong note and mark the round as tainted. Drift/slides don't
// trigger it because they don't sustain on a single pitch class.
let wrongHoldStart = 0;
let wrongHoldingPC = null;

function beginAssignmentAttempt() {
  currentRoundHasMistake = false;
  wrongHoldStart = 0;
  wrongHoldingPC = null;
}

function markAssignmentMistake() {
  // One mistake per round — additional wrong notes in the same round don't
  // stack. We simply flag the round as tainted; the mistake counter is
  // incremented exactly once at round-commit time.
  if (currentRoundHasMistake) return; // already tainted, no need to re-render
  currentRoundHasMistake = true;
  playMistakeChime();
  renderMasteryDisplay(); // paint the "tainted" state
}

// Call from each mic-mode branch after pitch detection. `isTargetMatch` is the
// mode's own "did the singer hit the target right now" decision.
// `roundedMidi` is the quantized sung pitch (or null if no audio).
function mistakeHoldCheck(roundedMidi, isTargetMatch, now) {
  // Once the round is tainted, stop tracking — a single mistake per round
  // is enough (the mistake counter is incremented at commit time).
  if (currentRoundHasMistake) return;
  if (isTargetMatch || roundedMidi == null) {
    wrongHoldStart = 0;
    wrongHoldingPC = null;
    return;
  }
  const pc = ((roundedMidi % 12) + 12) % 12;
  if (wrongHoldingPC !== pc) {
    // New off-target pitch class — start the hold timer
    wrongHoldingPC = pc;
    wrongHoldStart = now;
  } else if (wrongHoldStart > 0 && (now - wrongHoldStart) >= MISTAKE_HOLD_REQUIRED) {
    // Held the same wrong pitch class long enough — count as a mistake
    markAssignmentMistake();
    wrongHoldStart = 0;
    wrongHoldingPC = null;
  }
}

function skipCurrentAssignment() {
  if (!gameActive || melodyPlaying) return;
  if (isChordIdentify() && identifyAnswered) return; // already right, don't taint it
  if (isProgEar()) { peSkip(); return; }             // reveals the answer itself
  // Mark the round tainted — onSuccess will commit as mistake and skip reward
  markAssignmentMistake();

  // Progression / bass: skip just the current sub-chord (advance one step)
  if (gameMode === 'progression' && currentProgression) {
    commitAssignmentResult(false);
    progChordIndex++;
    if (progChordIndex >= currentProgression.chords.length) {
      onSuccess(); // whole progression done → onSuccess transitions
    } else {
      setupProgChord();
      beginAssignmentAttempt();
      buildPiano();
      updateDisplay();
      roundStart = performance.now();
    }
    return;
  }
  if (gameMode === 'bass' && currentCadence && bassNotes.length > 0) {
    commitAssignmentResult(false);
    bassIndex++;
    if (bassIndex >= bassNotes.length) {
      onSuccess();
    } else {
      beginAssignmentAttempt();
      updateDisplay();
      roundStart = performance.now();
    }
    return;
  }
  if (gameMode === 'target' && targetSequence.length > 0) {
    // Skip just this card — jump to the last note of the current card so
    // onSuccess fires the card-crossed path (commits mistake, advances).
    const curCard = targetSequence[targetSeqIndex] ? targetSequence[targetSeqIndex].cardIdx : 0;
    while (targetSeqIndex + 1 < targetSequence.length && targetSequence[targetSeqIndex + 1].cardIdx === curCard) {
      targetSeqIndex++;
    }
    onSuccess();
    return;
  }

  // Multi-note single-assignment (scale/lick/melody): jump to final note so
  // the existing "all notes completed" branch of onSuccess handles advance.
  if (gameMode === 'scale' && scaleNotes.length > 0) {
    scaleNoteIndex = scaleNotes.length - 1;
  } else if (gameMode === 'licks' && lickNotes.length > 0) {
    lickNoteIndex = lickNotes.length - 1;
  } else if ((gameMode === 'melody' || gameMode === 'harmonic') && melodyNotes.length > 0) {
    melodyIndex = melodyNotes.length - 1;
  }

  // Identify: show what it was before moving on — that's the learning moment
  if (isChordIdentify()) {
    if (identifyAnswered) return;
    const truth = identifyAnswerBy === 'position' ? currentChordType.pos
      : identifyAnswerBy === 'quality' ? currentChordType.quality
      : CHORD_TYPES.indexOf(currentChordType);
    revealIdentify(truth, 'reveal');
    advanceIdentify(1400);
    return;
  }

  // Single-note modes (voice / instrument / chord) just advance via onSuccess
  onSuccess();
}

function currentAssignmentInfo() {
  try {
    if (gameMode === 'voice' || gameMode === 'instrument') {
      if (!currentInterval) return null;
      const idx = INTERVALS.indexOf(currentInterval);
      if (idx < 0) return null;
      if (intervalStyle === 'root') {
        return { key: `${gameMode}:root:${idx}`, label: `${currentInterval.name} up (root)`, mode: gameMode };
      }
      const dir = currentDir > 0 ? 'up' : 'down';
      return { key: `${gameMode}:chain:${idx}:${dir}`, label: `${currentInterval.name} ${dir}`, mode: gameMode };
    }
    if (gameMode === 'chord') {
      if (!currentChordType) return null;
      const idx = CHORD_TYPES.indexOf(currentChordType);
      if (idx < 0) return null;
      if (isChordIdentify()) {
        if (identifyAnswerBy === 'position') return { key: `chord-pos:${idx}`, label: `${currentChordType.name} (which position)`, mode: 'chord' };
        if (identifyAnswerBy === 'quality') return { key: `chord-qual:${idx}`, label: `${currentChordType.name} (which quality)`, mode: 'chord' };
        return { key: `chord-id:${idx}`, label: `${currentChordType.name} (by ear)`, mode: 'chord' };
      }
      return { key: `chord:${idx}`, label: currentChordType.name, mode: 'chord' };
    }
    if (gameMode === 'progression') {
      if (!currentProgression) return null;
      const pIdx = PROGRESSIONS.indexOf(currentProgression);
      if (pIdx < 0) return null;
      const chord = currentProgression.chords[progChordIndex];
      const chordLabel = chord ? chord.chordName : `#${progChordIndex + 1}`;
      return { key: `progression:${pIdx}:${progChordIndex}`, label: `${currentProgression.name} — ${chordLabel}`, mode: 'progression' };
    }
    if (gameMode === 'scale') {
      if (currentScaleForSing === null || currentScaleForSing === undefined) return null;
      const scale = SCALES[currentScaleForSing];
      if (!scale) return null;
      const dir = scaleCurrentDir || 'up';
      return { key: `scale:${currentScaleForSing}:${dir}`, label: `${scale.name} ${dir}`, mode: 'scale' };
    }
    if (gameMode === 'licks') {
      if (!currentLick) return null;
      const idx = LICKS.indexOf(currentLick);
      if (idx < 0) return null;
      return { key: `lick:${idx}`, label: currentLick.name, mode: 'licks' };
    }
    if (isProgEar()) return peAssignmentInfo();
    if (gameMode === 'bass') {
      if (!currentCadence) return null;
      const cIdx = CADENCES.indexOf(currentCadence);
      if (cIdx < 0) return null;
      const chord = currentCadence.chords[bassIndex];
      const chordLabel = chord ? chord.name : `#${bassIndex + 1}`;
      return { key: `bass:${cIdx}:${bassIndex}`, label: `${currentCadence.name} — ${chordLabel}`, mode: 'bass' };
    }
    if (gameMode === 'melody') {
      return { key: `melody:len${melodyLength}`, label: `Melody length ${melodyLength}`, mode: 'melody' };
    }
    if (gameMode === 'target') {
      // Key by pattern shape — this is what the learner is practicing. The
      // specific root is a variable, not the thing being tested.
      const t = targetSequence[targetSeqIndex] || targetSequence[targetSequence.length - 1];
      if (!t) return null;
      return {
        key: `target:${targetQuality}:${t.cardPattern}`,
        label: `${targetQuality} ${t.cardPattern}`,
        mode: 'target',
      };
    }
    if (gameMode === 'harmonic') {
      const scale = SCALES[selectedScale];
      const name = scale ? scale.name : '';
      return { key: `harmonic:${selectedScale}:len${melodyLength}`, label: `${name} harmonic len ${melodyLength}`, mode: 'harmonic' };
    }
  } catch (e) {
    console.warn('currentAssignmentInfo failed', e);
  }
  return null;
}

// Commit the current round's outcome to the progress tracker, then reset the
// tainted flag for the next round. Called both on successful completion and
// on timeout (via endGame).
function commitAssignmentResult(wasTimeout) {
  const info = currentAssignmentInfo();
  if (!info) {
    currentRoundHasMistake = false;
    return null;
  }
  const result = (wasTimeout || currentRoundHasMistake)
    ? progressRecordMistake(info.key, info.label, info.mode)
    : progressRecordSuccess(info.key, info.label, info.mode);
  currentRoundHasMistake = false;
  renderMasteryDisplay();
  return result;
}

function renderMasteryDisplay() {
  const el = document.getElementById('masteryDisplay');
  if (!el) return;
  const info = currentAssignmentInfo();
  if (!info) { el.textContent = ''; el.style.display = 'none'; return; }
  // Identify: the label IS the answer — and even the streak count hints at it
  if (isChordIdentify() && !identifyAnswered) { el.textContent = ''; el.style.display = 'none'; return; }
  if (isProgEar() && (!peDone || peTestLength)) { el.textContent = ''; el.style.display = 'none'; return; }
  // Peek — don't auto-create a record just for display; show fresh defaults
  // if we haven't tracked this assignment before.
  const stats = progressPeek(info.key) || { currentStreak: 0, mistakes: 0, mastered: false };
  const required = progressRequiredStreak(stats);
  const labelShort = (info.label || '').length > 28 ? info.label.slice(0, 27) + '…' : info.label;
  const masteredBadge = stats.mastered ? ' ★' : '';
  const mistakeBadge = stats.mistakes > 0 ? ` · ${stats.mistakes} miss` : '';
  el.textContent = `${labelShort} — ${stats.currentStreak}/${required}${mistakeBadge}${masteredBadge}`;
  el.style.display = '';
  el.classList.toggle('tainted', currentRoundHasMistake);
  el.classList.toggle('mastered', stats.mastered);
}

let celebratedEarly = false; // the chime already played when the answer was given

function celebrate() {
  playSuccessChime();
  const flash = document.getElementById('successFlash');
  flash.classList.remove('show');
  void flash.offsetWidth;
  flash.classList.add('show');
}

function onSuccess() {
  // Capture the taint flag up-front; branch commits will reset it, but we need
  // it below to decide whether to celebrate and increment the session score.
  // A tainted round (wrong note / skipped) advances the game but doesn't count
  // as a success — that's the whole point of the overlearning model.
  const wasClean = !currentRoundHasMistake;
  const alreadyCelebrated = celebratedEarly;
  celebratedEarly = false;

  // Manual advance: shut the gate so the next assignment waits for you. Without
  // this the mic is live the instant the next target appears — and in Target
  // Notes the next card's first note is deliberately the note you just sang,
  // so it would score itself before you'd even seen the card.
  if (MANUAL_ADVANCE) {
    awaitingContinue = true;
    updateContinueHint();
  }

  // Note: overlearning progress is committed per-branch below — not here, because
  // in multi-note modes (lick, scale, melody) onSuccess fires once per note and
  // we only want to commit when the WHOLE assignment is done.

  if (wasClean) {
    if (!alreadyCelebrated) celebrate();
  } else if (gameMode !== 'bass' && gameMode !== 'chord' && gameMode !== 'progression') {
    // The round is tainted, so no celebration — but the note WAS right and the
    // player still needs to hear that it landed, otherwise every remaining note
    // of a multi-note assignment (melody, scale, lick, target card) responds
    // with silence. Softer confirm beep instead of the reward chime.
    // Bass/chord/progression already beep per note where they advance.
    playChordConfirmBeep();
  }

  holdStart = 0;
  holdingForMidi = null;
  document.getElementById('holdProgress').style.width = '0%';

  if (gameMode === 'bass') {
    // Cadence complete! (The final bass note was committed inline where
    // bassIndex is advanced; onSuccess just handles the cadence transition.)
    // Per-bass-note cleanliness is tracked in the assignment records —
    // the session score just counts completed cadences.
    cancelAnimationFrame(animFrame);
    score++;
    document.getElementById('scoreDisplay').textContent = score;
    const dot = document.createElement('div');
    dot.className = 'streak-dot';
    document.getElementById('streakDots').appendChild(dot);

    // New key + cadence
    bassKeyRoot = pickBassKey();
    currentKeyDisplay = jazzNoteName(bassKeyRoot);
    const indices = [...selectedCadences];
    currentCadence = CADENCES[indices[Math.floor(Math.random() * indices.length)]];
    buildBassRound();
    beginAssignmentAttempt(); // first bass note of the fresh cadence
    updateDisplay();

    const beginRound = () => {
      updateDisplay();
      roundStart = performance.now();
      animFrame = requestAnimationFrame(gameLoop);
    };
    const playNext = () => {
      if (AUTO_PLAY_INTRO) {
        playCadence(bassCadenceChords, beginRound);
      } else {
        beginRound();
      }
    };

    later(() => {
      if (bassAnnounceKey) {
        const isMinor = currentCadence.cat === 'minor' || currentCadence.name === 'Im7';
        announceBassKey(bassKeyRoot, isMinor, playNext);
      } else {
        playNext();
      }
    }, 800);
    return;
  }

  if (gameMode === 'chord') {
    // Chord complete!
    cancelAnimationFrame(animFrame);
    // Commit the completed chord before we change currentChordType.
    commitAssignmentResult(false);
    if (wasClean) {
      score++;
      document.getElementById('scoreDisplay').textContent = score;
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      document.getElementById('streakDots').appendChild(dot);
    }

    chordRoundsOnRoot++;
    let rootChanged = false;
    if (chordRoundsOnRoot >= chordRoundsPerRoot) {
      // New random root pitch class
      chordRoot = Math.floor(Math.random() * 12); // just pitch class for now
      currentKeyDisplay = jazzNoteName(chordRoot);
      chordRoundsOnRoot = 0;
      rootChanged = true;
    }
    chooseNextChord(); // picks chord + places root in right octave around middle C
    beginAssignmentAttempt(); // new chord = new attempt
    updateDisplay();

    const beginRound = () => {
      roundStart = performance.now();
      animFrame = requestAnimationFrame(gameLoop);
    };
    const playNext = () => {
      // sing/call always call playChordForMode (it handles auto-play internally for the root)
      // arpeggio/stack only play when auto-play is on
      if (chordPlayback === 'sing' || chordPlayback === 'call' || chordPlayback === 'identify') {
        playChordForMode(chordRoot, currentChordType.intervals, beginRound);
      } else if (AUTO_PLAY_INTRO) {
        playChordForMode(chordRoot, currentChordType.intervals, beginRound);
      } else {
        beginRound();
      }
    };

    later(() => {
      if (rootChanged && chordPlayback !== 'sing' && chordPlayback !== 'call' && chordPlayback !== 'identify') {
        speak(speechify(currentKeyDisplay), playNext);
      } else {
        playNext();
      }
    }, 800);
    return;
  }

  if (gameMode === 'progression') {
    // Full progression completed! (Per-chord commits happen inline where
    // progChordIndex is advanced; onSuccess just handles the progression
    // transition.)
    // Per-chord cleanliness is tracked in the assignment records — the
    // session score just counts completed progressions.
    cancelAnimationFrame(animFrame);
    document.getElementById('streakDots').innerHTML = '';
    score++;
    document.getElementById('scoreDisplay').textContent = score;
    const dot = document.createElement('div');
    dot.className = 'streak-dot';
    document.getElementById('streakDots').appendChild(dot);

    // New key + maybe new progression
    progKeyRoot = Math.floor(Math.random() * 12);
    currentKeyDisplay = jazzNoteName(progKeyRoot);
    progChordIndex = 0;
    const progIndices = [...selectedProgressions];
    currentProgression = PROGRESSIONS[progIndices[Math.floor(Math.random() * progIndices.length)]];
    setupProgChord();
    beginAssignmentAttempt(); // first chord of fresh progression
    buildPiano();

    document.getElementById('intervalDisplay').textContent = `✓ Progression ${score}!`;

    later(() => {
      speak(`${speechify(currentProgression.name)}, in ${speechify(currentKeyDisplay)}`, () => {
        const beginRound = () => {
          updateDisplay();
          roundStart = performance.now();
          animFrame = requestAnimationFrame(gameLoop);
        };
        if (AUTO_PLAY_INTRO) {
          playNote(progCurrentRoot, 1.0);
          later(beginRound, 1200);
        } else {
          beginRound();
        }
      });
    }, 800);
    return;
  }

  if (gameMode === 'licks') {
    // Lick mode: advance to next note in lick
    lickNoteIndex++;

    if (wasClean) {
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      document.getElementById('streakDots').appendChild(dot);
    }

    if (lickNoteIndex >= lickNotes.length) {
      // Lick complete in this key! Commit the CURRENT lick assignment
      // before we (potentially) swap to a new one.
      commitAssignmentResult(false);
      cancelAnimationFrame(animFrame);
      lickKeysPlayed++;
      if (wasClean) {
        score++;
        document.getElementById('scoreDisplay').textContent = score;
      }
      document.getElementById('streakDots').innerHTML = '';

      // Move to next key
      lickKeyIndex++;

      // Check if we need a new lick
      if (lickKeysPlayed >= lickCycle || lickKeyIndex >= 12) {
        // New lick + reshuffle keys
        const lickIndices = [...selectedLicks];
        currentLick = LICKS[lickIndices[Math.floor(Math.random() * lickIndices.length)]];
        lickKeyOrder = shuffleKeys();
        lickKeyIndex = 0;
        lickKeysPlayed = 0;
      }

      // Build lick in new key
      currentKeyDisplay = jazzNoteName(lickKeyOrder[lickKeyIndex]);
      lickRoot = pickLickRoot(lickKeyOrder[lickKeyIndex]);
      lickNotes = buildLickNotes(currentLick, lickRoot);
      lickNoteIndex = 0;
      beginAssignmentAttempt(); // fresh attempt for the next lick run

      document.getElementById('intervalDisplay').textContent = `✓ Lick ${score}!`;

      later(() => {
        speak(`${currentLick.name}, in ${speechify(currentKeyDisplay)}`, () => {
          const beginRound = () => {
            updateDisplay();
            roundStart = performance.now();
            animFrame = requestAnimationFrame(gameLoop);
          };
          if (AUTO_PLAY_INTRO) {
            playLick(lickNotes, beginRound);
          } else {
            beginRound();
          }
        });
      }, 800);
    } else {
      // Next note in lick
      updateDisplay();
      roundStart = performance.now();
      animFrame = requestAnimationFrame(gameLoop);
    }
    return;
  }

  if (gameMode === 'scale') {
    // Scale mode: advance to next note in scale
    scaleNoteIndex++;

    if (wasClean) {
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      document.getElementById('streakDots').appendChild(dot);
    }

    if (scaleNoteIndex >= scaleNotes.length) {
      // Scale complete! Commit the finished scale run before we pick a new one.
      commitAssignmentResult(false);
      cancelAnimationFrame(animFrame);
      if (wasClean) {
        score++;
        document.getElementById('scoreDisplay').textContent = score;
      }
      document.getElementById('streakDots').innerHTML = '';

      // Pick next scale + root
      const scaleIndices = [...selectedScalesForSing];
      currentScaleForSing = scaleIndices[Math.floor(Math.random() * scaleIndices.length)];
      const scale = SCALES[currentScaleForSing];
      scaleRoot = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
      scaleNotes = buildScaleNotes(scaleRoot, scale);
      scaleNoteIndex = 0;
      beginAssignmentAttempt(); // fresh attempt for the new scale run

      document.getElementById('intervalDisplay').textContent = `✓ Scale ${score}!`;

      later(() => {
        announceScale(scaleRoot, scale.name, () => {
          const beginRound = () => {
            updateDisplay();
            roundStart = performance.now();
            animFrame = requestAnimationFrame(gameLoop);
          };
          if (AUTO_PLAY_INTRO) {
            playNote(scaleRoot, 0.8);
            later(beginRound, 1000);
          } else {
            beginRound();
          }
        });
      }, 800);
    } else {
      // Next note in scale
      updateDisplay();
      roundStart = performance.now();
      animFrame = requestAnimationFrame(gameLoop);
    }
    return;
  }

  if (gameMode === 'target') {
    // Target Notes: advance through the flat sequence. Commit per-card when
    // we cross a card boundary (each card = one assignment record). Whole
    // round = full sequence = session score.
    const prev = targetSequence[targetSeqIndex];
    targetSeqIndex++;
    const next = targetSequence[targetSeqIndex];
    const crossedCard = !next || (prev && next.cardIdx !== prev.cardIdx);

    if (wasClean) {
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      document.getElementById('streakDots').appendChild(dot);
    }

    if (crossedCard) {
      // We just finished a card — commit it
      commitAssignmentResult(false);
      beginAssignmentAttempt();
    }

    if (targetSeqIndex >= targetSequence.length) {
      // Whole round complete
      cancelAnimationFrame(animFrame);
      if (wasClean) {
        score++;
        document.getElementById('scoreDisplay').textContent = score;
      }
      document.getElementById('streakDots').innerHTML = '';

      // Generate fresh sequence
      targetSequence = generateTargetSequence(targetCountPerRound);
      targetSeqIndex = 0;
      beginAssignmentAttempt();

      const firstCard = targetSequence[0];
      const rootPc = ((firstCard.cardRoot % 12) + 12) % 12;
      currentKeyDisplay = jazzNoteName(rootPc);

      document.getElementById('intervalDisplay').textContent = `✓ Round ${score}!`;
      later(() => {
        const beginRound = () => {
          updateDisplay();
          roundStart = performance.now();
          animFrame = requestAnimationFrame(gameLoop);
        };
        speak(`${speechify(currentKeyDisplay)} ${targetQuality}`, () => {
          if (AUTO_PLAY_INTRO) {
            playNote(firstCard.midi, 0.8);
            later(beginRound, 1000);
          } else {
            beginRound();
          }
        });
      }, 800);
    } else {
      // Next note (possibly new card — announce the new root if so)
      if (crossedCard) {
        const nc = targetSequence[targetSeqIndex];
        const newRootPc = ((nc.cardRoot % 12) + 12) % 12;
        currentKeyDisplay = jazzNoteName(newRootPc);
        updateDisplay();
        // A new card means a new chord, and its first note is the pivot you
        // just sang — so it has to be announced, or the card changes silently
        // under you and the pivot scores itself. melodyPlaying keeps the mic
        // out of it while the announcement runs.
        melodyPlaying = true;
        const beginCard = () => {
          melodyPlaying = false;
          roundStart = performance.now();
          updateContinueHint();
          animFrame = requestAnimationFrame(gameLoop);
        };
        if (ANNOUNCE_VOICE) {
          speak(`${speechify(currentKeyDisplay)} ${targetQuality}`, beginCard);
        } else {
          // Announcements off — still leave a beat to see the new card. No cue
          // sound: the pivot is meant to be carried over, not handed back.
          later(beginCard, 700);
        }
      } else {
        updateDisplay();
        roundStart = performance.now();
        animFrame = requestAnimationFrame(gameLoop);
      }
    }
    return;
  }

  if (gameMode === 'melody' || gameMode === 'harmonic') {
    // Melody/Harmonic mode: advance to next note in sequence
    melodyIndex++;

    if (wasClean) {
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      document.getElementById('streakDots').appendChild(dot);
    }

    if (melodyIndex >= melodyNotes.length) {
      // Round complete! Commit the finished melody before we generate the next.
      commitAssignmentResult(false);
      melodyIndex = 0;

      if (wasClean) {
        melodyRound++;
        // Add a note based on speed setting (chill=4, normal=3, fast=2, insane=1)
        if (melodyRound > 0 && melodyRound % melodySpeed === 0) {
          melodyLength++;
        }
        score = melodyRound;
        document.getElementById('scoreDisplay').textContent = score;
      }

      // Generate new melody
      if (gameMode === 'harmonic') {
        // New root every 3 rounds
        if (melodyRound % 3 === 0) {
          harmonicRoot = Math.floor(Math.random() * (getRangeHigh() - getRangeLow() + 1)) + getRangeLow();
        }
        melodyNotes = generateHarmonicMelody(melodyLength, harmonicRoot, SCALES[selectedScale]);
      } else {
        melodyNotes = generateMelody(melodyLength);
      }
      beginAssignmentAttempt(); // fresh attempt for the next melody

      const scaleLabel = gameMode === 'harmonic' ? ` | ${SCALES[selectedScale].name}` : '';
      document.getElementById('intervalDisplay').textContent = `✓ Round ${melodyRound}! Length: ${melodyLength}${scaleLabel}`;
      document.getElementById('streakDots').innerHTML = '';

      // Play chord (harmonic) + melody after a brief pause
      later(() => {
        const beginRound = () => {
          updateDisplay();
          roundStart = performance.now();
          animFrame = requestAnimationFrame(gameLoop);
        };
        const startPlayback = () => {
          if (AUTO_PLAY_INTRO) {
            playMelody(melodyNotes, beginRound);
          } else {
            beginRound();
          }
        };
        if (gameMode === 'harmonic') {
          // Announce new key if it changed
          const playChordThen = (cb) => {
            if (AUTO_PLAY_INTRO) {
              playChord(harmonicRoot, SCALES[selectedScale].chord, cb);
            } else {
              cb();
            }
          };
          if (melodyRound > 0 && melodyRound % 3 === 0) {
            announceScale(harmonicRoot, SCALES[selectedScale].name, () => {
              playChordThen(startPlayback);
            });
          } else {
            playChordThen(startPlayback);
          }
        } else {
          startPlayback();
        }
      }, 1000);
    } else {
      // Next note in the melody
      updateDisplay();
      roundStart = performance.now();
      animFrame = requestAnimationFrame(gameLoop);
    }
    return;
  }

  // Commit the just-completed interval assignment before we pick a new one.
  commitAssignmentResult(false);

  if (wasClean) {
    score++;
    const dot = document.createElement('div');
    dot.className = 'streak-dot';
    document.getElementById('streakDots').appendChild(dot);
  }

  // In instrument mode, briefly flash the correct interval before moving on
  if (gameMode === 'instrument') {
    const dirLabel = currentDir > 0 ? 'Up' : 'Down';
    document.getElementById('intervalDisplay').textContent = `${currentInterval.name} ${dirLabel}`;
    document.getElementById('noteFrom').textContent = currentBaseName || midiToNameJazz(currentBaseMidi);
    document.getElementById('noteTarget').textContent = currentTargetName || midiToNameJazz(currentTargetMidi);
  }

  // Root mode: keep the same base for N rounds, then pick a new random root.
  // Chain mode: new base = old target (carry over the display name so the
  // enharmonic spelling stays consistent with what was just shown).
  if (intervalStyle === 'root') {
    intervalRoundsOnRoot++;
    if (intervalRoundsOnRoot >= intervalRoundsPerRoot) {
      currentBaseMidi = pickRootBaseMidi();
      currentBaseName = midiToNameJazz(currentBaseMidi);
      intervalRoundsOnRoot = 0;
    }
    // else: keep currentBaseMidi and currentBaseName
  } else {
    currentBaseMidi = currentTargetMidi;
    currentBaseName = currentTargetName;
  }

  chooseNextChallenge();
  beginAssignmentAttempt(); // fresh attempt for the next interval

  // Short delay so player can see the revealed interval in instrument mode
  later(() => {
    updateDisplay();
    if (AUTO_PLAY_INTRO) {
      playNote(currentBaseMidi);
      if (gameMode === 'instrument') {
        later(() => playNote(currentTargetMidi), 500);
      }
    }
  }, gameMode === 'instrument' ? 800 : 200);

  roundStart = performance.now();
  animFrame = requestAnimationFrame(gameLoop);
}

// quit = leaving via Back to menu: no fail sound, no game-over screen, and an
// unfinished round isn't charged as a mistake — unless you'd already made one
// in it. A streak that beats your best still counts.
function endGame(quit) {
  // If the player was mid-attempt, record the timeout as a mistake on the
  // current assignment. This only fires once because commitAssignmentResult
  // uses currentAssignmentInfo() which returns null if state is cleared.
  if (gameActive && (!quit || currentRoundHasMistake)) {
    commitAssignmentResult(true);
  }

  gameActive = false;
  melodyPlaying = false;
  awaitingContinue = false;
  listenPaused = false;
  pendingNext = null;
  celebratedEarly = false;
  updateContinueHint();
  if (animFrame) cancelAnimationFrame(animFrame);
  stopMic();

  document.querySelector('#gameover .go-title').textContent = 'GAME OVER';
  document.querySelector('#gameover .go-title').classList.remove('test');
  document.getElementById('goReview').style.display = 'none';
  if (!quit && !peTestFinished) playFailSound();

  if (isProgEar() && peTestFinished) {
    peShowTestResults();
  } else if (isProgEar()) {
    // Each naming exercise keeps its own best
    const prevBest = peBest();
    const isNewBest = score > prevBest;
    if (isNewBest) localStorage.setItem(`notechaser_hi_prog_${bassExercise}`, String(score));
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent =
      { name: 'Progressions Named', roots: 'Progressions Rooted', positions: 'Positions Named' }[bassExercise];
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${prevBest}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'bass') {
    const isNewBest = score > hiScoreBass;
    if (isNewBest) {
      hiScoreBass = score;
      localStorage.setItem('notechaser_hi_bass', hiScoreBass);
    }
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = 'Bass Notes Found';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScoreBass}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'chord') {
    // Naming a chord by ear and producing one are different skills — separate bests
    const identify = isChordIdentify();
    const prevBest = identify ? identifyBest() : hiScoreChord;
    const isNewBest = score > prevBest;
    if (isNewBest) {
      if (identify) {
        localStorage.setItem(ID_BEST_KEY[identifyAnswerBy], String(score));
        if (identifyAnswerBy === 'type') hiScoreChordId = score;
      } else {
        hiScoreChord = score;
        localStorage.setItem('notechaser_hi_chord', hiScoreChord);
      }
    }
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = identify ? 'Chords Named' : 'Chords Identified';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${Math.max(prevBest, score)}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'scale') {
    const isNewBest = score > hiScoreScale;
    if (isNewBest) {
      hiScoreScale = score;
      localStorage.setItem('notechaser_hi_scale', hiScoreScale);
    }
    document.getElementById('goScore').textContent = score;
    const scaleName = SCALES[currentScaleForSing] ? SCALES[currentScaleForSing].name : 'Scale';
    document.getElementById('goScoreLabel').textContent = `Scales Completed`;
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScoreScale}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'licks') {
    const isNewBest = score > hiScoreLick;
    if (isNewBest) {
      hiScoreLick = score;
      localStorage.setItem('notechaser_hi_lick', hiScoreLick);
    }
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = 'Licks Nailed';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScoreLick}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'progression') {
    const isNewBest = score > hiScoreProgression;
    if (isNewBest) {
      hiScoreProgression = score;
      localStorage.setItem('notechaser_hi_progression', hiScoreProgression);
    }
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = 'Progressions Completed';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScoreProgression}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'target') {
    const isNewBest = score > hiScoreTarget;
    if (isNewBest) {
      hiScoreTarget = score;
      localStorage.setItem('notechaser_hi_target', hiScoreTarget);
    }
    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = 'Target-Note Rounds';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScoreTarget}`;
      bestEl.className = 'go-best';
    }
  } else if (gameMode === 'melody' || gameMode === 'harmonic') {
    const melodyScore = melodyRound;
    const isHarmonic = gameMode === 'harmonic';
    const currentHi = isHarmonic ? hiScoreHarmonic : hiScoreMelody;
    const isNewBest = melodyScore > currentHi;
    if (isNewBest) {
      if (isHarmonic) {
        hiScoreHarmonic = melodyScore;
        localStorage.setItem('notechaser_hi_harmonic', hiScoreHarmonic);
      } else {
        hiScoreMelody = melodyScore;
        localStorage.setItem('notechaser_hi_melody', hiScoreMelody);
      }
    }

    document.getElementById('goScore').textContent = melodyScore;
    const modeLabel = isHarmonic ? `${SCALES[selectedScale].name} | ` : '';
    document.getElementById('goScoreLabel').textContent = `${modeLabel}Rounds Survived (Max Length: ${melodyLength})`;
    const bestEl = document.getElementById('goBest');
    if (isNewBest && melodyScore > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${isHarmonic ? hiScoreHarmonic : hiScoreMelody}`;
      bestEl.className = 'go-best';
    }
  } else {
    const isNewBest = score > hiScore;
    if (isNewBest) {
      hiScore = score;
      localStorage.setItem('notechaser_hi', hiScore);
    }

    document.getElementById('goScore').textContent = score;
    document.getElementById('goScoreLabel').textContent = 'Intervals Nailed';
    const bestEl = document.getElementById('goBest');
    if (isNewBest && score > 0) {
      bestEl.textContent = 'NEW BEST!';
      bestEl.className = 'go-best go-new-best';
    } else {
      bestEl.textContent = `BEST: ${hiScore}`;
      bestEl.className = 'go-best';
    }
  }

  showScreen(quit ? 'setup' : 'gameover');
}

// The Menu button: with a streak going, the first tap only arms it, so a
// stray thumb can't end a good run. Esc on a keyboard quits straight away.
let gameBackTimer = null;

function onGameBack() {
  const btn = document.getElementById('gameBackBtn');
  const midTest = isProgEar() && peTestLength && peTestLog.some(e => e.answers.length);
  if ((score > 0 || midTest) && !btn.classList.contains('armed')) {
    btn.classList.add('armed');
    btn.textContent = 'Tap again to quit';
    clearTimeout(gameBackTimer);
    gameBackTimer = setTimeout(disarmGameBack, 2500);
    return;
  }
  quitToMenu();
}

function disarmGameBack() {
  clearTimeout(gameBackTimer);
  const btn = document.getElementById('gameBackBtn');
  if (!btn) return;
  btn.classList.remove('armed');
  btn.innerHTML = '&#9664; Menu';
}

// Back to the menu from a running game, with every setup choice as it was
function quitToMenu() {
  if (!document.getElementById('game').classList.contains('active')) return;
  gameEpoch++;          // kill pending timers and speech callbacks of this game
  cancelSequences();    // and any melody/chord still being scheduled
  try { speechSynthesis.cancel(); } catch (e) {}
  stopAllVoices();      // silence what's ringing (all-notes-off on MIDI out too)
  midiHeldNotes.clear();
  endGame(true);
}

function retryGame() {
  startGame();
}

function backToSetup() {
  showScreen('setup');
}

// ── SETTINGS ──
function openSettings() {
  document.querySelector('.header').classList.toggle('with-tools', false);
  document.getElementById('setup').classList.remove('active');
  document.getElementById('settings').classList.add('active');
  document.getElementById('settingsGear').style.display = 'none';
  const pb = document.getElementById('progressBtn');
  if (pb) pb.style.display = 'none';
  loadSettingsUI();
}

function closeSettings() {
  document.querySelector('.header').classList.toggle('with-tools', true);
  document.getElementById('settings').classList.remove('active');
  document.getElementById('setup').classList.add('active');
  document.getElementById('settingsGear').style.display = '';
  const pb = document.getElementById('progressBtn');
  if (pb) pb.style.display = '';
}

// ── PROGRESS VIEWER ──
let _progressFilter = 'all';

function openProgress() {
  document.querySelector('.header').classList.toggle('with-tools', false);
  document.getElementById('setup').classList.remove('active');
  document.getElementById('progress').classList.add('active');
  document.getElementById('settingsGear').style.display = 'none';
  document.getElementById('progressBtn').style.display = 'none';
  renderProgressViewer();
}

function closeProgress() {
  document.querySelector('.header').classList.toggle('with-tools', true);
  document.getElementById('progress').classList.remove('active');
  document.getElementById('setup').classList.add('active');
  document.getElementById('settingsGear').style.display = '';
  document.getElementById('progressBtn').style.display = '';
}

function setProgressFilter(name) {
  _progressFilter = name;
  document.querySelectorAll('[data-pfilter]').forEach(b => {
    b.classList.toggle('selected', b.dataset.pfilter === name);
  });
  renderProgressViewer();
}

function resetProgressConfirm() {
  if (confirm('Reset ALL overlearning progress? This cannot be undone.')) {
    progressResetAll();
    renderProgressViewer();
  }
}

function renderProgressViewer() {
  // Summary
  const sum = progressSummary();
  const summaryEl = document.getElementById('progressSummary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span class="stat"><strong>${sum.total}</strong> tracked</span>
      <span class="stat mastered"><strong>${sum.mastered}</strong> mastered</span>
      <span class="stat"><strong>${sum.totalSuccesses}</strong> reps</span>
      <span class="stat mistakes"><strong>${sum.totalMistakes}</strong> mistakes</span>
    `;
  }

  // List
  const listEl = document.getElementById('progressList');
  if (!listEl) return;
  const all = progressAll();
  let rows = Object.values(all);

  // Filter
  if (_progressFilter === 'weakest') {
    rows = rows.filter(r => !r.mastered);
    rows.sort((a, b) => b.mistakes - a.mistakes || b.lastSeen - a.lastSeen);
  } else if (_progressFilter === 'mastered') {
    rows = rows.filter(r => r.mastered);
    rows.sort((a, b) => (b.masteredAt || 0) - (a.masteredAt || 0));
  } else if (_progressFilter !== 'all') {
    // Mode filters
    rows = rows.filter(r => {
      if (_progressFilter === 'voice') return r.mode === 'voice' || r.mode === 'instrument';
      return r.mode === _progressFilter;
    });
    rows.sort((a, b) => b.lastSeen - a.lastSeen);
  } else {
    rows.sort((a, b) => b.lastSeen - a.lastSeen);
  }

  if (rows.length === 0) {
    listEl.innerHTML = '<div class="progress-empty">No progress recorded yet. Play a round!</div>';
    return;
  }

  listEl.innerHTML = rows.map(r => {
    const required = progressRequiredStreak(r);
    const pct = required > 0 ? Math.min(100, Math.round((r.currentStreak / required) * 100)) : 0;
    const rowClass = 'progress-row' + (r.mastered ? ' mastered' : '');
    const label = r.label || r.key;
    const modeLabel = (r.mode || '').replace('licks', 'lick');
    const star = r.mastered ? ' ★' : '';
    const mistakesCell = r.mistakes > 0 ? `<span class="pmistakes">${r.mistakes}✗</span>` : '<span class="pmistakes"></span>';
    return `
      <div class="${rowClass}">
        <div class="plabel">${label}${star}</div>
        <div class="pmode">${modeLabel}</div>
        <div class="pstreak">${r.currentStreak}/${required}</div>
        ${mistakesCell}
        <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

function loadSettingsUI() {
  const s = JSON.parse(localStorage.getItem('notechaser_settings') || 'null') || DEFAULTS;
  document.getElementById('sVocalLow').value = s.vocalLow;
  document.getElementById('sVocalHigh').value = s.vocalHigh;
  document.getElementById('sChordSingLow').value = s.chordSingLow;
  document.getElementById('sChordSingHigh').value = s.chordSingHigh;
  document.getElementById('sInstLow').value = s.instLow;
  document.getElementById('sInstHigh').value = s.instHigh;
  document.getElementById('sBassLow').value = s.bassLow;
  document.getElementById('sBassHigh').value = s.bassHigh;
  document.getElementById('sCents').value = s.cents;
  document.getElementById('sHold').value = s.holdMs;
  document.getElementById('sMistakeHold').value = s.mistakeHoldMs != null ? s.mistakeHoldMs : DEFAULTS.mistakeHoldMs;
  document.getElementById('sSensitivity').value = s.sensitivity;
  document.getElementById('sConfidence').value = s.confidence;
  document.getElementById('sAnnounceVoice').checked = s.announceVoice !== false;
  document.getElementById('sAutoPlayIntro').checked = s.autoPlayIntro !== false;
  document.getElementById('sHidePiano').checked = s.hidePiano === true;
  document.getElementById('sHideTarget').checked = s.hideTarget === true;
  document.getElementById('sPlayKeyboard').checked = s.playKeyboard !== false;
  document.getElementById('sManualAdvance').checked = s.manualAdvance === true;
  document.getElementById('sWaitNext').checked = s.waitNext === true;
  loadMidiOutUI(s);
  updateSettingDisplay();
}

// ── MIDI OUT SETTINGS ──
function loadMidiOutUI(s) {
  const dev = document.getElementById('sMidiOut');
  const ch = document.getElementById('sMidiOutChannel');
  const findBtn = document.getElementById('midiOutFindBtn');
  if (!ch.options.length) {
    for (let i = 0; i < 16; i++) ch.add(new Option(`Channel ${i + 1}`, String(i)));
  }
  ch.value = String(s.midiOutChannel || 0);
  document.getElementById('sMidiOutBuiltin').checked = s.midiOutBuiltin === true;

  // Keep "Off" plus the saved device until a real list comes back
  dev.innerHTML = '';
  dev.add(new Option('Off', ''));
  if (s.midiOutId) dev.add(new Option(s.midiOutName || 'Saved device', s.midiOutId));
  dev.value = s.midiOutId || '';

  if (!midiOutSupported()) {
    dev.disabled = ch.disabled = true;
    findBtn.style.display = 'none';
    setMidiOutNote('MIDI out needs Chrome or Edge — this browser has no Web MIDI.', true);
    return;
  }
  setMidiOutNote(useMidi ? 'Choosing a device switches input from MIDI keyboard to Microphone.' : '');
  // Access already granted this session: just list, no button press needed
  if (midiOutAccess) { findMidiOutDevices(true); return; }
  // Already allowed? Fill the list without a permission prompt
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: 'midi' })
      .then(r => { if (r.state === 'granted') findMidiOutDevices(true); })
      .catch(() => {});
  }
}

async function findMidiOutDevices(quiet) {
  const dev = document.getElementById('sMidiOut');
  const keep = dev.value;
  const keepName = dev.selectedOptions[0] ? dev.selectedOptions[0].text : '';
  const outputs = await listMidiOutputs();
  if (outputs === null) {
    setMidiOutNote('MIDI access was blocked — allow it in the browser’s site settings.', true);
    return;
  }
  dev.innerHTML = '';
  dev.add(new Option('Off', ''));
  outputs.forEach(o => dev.add(new Option(o.name, o.id)));
  // Saved device not plugged in right now: keep it selectable, marked as such
  if (keep && !outputs.some(o => o.id === keep)) {
    const byName = outputs.find(o => o.name === keepName);
    if (byName) dev.value = byName.id;
    else { dev.add(new Option(`${keepName} (not connected)`, keep)); dev.value = keep; }
  } else {
    dev.value = keep;
  }
  if (!quiet || !outputs.length) {
    setMidiOutNote(outputs.length
      ? `${outputs.length} MIDI output${outputs.length > 1 ? 's' : ''} found.`
      : 'No MIDI outputs found — connect one (or start a virtual MIDI port), then Find again.', !outputs.length);
  }
}

function setMidiOutNote(text, warn) {
  const el = document.getElementById('midiOutNote');
  el.textContent = text;
  el.classList.toggle('warn', !!warn);
}

function updateSettingDisplay() {
  document.getElementById('sVocalLowVal').textContent = midiToName(+document.getElementById('sVocalLow').value);
  document.getElementById('sVocalHighVal').textContent = midiToName(+document.getElementById('sVocalHigh').value);
  document.getElementById('sChordSingLowVal').textContent = midiToName(+document.getElementById('sChordSingLow').value);
  document.getElementById('sChordSingHighVal').textContent = midiToName(+document.getElementById('sChordSingHigh').value);
  document.getElementById('sInstLowVal').textContent = midiToName(+document.getElementById('sInstLow').value);
  document.getElementById('sInstHighVal').textContent = midiToName(+document.getElementById('sInstHigh').value);
  document.getElementById('sBassLowVal').textContent = midiToName(+document.getElementById('sBassLow').value);
  document.getElementById('sBassHighVal').textContent = midiToName(+document.getElementById('sBassHigh').value);
  document.getElementById('sCentsVal').textContent = document.getElementById('sCents').value;
  document.getElementById('sHoldVal').textContent = document.getElementById('sHold').value;
  document.getElementById('sMistakeHoldVal').textContent = document.getElementById('sMistakeHold').value;
  const sens = +document.getElementById('sSensitivity').value;
  document.getElementById('sSensitivityVal').textContent = sens;
  const conf = +document.getElementById('sConfidence').value;
  document.getElementById('sConfidenceVal').textContent = (conf / 100).toFixed(2);
}

function applySettings(s) {
  RANGE_LOW = s.vocalLow;
  RANGE_HIGH = Math.min(s.vocalLow + 9, s.vocalHigh); // starting range within vocal
  RANGE_ABS_LOW = s.vocalLow;
  RANGE_ABS_HIGH = s.vocalHigh;

  INST_RANGE_LOW = s.instLow;
  INST_RANGE_HIGH = Math.min(s.instLow + 12, s.instHigh);
  INST_RANGE_ABS_LOW = s.instLow;
  INST_RANGE_ABS_HIGH = s.instHigh;

  CHORD_SING_LOW = s.chordSingLow;
  CHORD_SING_HIGH = s.chordSingHigh;

  BASS_RANGE_LOW = s.bassLow;
  BASS_RANGE_HIGH = s.bassHigh;

  CENTS_TOLERANCE = s.cents;
  HOLD_REQUIRED = s.holdMs;
  MISTAKE_HOLD_REQUIRED = s.mistakeHoldMs != null ? s.mistakeHoldMs : DEFAULTS.mistakeHoldMs;
  RMS_THRESHOLD = s.sensitivity / 1000; // 1-20 → 0.001-0.020
  CONFIDENCE_THRESHOLD = s.confidence / 100; // 5-50 → 0.05-0.50
  ANNOUNCE_VOICE = s.announceVoice !== false;
  AUTO_PLAY_INTRO = s.autoPlayIntro !== false;
  HIDE_PIANO = s.hidePiano === true;
  HIDE_TARGET = s.hideTarget === true;
  PLAY_KEYBOARD = s.playKeyboard !== false;
  MANUAL_ADVANCE = s.manualAdvance === true;
  WAIT_NEXT = s.waitNext === true;
  MIDI_OUT_CFG = {
    id: s.midiOutId || '', name: s.midiOutName || '',
    channel: s.midiOutChannel | 0, builtin: s.midiOutBuiltin === true,
  };
  if (MIDI_OUT_CFG.id && useMidi) {
    // Last choice wins — MIDI out means MIDI keyboard input goes off
    setInputMode(false);
    inputHintNotice = 'MIDI keyboard input turned off';
  }
  configureMidiOut(MIDI_OUT_CFG).then(refreshInputHint);
  applyHidePiano();
  if (typeof pkApplyEnabled === 'function') pkApplyEnabled(PLAY_KEYBOARD);
  // Re-render current round if game is active so HIDE_TARGET takes effect immediately
  if (gameActive) updateDisplay();
}

function applyHidePiano() {
  const piano = document.getElementById('piano');
  if (piano) piano.style.display = HIDE_PIANO ? 'none' : '';
}

function saveSettings() {
  const s = {
    vocalLow: +document.getElementById('sVocalLow').value,
    vocalHigh: +document.getElementById('sVocalHigh').value,
    chordSingLow: +document.getElementById('sChordSingLow').value,
    chordSingHigh: +document.getElementById('sChordSingHigh').value,
    instLow: +document.getElementById('sInstLow').value,
    instHigh: +document.getElementById('sInstHigh').value,
    bassLow: +document.getElementById('sBassLow').value,
    bassHigh: +document.getElementById('sBassHigh').value,
    cents: +document.getElementById('sCents').value,
    holdMs: +document.getElementById('sHold').value,
    mistakeHoldMs: +document.getElementById('sMistakeHold').value,
    sensitivity: +document.getElementById('sSensitivity').value,
    confidence: +document.getElementById('sConfidence').value,
    announceVoice: document.getElementById('sAnnounceVoice').checked,
    autoPlayIntro: document.getElementById('sAutoPlayIntro').checked,
    hidePiano: document.getElementById('sHidePiano').checked,
    hideTarget: document.getElementById('sHideTarget').checked,
    playKeyboard: document.getElementById('sPlayKeyboard').checked,
    manualAdvance: document.getElementById('sManualAdvance').checked,
    waitNext: document.getElementById('sWaitNext').checked,
    midiOutId: document.getElementById('sMidiOut').value,
    midiOutName: (() => {
      const o = document.getElementById('sMidiOut').selectedOptions[0];
      return o && o.value ? o.text.replace(/ \(not connected\)$/, '') : '';
    })(),
    midiOutChannel: +document.getElementById('sMidiOutChannel').value || 0,
    midiOutBuiltin: document.getElementById('sMidiOutBuiltin').checked,
  };
  localStorage.setItem('notechaser_settings', JSON.stringify(s));
  applySettings(s);
  closeSettings();
}

function resetSettings() {
  localStorage.removeItem('notechaser_settings');
  applySettings(DEFAULTS);
  loadSettingsUI();
}

// Load saved settings on startup
(function() {
  const saved = JSON.parse(localStorage.getItem('notechaser_settings') || 'null');
  if (saved) applySettings(saved);
})();

// Arpeggio speed slider shows the saved speed
document.getElementById('arpSpeedSlider').value = arpSpacing;
document.getElementById('arpSpeedLabel').textContent = arpSpeedLabel(arpSpacing);

// Prevent start with nothing selected
updateStartBtn();
