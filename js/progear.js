// NoteChaser — Progressions by ear (the naming exercises of that mode; its
// internal id is still 'bass', from when it was Find the Bass)
//
// Sing the roots was already there. These are the naming exercises — the
// sound is in your head, the words aren't yet:
//
//   'name'      — hear a progression, name it ("Tritone sub")
//   'roots'     — name each chord's root as a degree (I, ♭II, ii … ♭VII)
//   'positions' — ii-V-I in A/B positions: name each chord's position
//
// Played like a band: bass on the root plus a piano voicing, in a random key,
// with the upper voices voice-led from chord to chord. Answers come from
// buttons, no mic. Reuses Identify's answer grid (#identifyGrid) and its
// identify-mode layout.

const ROOT_NUMERALS = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];

// Rootless voicings for the naming exercises. Sing the roots' table, except
// Maj7 'A': there it's 1 3 5 7 (with the root), which sits in a different
// register from every other rootless form and made each major 7th lurch.
// Here it's the standard 3 5 7 9. (Sing the roots keeps its own table.)
const PE_ROOTLESS = Object.assign({}, VOICINGS, { Maj7: { A: [4, 7, 11, 14], B: VOICINGS.Maj7.B } });

// A/B/C position chord quality for each cadence quality
const PE_POSITION_QUALITY = { m7: 'Min7', '7': 'Dom7', Maj7: 'Maj7', m7b5: 'Half-Dim7', '7alt': 'Dom7', m6: 'Min6', IV7: 'Dom7' };

let bassExercise = 'sing';      // 'sing' | 'name' | 'roots' | 'positions'
let bassVoicing = 'rootless';   // 'rootless' | 'positions' — for name/roots

let peProg = null;              // the CADENCES entry being played
let peChords = [];              // [{ notes, degRoot, name, pos }]
let peStep = 0;                 // chord being answered (roots / positions)
let peDone = false;             // progression finished; next one coming
let peBusy = false;             // between a right answer and the next question
let peHeard = false;            // it has started sounding — answers open
let peClean = true;             // no mistakes on this progression yet
let peOrder = [];               // answer values in button order (1–9 keys)

// Test mode: a fixed number of progressions, no feedback until the end —
// every answer counts, so no guessing your way to the right button.
let peTestLength = 0;           // 0 = practice; else progressions in the test
let peTestLog = [];             // per progression: { name, key, chords, answers }
try { peTestLength = parseInt(localStorage.getItem('notechaser_prog_test') || '0') || 0; } catch (e) {}

function isProgEar() { return gameMode === 'bass' && bassExercise !== 'sing'; }

// Single-chord "cadences" have nothing to name as a progression
function pePlayable() {
  return [...selectedCadences].filter(i => CADENCES[i].chords.length > 1);
}

// ── SETUP ──
function setBassExercise(ex) {
  bassExercise = ex;
  document.querySelectorAll('.bass-ex-btn').forEach(b => b.classList.toggle('selected', b.dataset.bex === ex));
  // Voicing style applies to naming progressions/roots; positions are always positions
  document.getElementById('bassVoicingRow').style.display = (ex === 'name' || ex === 'roots') ? '' : 'none';
  document.getElementById('peTestRow').style.display = ex === 'sing' ? 'none' : '';
  if (typeof refreshInputHint === 'function') refreshInputHint();
  updateStartBtn();
}

function setPeTest(n) {
  peTestLength = n;
  try { localStorage.setItem('notechaser_prog_test', String(n)); } catch (e) {}
  document.querySelectorAll('.pe-test-btn').forEach(b => b.classList.toggle('selected', +b.dataset.petest === n));
}

function setBassVoicing(v) {
  bassVoicing = v;
  document.querySelectorAll('.bass-voicing-btn').forEach(b => b.classList.toggle('selected', b.dataset.bvoc === v));
}

// ── BUILDING A PROGRESSION ──
// Positions follow the A/B system: when the root moves by a 4th or 5th the
// position switches (ii A → V B → I A, or the mirror), which keeps the
// 7th-resolves-to-3rd motion the system is built on. Pure "fewest
// semitones" would rotate A→B→C there and lose that. On any other root
// motion (I → I7, IV → iv, by step or third) it takes whichever of A/B
// moves least, as a pianist would.
// Rootless voicings choose freely between A and B by least motion — which
// in a ii-V-I gives the same A-B-A anyway, and stays smooth on progressions
// that don't move by fourths (I → I7, IV → iv).
function peMotion(a, b) {
  if (a.length === b.length) return a.reduce((sum, n, i) => sum + Math.abs(n - b[i]), 0);
  const centre = arr => arr.reduce((x, y) => x + y, 0) / arr.length;
  return Math.abs(centre(a) - centre(b)) * Math.max(a.length, b.length);
}

// Every way to voice one chord: each form, in each octave that fits the
// range. forms: [{ key, intervals }] relative to the root. rootInBass:
// interval 0 is the bass (positions); otherwise the voicing floats over its
// own bass.
function peCandidates(pc, forms, rootInBass) {
  const out = [];
  for (const f of forms) {
    const upperIv = rootInBass ? f.intervals.slice(1) : f.intervals;
    for (let root = pc + 24; root <= 72; root += 12) {
      const upper = upperIv.map(iv => root + iv).sort((x, y) => x - y);
      const lowest = rootInBass ? root : upper[0];
      if (lowest < 40 || upper[upper.length - 1] > 81) continue;
      out.push({ form: f.key, root, upper });
    }
  }
  return out;
}

function peBuild() {
  const pool = pePlayable();
  const prevIdx = peProg ? CADENCES.indexOf(peProg) : -1;
  const choices = pool.length > 1 ? pool.filter(i => i !== prevIdx) : pool;
  peProg = CADENCES[choices[Math.floor(Math.random() * choices.length)]];
  bassKeyRoot = Math.floor(Math.random() * 12);
  currentKeyDisplay = jazzNoteName(bassKeyRoot);

  const usePositions = bassExercise === 'positions' || bassVoicing === 'positions';
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const centre = arr => arr.reduce((x, y) => x + y, 0) / arr.length;
  // I → X → I drills (abc) use all three positions: the I chord starts in
  // A, B or C and comes back in the same one; the middle chord takes the
  // closest position (preferring a different one on a tie). Everything else
  // uses the A/B system.
  const abc = usePositions && peProg.abc;
  const formKeys = abc ? ['A', 'B', 'C'] : ['A', 'B'];
  const first = pick(formKeys); // the first chord's form is a free choice — vary it
  const lastIdx = peProg.chords.length - 1;
  const chords = peProg.chords.map(ch => ({ ch, pc: (bassKeyRoot + ch.degRoot) % 12 }));

  // The whole progression is planned at once (it's at most a handful of
  // chords), so a run of fourths that drifts downward is placed high enough
  // at the start never to have to leap back up an octave halfway through.
  const stages = chords.map(({ ch, pc }, i) => {
    let keys = i === 0 || (abc && i === lastIdx) ? [first] : formKeys;
    const forms = keys.map(k => ({
      key: k,
      intervals: usePositions
        ? CHORD_TYPES.find(c => c.pos === k && c.quality === PE_POSITION_QUALITY[ch.quality]).intervals
        : PE_ROOTLESS[ch.quality][k],
    }));
    return peCandidates(pc, forms, usePositions);
  });
  const fourth = i => [5, 7].includes((chords[i].pc - chords[i - 1].pc + 12) % 12);
  const allowed = (i, a, b) => !usePositions || abc || !fourth(i) || a.form !== b.form;

  // Dynamic programme: cheapest total motion ending in each candidate
  let layer = stages[0].map(c => ({ c, cost: Math.abs(centre(c.upper) - (usePositions ? 60 : 64)) * 0.5, path: [c] }));
  for (let i = 1; i < stages.length; i++) {
    layer = stages[i].map(c => {
      let best = null;
      for (const prev of layer) {
        if (!allowed(i, prev.c, c)) continue;
        const cost = prev.cost + peMotion(prev.c.upper, c.upper) + (abc && prev.c.form === c.form ? 0.01 : 0);
        if (!best || cost < best.cost) best = { c, cost, path: prev.path.concat([c]) };
      }
      return best;
    }).filter(Boolean);
  }
  const plan = layer.reduce((a, b) => (b.cost < a.cost ? b : a)).path;

  peChords = plan.map((v, i) => ({
    notes: usePositions ? [v.root, ...v.upper] : [36 + chords[i].pc, ...v.upper], // rootless: bass in octave 2
    degRoot: chords[i].ch.degRoot,
    name: chords[i].ch.name,
    pos: usePositions ? v.form : null,
  }));
  peStep = 0;
  peDone = false;
  peBusy = false;
  peHeard = false;
  peClean = true;
}

// ── SOUND ──
const PE_SPACING = 1.6;

// The key, when announced, comes with its tonic in the bass — a reference to
// hear the degrees against. Hard mode gives neither.
function pePlay(withReference, done, chords = peChords, keyRoot = bassKeyRoot) {
  melodyPlaying = true;
  peHeard = true;
  const events = [];
  let t = 0;
  if (withReference) {
    const tonic = 36 + keyRoot;
    events.push({ notes: [tonic, tonic + 12], at: 0, dur: 1.0 });
    t = 1.4;
  }
  chords.forEach((c, i) => events.push({ notes: c.notes, at: t + i * PE_SPACING, dur: PE_SPACING - 0.1 }));
  playSequence(events, {
    totalDur: t + chords.length * PE_SPACING,
    onEnd: () => { melodyPlaying = false; if (done) done(); },
  });
}

// Just the tonic — "major" or "minor" would give the progression away
function peIntro(done) {
  if (bassAnnounceKey) {
    speak(`key of ${speechify(currentKeyDisplay)}`, () => pePlay(true, done));
  } else {
    pePlay(false, done);
  }
}

// ── ANSWERS ──
function peAnswers() {
  if (bassExercise === 'name') {
    return pePlayable().sort((a, b) => a - b)
      .map(i => ({ value: String(i), label: CADENCES[i].name, sub: CADENCES[i].short.replace(/→/g, '→\u200b') }));
  }
  if (bassExercise === 'positions') {
    const out = [{ value: 'A', label: 'A position', sub: '1 3 5 7' }, { value: 'B', label: 'B position', sub: '1 7 3 5' }];
    // C only exists in the I → X → I drills
    if (pePlayable().some(i => CADENCES[i].abc)) out.push({ value: 'C', label: 'C position', sub: '1 5 7 3' });
    return out;
  }
  // roots: only the degrees the selected progressions use, in chromatic order
  const degs = new Set();
  for (const i of pePlayable()) CADENCES[i].chords.forEach(c => degs.add(c.degRoot));
  return [...degs].sort((a, b) => a - b).map(d => ({ value: String(d), label: ROOT_NUMERALS[d], sub: '' }));
}

function peBuildGrid() {
  const grid = document.getElementById('identifyGrid');
  grid.innerHTML = '';
  const answers = peAnswers();
  peOrder = answers.map(a => a.value);
  answers.forEach((a, n) => {
    const btn = document.createElement('button');
    btn.className = 'identify-btn' + (bassExercise === 'roots' ? ' roman' : '');
    btn.dataset.answer = a.value;
    const key = n < 9 ? `<span class="identify-key">${n + 1}</span>` : '';
    btn.innerHTML = `${key}${a.label}${a.sub ? `<span class="chord-label">${a.sub}</span>` : ''}`;
    btn.addEventListener('click', () => peAnswer(a.value));
    grid.appendChild(btn);
  });
}

function peResetButtons() {
  document.querySelectorAll('#identifyGrid .identify-btn').forEach(b => {
    b.classList.remove('wrong', 'correct', 'also', 'reveal');
    b.disabled = false;
  });
}

function peTruth() {
  if (bassExercise === 'name') return String(CADENCES.indexOf(peProg));
  const c = peChords[peStep];
  if (!c) return null; // every chord answered; the next progression is on its way
  return bassExercise === 'positions' ? c.pos : String(c.degRoot);
}

function peMark(value, cls) {
  const btn = [...document.querySelectorAll('#identifyGrid .identify-btn')].find(b => b.dataset.answer === value);
  if (btn) btn.classList.add(cls);
  return btn;
}

function peAnswer(value) {
  value = String(value);
  const onGameScreen = document.getElementById('game').classList.contains('active');
  if (!onGameScreen || !isProgEar() || !peHeard || peBusy || peDone) return;
  if (!listenGateOpen()) armListening();
  if (peTestLength) { peTestAnswer(value); return; }
  if (value !== peTruth()) {
    const btn = peMark(value, 'wrong');
    if (btn) btn.disabled = true;
    peClean = false;
    markAssignmentMistake(); // keep guessing — the progression no longer counts
    return;
  }
  peMark(value, 'correct');
  peRight();
}

// A right answer: reveal it, record it, move on
function peRight(skipped) {
  peBusy = true;
  if (bassExercise === 'name') {
    peStep = peChords.length; // the whole progression is revealed
    commitAssignmentResult(false);
    peRender();
    later(() => peFinish(skipped), 1100);
    return;
  }
  commitAssignmentResult(false);   // this chord's record
  peStep++;
  if (!skipped) playChordConfirmBeep();
  peRender();
  if (peStep >= peChords.length) { later(() => peFinish(skipped), 1100); return; }
  later(() => {
    beginAssignmentAttempt();      // next chord, fresh attempt
    peBusy = false;
    peResetButtons();
    roundStart = performance.now();
    peRender();
  }, 600);
}

function peFinish(skipped) {
  peDone = true;
  if (peClean && !skipped) {
    score++;
    document.getElementById('scoreDisplay').textContent = score;
    playSuccessChime();
    const flash = document.getElementById('successFlash');
    flash.classList.remove('show'); void flash.offsetWidth; flash.classList.add('show');
    const dot = document.createElement('div');
    dot.className = 'streak-dot';
    document.getElementById('streakDots').appendChild(dot);
  }
  renderMasteryDisplay(); // the name is safe to show now
  nextQuestion(peNext, 1400);
}

function peNext() {
  // An answer during the very first progression lands before the game goes
  // active — wait for that playback to finish rather than stopping here
  if (melodyPlaying) { later(peNext, 100); return; }
  if (!gameActive) return;
  peBuild();
  peTestBegin();
  beginAssignmentAttempt();
  peResetButtons();
  peRender();
  if (typeof cancelAnimationFrame === 'function' && animFrame) cancelAnimationFrame(animFrame);
  peIntro(() => {
    roundStart = performance.now();
    animFrame = requestAnimationFrame(gameLoop);
  });
}

// X: show the answer, charge the mistake, move on
function peSkip() {
  if (!isProgEar() || peBusy || peDone || !peHeard) return;
  if (peTestLength) { peTestAnswer(null); return; } // no answer = wrong, no reveal
  markAssignmentMistake();
  peClean = false;
  peMark(peTruth(), 'reveal');
  peRight(true);
}

// ── GAME HOOKS (called from app.js) ──
function peStartGame() {
  score = 0;
  peProg = null;
  peTestLog = [];
  peBuild();
  peTestBegin();
  beginAssignmentAttempt();
  peBuildGrid();
  buildPiano();
  updateDisplay();
  later(() => {
    peIntro(() => {
      gameActive = true;
      roundStart = performance.now();
      gameLoop();
    });
  }, 400);
}

function peReplay() {
  if (!peProg || melodyPlaying) return;
  pePlay(false, () => { roundStart = performance.now(); });
}

function peBest() {
  return parseInt(localStorage.getItem(`notechaser_hi_prog_${bassExercise}`) || '0');
}

function peAssignmentInfo() {
  if (!peProg) return null;
  const cIdx = CADENCES.indexOf(peProg);
  if (bassExercise === 'name') return { key: `prog-name:${cIdx}`, label: `${peProg.name} (name it)`, mode: 'bass' };
  const k = Math.min(peStep, peChords.length - 1);
  const c = peProg.chords[k];
  if (bassExercise === 'positions') return { key: `prog-pos:${cIdx}:${k}`, label: `${peProg.name} — ${c.name} (position)`, mode: 'bass' };
  return { key: `prog-root:${cIdx}:${k}`, label: `${peProg.name} — ${c.name} (root)`, mode: 'bass' };
}

// ── DISPLAY ──
function peRender() {
  if (!peProg) return;
  const n = peChords.length;
  const cur = Math.min(peStep, n - 1);
  const heading = document.getElementById('intervalDisplay');
  if (peTestLength) {
    // Never the answer, never right/wrong — just where you are in the test
    const q = `${Math.min(peTestLog.length, peTestLength)}/${peTestLength}`;
    heading.textContent = bassExercise === 'name' ? `Test ${q} — which progression?`
      : bassExercise === 'positions' ? `Test ${q} · Chord ${cur + 1} of ${n} · ${peChords[cur].name} — which position?`
      : `Test ${q} · Chord ${cur + 1} of ${n} — which root?`;
  } else if (bassExercise === 'name') {
    heading.textContent = peStep >= n ? peProg.name : 'Which progression?';
  } else if (peStep >= n) {
    heading.textContent = peProg.name;
  } else if (bassExercise === 'positions') {
    heading.textContent = `Chord ${cur + 1} of ${n} · ${peChords[cur].name} — which position?`;
  } else {
    heading.textContent = `Chord ${cur + 1} of ${n} — which root?`;
  }
  setNoteBoxLabels('Key', 'Answer');
  document.getElementById('noteFrom').textContent = bassAnnounceKey ? currentKeyDisplay : '?';
  const last = peStep > 0 ? peChords[Math.min(peStep, n) - 1] : null;
  document.getElementById('noteTarget').textContent = peTestLength ? '?' :
    bassExercise === 'name' ? (peStep >= n ? '✓' : '?')
    : last ? (bassExercise === 'positions' ? last.pos : ROOT_NUMERALS[last.degRoot]) : '?';
  document.getElementById('arrowDir').innerHTML = '&#127911;';
  document.getElementById('replayHint').innerHTML = 'Press <kbd>SPACE</kbd> or tap here to replay';
  updatePianoHighlights(null, null, null);
  peRenderSlots();
}

// The progression as slots: answered chords show their full Roman numeral
// (that's the vocabulary), the current one is highlighted, the rest wait.
function peRenderSlots() {
  const el = document.getElementById('progSlots');
  if (!el) return;
  // Naming the progression: even the number of slots is a clue, so no slots
  // until it's answered
  if (!isProgEar() || !peProg || (bassExercise === 'name' && (peTestLength || (!peDone && peStep < peChords.length)))) {
    el.style.display = 'none';
    return;
  }
  if (peTestLength) {
    // Your own answers so far, neutral — whether they're right waits for the end
    const given = (peTestLog[peTestLog.length - 1] || { answers: [] }).answers;
    el.innerHTML = peChords.map((c, i) => {
      const a = given[i];
      const text = a ? (a.given === null ? '–' : peAnswerLabel(a.given)) : '?';
      return `<span class="prog-slot${a ? ' given' : ''}${i === peStep ? ' current' : ''}">${text}</span>`;
    }).join('<span class="prog-arrow">→</span>');
    el.style.display = '';
    return;
  }
  el.innerHTML = peChords.map((c, i) => {
    const known = i < peStep;
    const current = i === peStep && !peDone && bassExercise !== 'name';
    const text = known ? `${c.name}${c.pos ? `<span class="slot-pos">${c.pos}</span>` : ''}` : '?';
    return `<span class="prog-slot${known ? ' known' : ''}${current ? ' current' : ''}">${text}</span>`;
  }).join('<span class="prog-arrow">→</span>');
  el.style.display = '';
}

// ── TEST MODE ──
function peAnswerLabel(v) {
  if (v === null || v === undefined) return '—';
  if (bassExercise === 'name') return CADENCES[+v] ? CADENCES[+v].name : v;
  if (bassExercise === 'roots') return ROOT_NUMERALS[+v];
  return v;
}

// A new progression in the test: remember what it was, to review afterwards
function peTestBegin() {
  if (!peTestLength) return;
  peTestLog.push({
    name: peProg.name,
    key: currentKeyDisplay,
    keyRoot: bassKeyRoot,
    chords: peChords.map(c => ({ notes: c.notes.slice(), name: c.name, pos: c.pos, degRoot: c.degRoot })),
    answers: [],
  });
}

// Lock the answer in and move on — no chime, no colours, no reveal
function peTestAnswer(value) {
  const truth = peTruth();
  const entry = peTestLog[peTestLog.length - 1];
  entry.answers.push({ given: value, truth, right: value === truth });
  if (value !== truth) markAssignmentMistake();
  commitAssignmentResult(false); // still feeds the overlearning records
  if (value !== null) {
    const btn = peMark(value, 'picked');
    if (btn) setTimeout(() => btn.classList.remove('picked'), 250);
  }
  peStep = bassExercise === 'name' ? peChords.length : peStep + 1;
  if (peStep >= peChords.length) {
    peDone = true;
    peBusy = true;
    peRender();
    if (peTestLog.length >= peTestLength) later(peEndTest, 500);
    else later(peNext, 700);
    return;
  }
  beginAssignmentAttempt();
  roundStart = performance.now();
  peRender();
}

let peTestFinished = false;

function peEndTest() {
  if (!gameActive) return;
  peTestFinished = true;
  gameActive = false; // finished, not abandoned: nothing left to charge as a mistake
  endGame(false);
  peTestFinished = false;
}

// Called by endGame: score, best, and the full review
function peShowTestResults() {
  const answers = peTestLog.flatMap(e => e.answers);
  const right = answers.filter(a => a.right).length;
  const perfect = peTestLog.filter(e => e.answers.length && e.answers.every(a => a.right)).length;
  const pct = answers.length ? Math.round(100 * right / answers.length) : 0;
  const bestKey = `notechaser_hi_test_${bassExercise}_${peTestLength}`;
  let prev = 0;
  try { prev = parseInt(localStorage.getItem(bestKey) || '0') || 0; } catch (e) {}
  const isNewBest = pct > prev;
  if (isNewBest) { try { localStorage.setItem(bestKey, String(pct)); } catch (e) {} }

  const title = document.querySelector('#gameover .go-title');
  title.textContent = pct === 100 ? 'PERFECT!' : 'TEST DONE';
  title.classList.add('test');
  document.getElementById('goScore').textContent = `${right}/${answers.length}`;
  document.getElementById('goScoreLabel').textContent = bassExercise === 'name'
    ? `Progressions named · ${pct}%`
    : `${bassExercise === 'roots' ? 'Roots' : 'Positions'} right · ${pct}% · ${perfect}/${peTestLog.length} progressions perfect`;
  const bestEl = document.getElementById('goBest');
  if (isNewBest && pct > 0) { bestEl.textContent = 'NEW BEST!'; bestEl.className = 'go-best go-new-best'; }
  else { bestEl.textContent = `BEST: ${prev}%`; bestEl.className = 'go-best'; }

  const review = document.getElementById('goReview');
  const legend = bassExercise === 'name' ? ''
    : '<div class="review-legend">Each chord shows the right answer — <b class="ok">green</b> when you had it, <b class="bad">yellow</b> with <s>yours</s> struck out when you didn\'t. ▶ plays it again.</div>';
  review.innerHTML = legend + peTestLog.map((e, i) => {
    const ok = e.answers.length && e.answers.every(a => a.right);
    let body;
    if (bassExercise === 'name') {
      const a = e.answers[0];
      body = ok ? '' : `<div class="review-detail">you said <s>${peAnswerLabel(a && a.given)}</s></div>`;
    } else {
      body = '<div class="review-chips">' + e.chords.map((c, k) => {
        const a = e.answers[k];
        const truthLabel = bassExercise === 'positions' ? c.pos : ROOT_NUMERALS[c.degRoot];
        const wrong = a && !a.right ? ` <s>${peAnswerLabel(a.given)}</s>` : '';
        return `<span class="review-chip ${a && a.right ? 'ok' : 'bad'}">${c.name} <b>${truthLabel}</b>${wrong}</span>`;
      }).join('') + '</div>';
    }
    return `<div class="review-row ${ok ? 'ok' : 'bad'}">
      <button class="review-play" onclick="peReviewPlay(${i})" title="Hear it again">&#9654;</button>
      <div class="review-main"><div class="review-head">${i + 1}. ${ok ? '✓' : '✗'} ${e.name} <span class="review-key">in ${e.key}</span></div>${body}</div>
    </div>`;
  }).join('');
  review.style.display = '';
}

function peReviewPlay(i) {
  const e = peTestLog[i];
  if (!e) return;
  initAudio();
  cancelSequences();
  stopAllVoices();
  pePlay(true, null, e.chords, e.keyRoot);
}

// Show the remembered Practice/Test choice
if (document.querySelector(".pe-test-btn")) setPeTest(peTestLength);
