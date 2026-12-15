// NoteChaser — Data Constants
// ── NOTE / INTERVAL DATA ──
const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const NOTE_NAMES_FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];

// Jazz-friendly note naming: randomly pick sharp or flat for enharmonic keys,
// weighted towards how common each spelling is in jazz
// Bb ≫ A#, Eb ≫ D#, Ab > G#, Db > C#, Gb ≈ F#
const ENHARMONIC_FLAT_WEIGHT = {
  1: 0.5,   // C#/Db — both common, 50/50
  3: 0.8,   // D#/Eb — Eb much more common
  6: 0.5,   // F#/Gb — both common, 50/50
  8: 0.7,   // G#/Ab — Ab more common
  10: 0.9,  // A#/Bb — Bb overwhelmingly more common
};

function jazzNoteName(pitchClass) {
  const pc = ((pitchClass % 12) + 12) % 12;
  const flatWeight = ENHARMONIC_FLAT_WEIGHT[pc];
  if (flatWeight === undefined) return NOTE_NAMES[pc]; // natural note
  //return NOTE_NAMES_FLAT[pc] 
  return Math.random() < flatWeight ? NOTE_NAMES_FLAT[pc] : NOTE_NAMES[pc];
}

const INTERVALS = [
  { name: 'Minor 2nd',  semitones: 1,  short: 'm2' },
  { name: 'Major 2nd',  semitones: 2,  short: 'M2' },
  { name: 'Minor 3rd',  semitones: 3,  short: 'm3' },
  { name: 'Major 3rd',  semitones: 4,  short: 'M3' },
  { name: 'Perfect 4th', semitones: 5, short: 'P4' },
  { name: 'Tritone',    semitones: 6,  short: 'TT' },
  { name: 'Perfect 5th', semitones: 7, short: 'P5' },
  { name: 'Minor 6th',  semitones: 8,  short: 'm6' },
  { name: 'Major 6th',  semitones: 9,  short: 'M6' },
  { name: 'Minor 7th',  semitones: 10, short: 'm7' },
  { name: 'Major 7th',  semitones: 11, short: 'M7' },
  { name: 'Octave',     semitones: 12, short: 'P8' },
  // Jazz extensions — useful for root mode (train b9, 9, #11, 13 from root)
  { name: 'Flat 9',     semitones: 13, short: 'b9',  jazz: true },
  { name: '9th',        semitones: 14, short: '9',   jazz: true },
  { name: 'Sharp 9',    semitones: 15, short: '#9',  jazz: true },
  { name: '11th',       semitones: 17, short: '11',  jazz: true },
  { name: 'Sharp 11',   semitones: 18, short: '#11', jazz: true },
  { name: 'Flat 13',    semitones: 20, short: 'b13', jazz: true },
  { name: '13th',       semitones: 21, short: '13',  jazz: true },
];

const SCALES = [
  // Church Modes
  { name: 'Ionian',       intervals: [0,2,4,5,7,9,11], chord: [0,4,7,11], chordName: 'Maj7', cat: 'church' },
  { name: 'Dorian',       intervals: [0,2,3,5,7,9,10], chord: [0,3,7,10], chordName: 'm7', cat: 'church' },
  { name: 'Phrygian',     intervals: [0,1,3,5,7,8,10], chord: [0,3,7,10], chordName: 'm7', cat: 'church' },
  { name: 'Lydian',       intervals: [0,2,4,6,7,9,11], chord: [0,4,7,11], chordName: 'Maj7', cat: 'church' },
  { name: 'Mixolydian',   intervals: [0,2,4,5,7,9,10], chord: [0,4,7,10], chordName: '7', cat: 'church' },
  { name: 'Aeolian',      intervals: [0,2,3,5,7,8,10], chord: [0,3,7,10], chordName: 'm7', cat: 'church' },
  { name: 'Locrian',      intervals: [0,1,3,5,6,8,10], chord: [0,3,6,10], chordName: 'm7♭5', cat: 'church' },
  // Minor variants
  { name: 'Melodic Min',  intervals: [0,2,3,5,7,9,11], chord: [0,3,7,11], chordName: 'mMaj7', cat: 'minor' },
  { name: 'Harmonic Min', intervals: [0,2,3,5,7,8,11], chord: [0,3,7,11], chordName: 'mMaj7', cat: 'minor' },
  // Bebop
  { name: 'Maj Bebop',    intervals: [0,2,4,5,7,8,9,11], chord: [0,4,7,11], chordName: 'Maj7', cat: 'bebop' },
  { name: 'Dom Bebop',    intervals: [0,2,4,5,7,9,10,11], chord: [0,4,7,10], chordName: '7', cat: 'bebop' },
  // Blues
  { name: 'Maj Blues',     intervals: [0,2,3,4,7,9],  chord: [0,4,7,10], chordName: '7', cat: 'blues' },
  { name: 'Min Blues',     intervals: [0,3,5,6,7,10], chord: [0,3,7,10], chordName: 'm7', cat: 'blues' },
  // Jazz
  { name: 'Altered',       intervals: [0,1,3,4,6,8,10], chord: [0,4,8,10], chordName: '7alt', cat: 'jazz' },
  { name: 'Mixo ♭9♭13',   intervals: [0,1,4,5,7,8,10], chord: [0,4,7,10], chordName: '7', cat: 'jazz' },
  { name: 'Whole Tone',    intervals: [0,2,4,6,8,10],   chord: [0,4,8,10], chordName: 'aug7', cat: 'jazz' },
  { name: 'Dim WH',        intervals: [0,1,3,4,6,7,9,10], chord: [0,3,6,9], chordName: 'dim7', cat: 'jazz' },
  { name: 'Dim HW',        intervals: [0,2,3,5,6,8,9,11], chord: [0,4,7,10], chordName: '7', cat: 'jazz' },
  { name: 'Maj #11',        intervals: [0,2,4,6,7,9,11], chord: [0,4,7,11], chordName: 'Maj7', cat: 'jazz' },
  { name: 'Mixo #11',      intervals: [0,2,4,6,7,9,10], chord: [0,4,7,10], chordName: '7', cat: 'jazz' },
  { name: 'Lydian Aug',    intervals: [0,2,4,6,8,9,11], chord: [0,4,8,11], chordName: 'Maj7#5', cat: 'jazz' },
  { name: 'Loc ♮2',        intervals: [0,2,3,5,6,8,10], chord: [0,3,6,10], chordName: 'm7♭5', cat: 'jazz' },
];

// Interval name → semitone translator
// Supports: 1, b2, 2, b3, 3, 4, #4, b5, 5, #5, b6, 6, b7, 7
// Upper octave: b9, 9, #9, b10, 10, 11, #11, b13, 13
// Prefixed intervals keep stacking upward
const IV = {
  '1':0, 'b2':1, '2':2, '#2':3, 'b3':3, '3':4, '4':5, '#4':6,
  'b5':6, '5':7, '#5':8, 'b6':8, '6':9, 'bb7':9, 'b7':10, '7':11,
  '8':12, 'b9':13, '9':14, '#9':15, 'b10':15, '10':16,
  '11':17, '#11':18, 'b12':18, '12':19, 'b13':20, '13':21, '#13':22,
  '14':23, 'b15':23, '15':24, '#15':25, 'b16':25, '16':26, '#16':27, 'b17':27, '17':28, '#17':29, 'b18':29, '18':30, 'b19':30, '19':31, '#19':32,
};
function iv(str) {
  // Parse interval string like "1 3 5 b7 9" → [0, 4, 7, 10, 14]
  // Automatically ensures ascending voicing order (bumps notes up octave if needed)
  const raw = str.trim().split(/\s+/).map(s => {
    if (IV[s] !== undefined) return IV[s];
    const n = parseInt(s);
    if (!isNaN(n)) return n; // fallback to raw semitones
    console.warn('Unknown interval:', s);
    return 0;
  });
  // Ensure ascending: if a note is lower than the previous, bump it up 12
  for (let i = 1; i < raw.length; i++) {
    while (raw[i] <= raw[i - 1]) raw[i] += 12;
  }
  return raw;
}

const CHORD_TYPES = [
  // Triads
  { name: 'Major',      short: 'Maj',   intervals: iv('1 3 5'),        cat: 'triad' },
  { name: 'Major 1st', short: 'Maj/3', intervals: iv('3 5 8'),        cat: 'triad' },
  { name: 'Major 2nd', short: 'Maj/5', intervals: iv('5 8 10'),       cat: 'triad' },
  { name: 'Minor',      short: 'min',   intervals: iv('1 b3 5'),       cat: 'triad' },
  { name: 'Minor 1st', short: 'min/b3', intervals: iv('b3 5 8'),      cat: 'triad' },
  { name: 'Minor 2nd', short: 'min/5',  intervals: iv('5 8 b10'),     cat: 'triad' },
  { name: 'Diminished', short: 'dim',   intervals: iv('1 b3 b5'),      cat: 'triad' },
  { name: 'Augmented',  short: 'aug',   intervals: iv('1 3 #5'),       cat: 'triad' },
  { name: 'Sus2',       short: 'sus2',  intervals: iv('1 2 5'),        cat: 'triad' },
  { name: 'Sus4',       short: 'sus4',  intervals: iv('1 4 5'),        cat: 'triad' },
  // Seventh chords
  { name: 'Maj7',       short: 'Maj7',  intervals: iv('1 3 5 7'),      cat: '7th' },
  { name: 'Dom7',       short: '7',     intervals: iv('1 3 5 b7'),     cat: '7th' },
  { name: 'Min7',       short: 'm7',    intervals: iv('1 b3 5 b7'),    cat: '7th' },
  { name: 'Min(Maj7)',  short: 'mM7',   intervals: iv('1 b3 5 7'),     cat: '7th' },
  { name: 'Dim7',       short: 'dim7',  intervals: iv('1 b3 b5 6'),    cat: '7th' },
  { name: 'Half-Dim7',  short: 'm7b5',  intervals: iv('1 b3 b5 b7'),   cat: '7th' },
  { name: 'Aug7',       short: 'aug7',  intervals: iv('1 3 #5 b7'),    cat: '7th' },
  // Extensions
  { name: '9',          short: '9',     intervals: iv('1 3 5 b7 9'),   cat: 'ext' },
  { name: 'min9',       short: 'm9',    intervals: iv('1 b3 5 b7 9'),  cat: 'ext' },
  { name: 'Maj9',       short: 'Maj9',  intervals: iv('1 3 5 7 9'),    cat: 'ext' },
  // Rootless Type A
  { name: 'Maj7 RL-A',    short: 'Maj7 A', intervals: iv('7 3 5'),        cat: 'rootless-A' },
  { name: 'Dom7 RL-A',    short: '7 A',    intervals: iv('3 b7 9'),       cat: 'rootless-A' },
  { name: 'Min7 RL-A',    short: 'm7 A',   intervals: iv('b7 b3 5'),      cat: 'rootless-A' },
  // Rootless Minor Type A
  { name: 'Min7♭5 RL-A',  short: 'ø A',    intervals: iv('b7 b3 b5'),     cat: 'rootless-A' },
  { name: 'Dom7b9 RL-A',    short: '7b9 A',    intervals: iv('3 b7 b9'),  cat: 'rootless-A' },
  //{ name: 'Min7 RL-A 11',    short: 'm7 A 11',   intervals: iv('b3 b7 9 11'),      cat: 'rootless-A' }, 
  //
  //{ name: 'Dom9 RL-A',    short: '9 A',    intervals: iv('3 b7 9 11'),      cat: 'rootless-A' },
  // Rootless Type B
  { name: 'Maj7 RL-B',    short: 'Maj7 B', intervals: iv('3 7 9'),        cat: 'rootless-B' },
  { name: 'Dom7 RL-B',    short: '7 B',    intervals: iv('b7 3 13'),      cat: 'rootless-B' },
  //{ name: 'Dom7 RL-B 13',    short: '13 B',    intervals: iv('b7 9 3 13'),      cat: 'rootless-B' },
  //{ name: 'Dom7 RL-B 13 wide',    short: '13 B wide',    intervals: iv('b7 3 13 9'),      cat: 'rootless-B' },
  { name: 'Min7 RL-B',    short: 'm7 B',   intervals: iv('b3 b7 9'),      cat: 'rootless-B' },
  //{ name: 'Min7 RL-B 11',    short: 'm7 B 11',   intervals: iv('b7 9 b3 11'),      cat: 'rootless-B' },
  //{ name: 'Min7♭5 RL-B',  short: 'ø B',    intervals: iv('b7 b9 b3 b5'),    cat: 'rootless-B' },
  //{ name: 'Dom9 RL-B',    short: '9 B',    intervals: iv('b7 9 3 13'),      cat: 'rootless-B' },

    // Rootless Minor Type B
  { name: 'Min7♭5 RL-B',  short: 'ø B',    intervals: iv('b3 b7 1'),     cat: 'rootless-B' },
  { name: 'Dom7#5 RL-B',    short: '7#5 B',    intervals: iv('b7 3 #5'),  cat: 'rootless-B' },




  // Shell voicings (root + guide tones)
  { name: 'Maj7 Shell',   short: 'Maj7 sh', intervals: iv('1 3 7'),         cat: 'shell' },
  { name: 'Dom7 Shell',   short: '7 sh',    intervals: iv('1 3 b7'),        cat: 'shell' },
  { name: 'Min7 Shell',   short: 'm7 sh',   intervals: iv('1 b3 b7'),       cat: 'shell' },
  { name: 'Min7♭5 Shell', short: 'ø sh',    intervals: iv('1 b3 b7'),       cat: 'shell' },
  // moving up the major pentatonic scale using magic voicings by Open Studio https://www.youtube.com/shorts/q57jO0C0-PI, each starting on the next note of the pentatonic scale (1 2 3 5 6)
  { name: 'Home one', short: 'home 1',    intervals: iv('3 6 9 12 15'),       cat: 'shell' },
  { name: 'Home two', short: 'home 2',    intervals: iv('5 8 10 13 16'),       cat: 'shell' },
  { name: 'Home three', short: 'home 3',    intervals: iv('6 9 12 15 17'),       cat: 'shell' },
  { name: 'Home four', short: 'home 4',    intervals: iv('1 3 6 9 12'),       cat: 'shell' },
  { name: 'Home five', short: 'home 5',    intervals: iv('2 5 8 10 13'),       cat: 'shell' },


  // guide tones only 3/7 and 7/3 for all chord types, plus some extra ones for fun
  { name: 'Guide 3/7 Major',    short: '3/7',    intervals: iv('3 7'),             cat: 'guide' },
  { name: 'Guide 7/3 Major',    short: '7/3',    intervals: iv('7 3'),             cat: 'guide' },
  { name: 'Guide 3/7 Dom',      short: '3/7 dom',    intervals: iv('3 b7'),        cat: 'guide' },
  { name: 'Guide 7/3 Dom',      short: '7/3 dom',    intervals: iv('b7 3'),        cat: 'guide' },
  { name: 'Guide 3/7 Min',      short: '3/7 min',    intervals: iv('b3 b7'),       cat: 'guide' },
  { name: 'Guide 7/3 Min',      short: '7/3 min',    intervals: iv('b7 b3'),       cat: 'guide' },
  
  { name: 'Guide 3/7 Dom flat 9',      short: '3/7 dom',    intervals: iv('3 b7 b9'),        cat: 'guide' },
  { name: 'Guide 7/3 Dom flat 13',      short: '7/3 dom',    intervals: iv('b7 3 b13'),        cat: 'guide' },

  { name: 'Guide 3/7 Dom 9',      short: '3/7 dom',    intervals: iv('3 b7 9'),        cat: 'guide' },
  { name: 'Guide 7/3 Dom 13',      short: '7/3 dom',    intervals: iv('b7 3 13'),        cat: 'guide' },
  { name: 'Guide 3/7/9 Major',    short: '3/7/9',    intervals: iv('3 7 9'),        cat: 'guide' },
  { name: 'Guide 7/3/13 Major',    short: '7/3/13',    intervals: iv('7 3 13'),         cat: 'guide' },
  { name: 'Guide 3/7/9 Minor',    short: '3/7/min',    intervals: iv('b3 b7 9'),      cat: 'guide' },
  { name: 'Guide 7/3/5 Minor',    short: '7/3/min',    intervals: iv('b7 b3 5'),           cat: 'guide' },
  { name: 'Guide 3/7/9 Minor Major',    short: '3/7/minmaj',    intervals: iv('b3 7 9'),            cat: 'guide' },
  { name: 'Guide half dim',    short: 'halfdim',    intervals: iv('b3 b5 b7 1'),            cat: 'guide' },
  // { name: 'Quartal 3',    short: 'Q3',     intervals: iv('1 4 b7'),         cat: 'quartal' },
  // { name: 'Quartal 4',    short: 'Q4',     intervals: iv('1 4 b7 b10'),     cat: 'quartal' },
  // { name: 'Quartal 5',    short: 'Q5',     intervals: iv('1 4 b7 b10 b13'), cat: 'quartal' },
  // { name: 'So What',      short: 'SW',     intervals: iv('1 4 b7 b10 12'),  cat: 'quartal' },
  // { name: 'Kenny B.',     short: 'KB',     intervals: iv('1 4 b7 9 12'),    cat: 'quartal' },
  // { name: 'RL Maj Q13',   short: 'Q6',     intervals: [-1,4,9,14],          cat: 'quartal' },
  // { name: 'RL Dom Q13',   short: 'Q6dom',  intervals: [-2,4,9,14],          cat: 'quartal' },
  // { name: 'RL Dom Qb13',  short: 'Q6b13',  intervals: [-2,4,8,14],          cat: 'quartal' },
  // { name: 'RL Dom Qb13b9',  short: 'Q6b13b9',  intervals: [-2,4,8,13],          cat: 'quartal' },
  // { name: 'RL min 6',     short: 'Qm6',    intervals: [-2,3,9,14],          cat: 'quartal' },
];

// Jazz chord voicing qualities (Type A = 3rd on bottom, Type B = 7th on bottom)
// ── BEBOP LICKS ──
// Each lick is an array of semitones relative to the root (0 = root)
// Negative values = below root, positive = above
const LICKS = [
  { name: 'two note enclosure above/below', cat: 'basic', notes: [2, -1, 0] },
  { name: 'Enclosures up Maj (above/below)', cat: 'bebop', notes: [2, -1, 0, 4, 1, 2, 5, 3, 4, 7, 4, 5, 9, 6, 7, 11, 8, 9, 12, 10, 11, 12] },
  { name: 'Enclosures up Maj (below/above)', cat: 'bebop', notes: [-1, 2, 0, 1, 4, 2, 3, 5, 4, 4, 7, 5, 6, 9, 7, 8, 11, 9, 10, 12, 11, 12] },
  { name: 'Run-through up Maj', cat: 'bebop', notes: [-1, 0, 2, 0, 1, 2, 4, 2, 3, 4, 5, 4, 4, 5, 7, 5, 6, 7, 9, 7, 8, 9, 11, 9, 10, 11, 12, 11, 12] },
  { name: '4-note Enclosure up Maj', cat: 'bebop', notes: [2, 1, -1, 0, 4, 3, 1, 2, 3, 2, 5, 4, 7, 6, 4, 5, 9, 8, 6, 7, 11, 10, 8, 9, 10, 9, 12, 11, 12] },
  { name: '1-2-3-5', cat: 'basic', notes: [0, 2, 4, 7] },
  { name: '1-3-5-7', cat: 'basic', notes: [0, 4, 7, 11] },
  { name: '5-4-3-1', cat: 'basic', notes: [7, 5, 4, 0] },
  { name: 'Enclosure 3rd', cat: 'bebop', notes: [5, 3, 4, 0, 2] },
  { name: 'Enclosure Root', cat: 'bebop', notes: [2, -1, 0, 4, 7] },
  { name: 'Honeysuckle Rose', cat: 'bebop', notes: [4, 0, 2, -1, 0] },
  { name: 'Parker #1', cat: 'bebop', notes: [0, 2, 4, 5, 7, 4, 2, 0] },
  { name: 'Parker #2', cat: 'bebop', notes: [0, 11, 7, 4, 5, 7, 9, 11, 12] },
  { name: 'Approach 3rd', cat: 'bebop', notes: [2, 3, 5, 4] },
  { name: 'Approach 7th', cat: 'bebop', notes: [9, 10, 12, 11] },
  { name: 'Bebop Run', cat: 'bebop', notes: [0, 2, 4, 5, 7, 9, 10, 11, 12] },
  { name: 'Minor Cry', cat: 'minor', notes: [0, 3, 5, 7, 10, 12, 10, 7] },
  { name: 'Minor Turn', cat: 'minor', notes: [0, 2, 3, 5, 3, 2, 0, -2] },
  { name: 'Minor Encl.', cat: 'minor', notes: [5, 2, 4, 3, 0, 3, 7] },
  { name: 'ii-V Lick #1', cat: 'ii-V', notes: [0, 2, 4, 5, 4, 2, 1, 0] },
  { name: 'ii-V Lick #2', cat: 'ii-V', notes: [7, 5, 4, 2, 0, 1, -1, 0] },
  { name: 'ii-V Lick #3', cat: 'ii-V', notes: [0, 2, 3, 5, 7, 9, 7, 5, 4, 2, 0] },
  { name: 'Coltrane', cat: 'advanced', notes: [0, 4, 7, 11, 14, 11, 7, 4, 0] },
  { name: 'Digital Pattern', cat: 'advanced', notes: [0, 2, 4, 7, 2, 4, 7, 9] },
  { name: 'Pentatonic Run', cat: 'advanced', notes: [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0] }
];

const VOICINGS = {
  'm7':    { A: [3, 7, 10, 14],  B: [10, 14, 15, 19] },
  '7':     { A: [4, 9, 10, 14],  B: [10, 14, 16, 21] },
  'Maj7':  { A: [0, 4, 7, 11],  B: [11, 14, 16, 19] },
  'm7b5':  { A: [3, 6, 10, 14],  B: [10, 14, 15, 18] },
  '7alt':  { A: [4, 8, 10, 13],  B: [10, 13, 16, 20] },
  'm6':    { A: [3, 7, 9, 14],   B: [9, 14, 15, 19] },
  'IV7':   { A: [4, 7, 10, 14],  B: [10, 14, 16, 19] },
  'thirds': { A: [0, 4],  B: [0,4] },
  'majortriad': { A: [0, 4, 7],  B: [0,4,7] },
};

const CADENCES = [
  {
    name: 'ii-V-I', short: 'ii⁷→V⁷→I△', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'ii-7',    quality: 'm7' },
      { degRoot: 7,  name: 'V7',      quality: '7' },
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
    ]
  },
  {
    name: 'Turnaround', short: 'I→vi⁷→ii⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
      { degRoot: 9,  name: 'vi-7',    quality: 'm7' },
      { degRoot: 2,  name: 'ii-7',    quality: 'm7' },
      { degRoot: 7,  name: 'V7',      quality: '7' },
    ]
  },
  {
    name: 'Minor ii-V-i', short: 'iiø→V⁷alt→i⁶', cat: 'minor',
    chords: [
      { degRoot: 2,  name: 'iiø7',    quality: 'm7b5' },
      { degRoot: 7,  name: 'V7alt',   quality: '7alt' },
      { degRoot: 0,  name: 'i-6',     quality: 'm6' },
    ]
  },
  {
    // Was labelled "Rhythm Bridge", which it isn't — the real one (III7 VI7
    // II7 V7) is appended below. Same slot, so its saved progress stays put.
    name: 'I-IV7-iii-vi', short: 'I△→IV⁷→iii⁷→vi⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
      { degRoot: 5,  name: 'IV7',     quality: 'IV7' },
      { degRoot: 4,  name: 'iii-7',   quality: 'm7' },
      { degRoot: 9,  name: 'vi-7',    quality: 'm7' },
    ]
  },
  {
    name: 'ii-V', short: 'ii⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'ii-7',    quality: 'm7' },
      { degRoot: 7,  name: 'V7',      quality: '7' },
    ]
  },
  {
    name: 'Plagal', short: 'I△→IV△→I△', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
      { degRoot: 5,  name: 'IVMaj7',  quality: 'Maj7' },
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
    ]
  },
  // Single chords
  {
    name: 'thirds', short: '3rds', cat: 'single',
    chords: [ { degRoot: 0, name: 'Thirds', quality: 'thirds' } ]
  },
  {
    name: 'major triad', short: 'Maj triad', cat: 'single',
    chords: [ { degRoot: 0, name: 'Major triad', quality: 'majortriad' } ]
  },
  {
    name: 'IMaj7', short: 'I△', cat: 'single',
    chords: [ { degRoot: 0, name: 'IMaj7', quality: 'Maj7' } ]
  },
  {
    name: 'Im7', short: 'i⁷', cat: 'single',
    chords: [ { degRoot: 0, name: 'Im7', quality: 'm7' } ]
  },
  {
    name: 'V7', short: 'V⁷', cat: 'single',
    chords: [ { degRoot: 7, name: 'V7', quality: '7' } ]
  },
  {
    name: 'iim7', short: 'ii⁷', cat: 'single',
    chords: [ { degRoot: 2, name: 'ii-7', quality: 'm7' } ]
  },
];

// ── CHORD PROGRESSIONS (for MIDI voicing practice) ──
// Each chord references a CHORD_TYPES entry by name + a degree root
const PROGRESSIONS = [
  {
    name: 'ii-V-I in A', short: 'ii⁷→V⁷→I△ (A)', cat: 'major',
    chords: [
      { degRoot: 2, chordName: 'Min7 RL-A' },
      { degRoot: 7, chordName: 'Dom7 RL-A' },
      { degRoot: 0, chordName: 'Maj7 RL-A' },
    ]
  },
  {
    name: 'ii-V-I in B', short: 'ii⁷→V⁷→I△ (B)', cat: 'major',
    chords: [
      { degRoot: 2, chordName: 'Min7 RL-B' },
      { degRoot: 7, chordName: 'Dom7 RL-B' },
      { degRoot: 0, chordName: 'Maj7 RL-B' },
    ]
  },
  {
    name: 'minor ii-V-I in A', short: 'iim⁷b5→V⁷b9→Im7 (A)', cat: 'minor',
    chords: [
      { degRoot: 2, chordName: 'Min7♭5 RL-A' },
      { degRoot: 7, chordName: 'Dom7b9 RL-A' },
      { degRoot: 0, chordName: 'Min7 RL-A'  },
    ]
  },
  {
    name: 'minor ii-V-I in B', short: 'iim⁷b5→V⁷b9→Im7 (B)', cat: 'minor',
    chords: [
      { degRoot: 2, chordName: 'Min7♭5 RL-B' },
      { degRoot: 7, chordName: 'Dom7#5 RL-B' },
      { degRoot: 0, chordName: 'Min7 RL-B'  },
    ]
  },
  {
    name: 'Up pentatonic major scale', short: 'Up pentatonic', cat: 'pentatonic',
    chords: [
      { degRoot: 0, chordName: 'Home one' },
      { degRoot: 0, chordName: 'Home two' },
      { degRoot: 0, chordName: 'Home three' },
      { degRoot: 0, chordName: 'Home four' },
      { degRoot: 0, chordName: 'Home five' },
    ]
  }
];

// ── SPEECH MAP (human-readable pronunciation for TTS) ──
const SPEECH_MAP = {
  // Chord types
  'Major':'Major', 'Minor':'Minor', 'Diminished':'Diminished', 'Augmented':'Augmented',
  'Sus2':'Suspended 2', 'Sus4':'Suspended 4', 'Maj7':'Major 7', 'Dom7':'Dominant 7',
  'Min7':'Minor 7', 'Min(Maj7)':'Minor Major 7', 'Dim7':'Diminished 7',
  'Half-Dim7':'Half Diminished 7', 'Aug7':'Augmented 7', '9':'Dominant 9',
  'min9':'Minor 9', 'Maj9':'Major 9',
  // Rootless A
  'Maj7 RL-A':'Major 7, rootless A', 'Dom7 RL-A':'Dominant 7, rootless A',
  'Dom7 RL-A 13':'Dominant 7 13, rootless A',
  'Min7 RL-A':'Minor 7, rootless A',
  'Min7 RL-A 11':'Minor 7 11, rootless A',
  'Min7♭5 RL-A':'Minor 7 flat 5, rootless A',
  'Dom9 RL-A':'Dominant 9, rootless A',
  // Rootless B
  'Maj7 RL-B':'Major 7, rootless B', 'Dom7 RL-B':'Dominant 7, rootless B',
  'Dom7 RL-B 13':'Dominant 7 13, rootless B',
  'Dom7 RL-B 13 wide':'Dominant 7 13 wide, rootless B',
  'Min7 RL-B':'Minor 7, rootless B', 'Min7 RL-B 11':'Minor 7 11, rootless B',
  'Min7♭5 RL-B':'Minor 7 flat 5, rootless B',
  'Dom9 RL-B':'Dominant 9, rootless B',
  // Shells
  'Maj7 Shell':'Major 7, shell', 'Dom7 Shell':'Dominant 7, shell',
  'Min7 Shell':'Minor 7, shell', 'Min7♭5 Shell':'Minor 7 flat 5, shell',
  // Quartal
  'Quartal 3':'Quartal 3 note', 'Quartal 4':'Quartal 4 note',
  'Quartal 5':'Quartal 5 note', 'So What':'So What voicing',
  'Kenny B.':'Kenny Barron voicing',
  'Rootless Maj Quartal 13':'Rootless Major Quartal 13',
  'Rootless Dom Quartal 13':'Rootless Dominant Quartal 13',
  'Rootless Min Quartal 13':'Rootless Minor Quartal 13',
  'RL Maj Q13':'Rootless Major Quartal 13',
  'RL Dom Q13':'Rootless Dominant Quartal 13',
  'RL Min Q13':'Rootless Minor Quartal 13',
  'RL Dom Qb13':'Rootless Dominant Quartal flat 13',
  'RL Dom Qb13b9':'Rootless Dominant Quartal flat 13 flat 9',
  // Progressions & cadences
  'ii-V-I':'two five one',
  'ii-V-I in A':'two five one, type A',
  'ii-V-I in B':'two five one, type B',
  'minor ii-V-I in A': 'minor two five one, type A',
  'minor ii-V-I in B': 'minor two five one, type B',
  'Turnaround':'turnaround',
  'Minor ii-V-i':'minor two five one',
  'I-IV7-iii-vi':'one, four seven, three, six',
  'ii-V':'two five',
  'Plagal':'plagal',
  'IMaj7':'one major 7',
  'Im7':'one minor 7',
  'V7':'five dominant 7',
  'iim7':'two minor 7',
};

// Helper: look up speech-friendly name, with note name sharpening
function speechify(text) {
  return (SPEECH_MAP[text] || text).replace(/#/g, ' sharp').replace(/♭/g, ' flat').replace(/([A-G])b/g, '$1 flat');
}

// MIDI note helpers: A4 = 69 = 440Hz

// ── A / B / C POSITIONS (with root) ──
// Every 7th chord — or its 6th version — voiced with the root in the bass:
//   A = 1 3 5 7   (close)
//   B = 1 7 3 5   (7th straight above the root, 3 and 5 an octave up)
//   C = 1 5 7 3   (3rd on top, an octave up)
// iv() stacks each degree above the one before, so the spellings below are
// literally the voicings. Appended rather than inserted: CHORD_TYPES indices
// are the keys of saved progress, and shifting them would scramble it.
const POSITION_QUALITIES = [
  { q: 'Maj7',      sp: 'Major 7',           t3: '3',  t5: '5',  t7: '7'  },
  { q: 'Maj6',      sp: 'Major 6',           t3: '3',  t5: '5',  t7: '6'  },
  { q: 'Dom7',      sp: 'Dominant 7',        t3: '3',  t5: '5',  t7: 'b7' },
  { q: 'Min7',      sp: 'Minor 7',           t3: 'b3', t5: '5',  t7: 'b7' },
  { q: 'Min6',      sp: 'Minor 6',           t3: 'b3', t5: '5',  t7: '6'  },
  { q: 'Min(Maj7)', sp: 'Minor Major 7',     t3: 'b3', t5: '5',  t7: '7'  },
  { q: 'Half-Dim7', sp: 'Half Diminished 7', t3: 'b3', t5: 'b5', t7: 'b7' },
  { q: 'Dim7',      sp: 'Diminished 7',      t3: 'b3', t5: 'b5', t7: '6'  },
  { q: 'Aug7',      sp: 'Augmented 7',       t3: '3',  t5: '#5', t7: 'b7' },
];
const POSITION_ORDER = {
  A: ['t3', 't5', 't7'],
  B: ['t7', 't3', 't5'],
  C: ['t5', 't7', 't3'],
};
for (const pos of ['A', 'B', 'C']) {
  for (const pq of POSITION_QUALITIES) {
    const spelling = ['1', ...POSITION_ORDER[pos].map(k => pq[k])].join(' ');
    const name = `${pq.q} Pos ${pos}`;
    CHORD_TYPES.push({
      name, short: spelling, intervals: iv(spelling), cat: `pos-${pos}`,
      pos, quality: pq.q, qualitySpoken: pq.sp,   // for Identify's "answer by position / quality"
    });
    SPEECH_MAP[name] = `${pq.sp}, ${pos} position`;
  }
}

// ── MORE PROGRESSIONS ──
// The changes that come round in standards all the time. Appended, not
// inserted: CADENCES / PROGRESSIONS indices are the keys of saved progress.
CADENCES.push(
  {
    name: 'iii-vi-ii-V', short: 'iii⁷→vi⁷→ii⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 4,  name: 'iii-7',  quality: 'm7' },
      { degRoot: 9,  name: 'vi-7',   quality: 'm7' },
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
    ]
  },
  {
    name: 'I-VI7-ii-V', short: 'I△→VI⁷→ii⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
      { degRoot: 9,  name: 'VI7',    quality: '7' },
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
    ]
  },
  {
    name: 'Tritone sub', short: 'ii⁷→♭II⁷→I△', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 1,  name: '♭II7',   quality: '7' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
    ]
  },
  {
    name: 'Backdoor ii-V', short: 'iv⁷→♭VII⁷→I△', cat: 'major',
    chords: [
      { degRoot: 5,  name: 'iv-7',   quality: 'm7' },
      { degRoot: 10, name: '♭VII7',  quality: '7' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
    ]
  },
  {
    name: 'I-I7-IV-iv', short: 'I△→I⁷→IV△→iv⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
      { degRoot: 0,  name: 'I7',     quality: '7' },
      { degRoot: 5,  name: 'IVMaj7', quality: 'Maj7' },
      { degRoot: 5,  name: 'iv-7',   quality: 'm7' },
    ]
  },
  {
    name: 'Minor turnaround', short: 'i⁶→viø→iiø→V⁷alt', cat: 'minor',
    chords: [
      { degRoot: 0,  name: 'i-6',    quality: 'm6' },
      { degRoot: 9,  name: 'viø7',   quality: 'm7b5' },
      { degRoot: 2,  name: 'iiø7',   quality: 'm7b5' },
      { degRoot: 7,  name: 'V7alt',  quality: '7alt' },
    ]
  },
);

// ii-V-I with root-position voicings, alternating so the upper voices move
// by step: ii in A (3 5 7 on top) → V in B (7 3 5) → I in A, and the mirror.
PROGRESSIONS.push(
  {
    name: 'ii-V-I positions A-B-A', short: 'ii⁷ A → V⁷ B → I△ A', cat: 'positions',
    chords: [
      { degRoot: 2, chordName: 'Min7 Pos A' },
      { degRoot: 7, chordName: 'Dom7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'ii-V-I positions B-A-B', short: 'ii⁷ B → V⁷ A → I△ B', cat: 'positions',
    chords: [
      { degRoot: 2, chordName: 'Min7 Pos B' },
      { degRoot: 7, chordName: 'Dom7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'minor ii-V-i positions A-B-A', short: 'iiø A → V⁷ B → i⁶ A', cat: 'positions',
    chords: [
      { degRoot: 2, chordName: 'Half-Dim7 Pos A' },
      { degRoot: 7, chordName: 'Dom7 Pos B' },
      { degRoot: 0, chordName: 'Min6 Pos A' },
    ]
  },
  {
    name: 'minor ii-V-i positions B-A-B', short: 'iiø B → V⁷ A → i⁶ B', cat: 'positions',
    chords: [
      { degRoot: 2, chordName: 'Half-Dim7 Pos B' },
      { degRoot: 7, chordName: 'Dom7 Pos A' },
      { degRoot: 0, chordName: 'Min6 Pos B' },
    ]
  },
);
// Progressions by ear, Name the positions: the same I → X → I drills, with
// the I chord starting in A, B or C at random (see peBuild).
CADENCES.push(
  {
    name: 'I-ii-I', short: 'I△→ii⁷→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 2, name: 'ii-7', quality: 'm7' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'I-iii-I', short: 'I△→iii⁷→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 4, name: 'iii-7', quality: 'm7' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'I-IV-I', short: 'I△→IV△→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 5, name: 'IVMaj7', quality: 'Maj7' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'I-V-I', short: 'I△→V⁷→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 7, name: 'V7', quality: '7' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'I-vi-I', short: 'I△→vi⁷→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 9, name: 'vi-7', quality: 'm7' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'I-vii-I', short: 'I△→viiø→I△', cat: 'major', abc: true,
    chords: [
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
      { degRoot: 11, name: 'viiø7', quality: 'm7b5' },
      { degRoot: 0,  name: 'IMaj7', quality: 'Maj7' },
    ]
  },
);
Object.assign(SPEECH_MAP, {
  'I-ii-I': 'one two one', 'I-iii-I': 'one three one', 'I-IV-I': 'one four one',
  'I-V-I': 'one five one', 'I-vi-I': 'one six one', 'I-vii-I': 'one seven one',
});

// I → (any chord of the major scale) → I, with the I chord in each of
// positions A, B and C. The middle chord takes whichever position moves the
// upper voices least: up a 4th rotates A→B→C→A, down a 4th the other way
// (so Cmaj7 A → G7 C → Cmaj7 A). On a tie, the position that differs.
PROGRESSIONS.push(
  {
    name: 'I-ii-I (A A A)', short: 'I△ A → ii⁷ A → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 2, chordName: 'Min7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-ii-I (B B B)', short: 'I△ B → ii⁷ B → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 2, chordName: 'Min7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-ii-I (C C C)', short: 'I△ C → ii⁷ C → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 2, chordName: 'Min7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
  {
    name: 'I-iii-I (A B A)', short: 'I△ A → iii⁷ B → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 4, chordName: 'Min7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-iii-I (B C B)', short: 'I△ B → iii⁷ C → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 4, chordName: 'Min7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-iii-I (C A C)', short: 'I△ C → iii⁷ A → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 4, chordName: 'Min7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
  {
    name: 'I-IV-I (A B A)', short: 'I△ A → IV△ B → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 5, chordName: 'Maj7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-IV-I (B C B)', short: 'I△ B → IV△ C → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 5, chordName: 'Maj7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-IV-I (C A C)', short: 'I△ C → IV△ A → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 5, chordName: 'Maj7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
  {
    name: 'I-V-I (A C A)', short: 'I△ A → V⁷ C → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 7, chordName: 'Dom7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-V-I (B A B)', short: 'I△ B → V⁷ A → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 7, chordName: 'Dom7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-V-I (C B C)', short: 'I△ C → V⁷ B → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 7, chordName: 'Dom7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
  {
    name: 'I-vi-I (A C A)', short: 'I△ A → vi⁷ C → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 9, chordName: 'Min7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-vi-I (B A B)', short: 'I△ B → vi⁷ A → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 9, chordName: 'Min7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-vi-I (C B C)', short: 'I△ C → vi⁷ B → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 9, chordName: 'Min7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
  {
    name: 'I-vii-I (A C A)', short: 'I△ A → viiø C → I△ A', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos A' },
      { degRoot: 11, chordName: 'Half-Dim7 Pos C' },
      { degRoot: 0, chordName: 'Maj7 Pos A' },
    ]
  },
  {
    name: 'I-vii-I (B A B)', short: 'I△ B → viiø A → I△ B', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos B' },
      { degRoot: 11, chordName: 'Half-Dim7 Pos A' },
      { degRoot: 0, chordName: 'Maj7 Pos B' },
    ]
  },
  {
    name: 'I-vii-I (C B C)', short: 'I△ C → viiø B → I△ C', cat: 'positions',
    chords: [
      { degRoot: 0, chordName: 'Maj7 Pos C' },
      { degRoot: 11, chordName: 'Half-Dim7 Pos B' },
      { degRoot: 0, chordName: 'Maj7 Pos C' },
    ]
  },
);

Object.assign(SPEECH_MAP, {
  'I-ii-I (A A A)': 'one two one, A A A',
  'I-ii-I (B B B)': 'one two one, B B B',
  'I-ii-I (C C C)': 'one two one, C C C',
  'I-iii-I (A B A)': 'one three one, A B A',
  'I-iii-I (B C B)': 'one three one, B C B',
  'I-iii-I (C A C)': 'one three one, C A C',
  'I-IV-I (A B A)': 'one four one, A B A',
  'I-IV-I (B C B)': 'one four one, B C B',
  'I-IV-I (C A C)': 'one four one, C A C',
  'I-V-I (A C A)': 'one five one, A C A',
  'I-V-I (B A B)': 'one five one, B A B',
  'I-V-I (C B C)': 'one five one, C B C',
  'I-vi-I (A C A)': 'one six one, A C A',
  'I-vi-I (B A B)': 'one six one, B A B',
  'I-vi-I (C B C)': 'one six one, C B C',
  'I-vii-I (A C A)': 'one seven one, A C A',
  'I-vii-I (B A B)': 'one seven one, B A B',
  'I-vii-I (C B C)': 'one seven one, C B C',
});

// Some favourites, for playing around: cycles, Coltrane, Dameron, the
// standards' bridges and turnarounds.
CADENCES.push(
  {
    name: 'Rhythm changes bridge', short: 'III⁷→VI⁷→II⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 4,  name: 'III7',   quality: '7' },
      { degRoot: 9,  name: 'VI7',    quality: '7' },
      { degRoot: 2,  name: 'II7',    quality: '7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
    ]
  },
  {
    name: 'Dominant cycle', short: 'VI⁷→II⁷→V⁷→I△', cat: 'major',
    chords: [
      { degRoot: 9,  name: 'VI7',    quality: '7' },
      { degRoot: 2,  name: 'II7',    quality: '7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
    ]
  },
  {
    name: 'Autumn cycle', short: 'ii⁷→V⁷→I△→IV△→viiø→III⁷alt→vi⁶', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
      { degRoot: 5,  name: 'IVMaj7', quality: 'Maj7' },
      { degRoot: 11, name: 'viiø7',  quality: 'm7b5' },
      { degRoot: 4,  name: 'III7alt', quality: '7alt' },
      { degRoot: 9,  name: 'vi-6',   quality: 'm6' },
    ]
  },
  {
    name: 'Descending ii-Vs', short: 'iii⁷→VI⁷→♭iii⁷→♭VI⁷→ii⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 4,  name: 'iii-7',  quality: 'm7' },
      { degRoot: 9,  name: 'VI7',    quality: '7' },
      { degRoot: 3,  name: '♭iii-7', quality: 'm7' },
      { degRoot: 8,  name: '♭VI7',   quality: '7' },
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
    ]
  },
  {
    name: 'Coltrane changes', short: 'ii⁷→♭III⁷→♭VI△→VII⁷→III△→V⁷→I△', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 3,  name: '♭III7',  quality: '7' },
      { degRoot: 8,  name: '♭VIMaj7', quality: 'Maj7' },
      { degRoot: 11, name: 'VII7',   quality: '7' },
      { degRoot: 4,  name: 'IIIMaj7', quality: 'Maj7' },
      { degRoot: 7,  name: 'V7',     quality: '7' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
    ]
  },
  // Tadd Dameron's turnaround: down in major 3rds / up in 4ths. Lady Bird
  // ends on it with every chord a major 7th; the common variant makes the
  // ♭III and ♭II dominants.
  {
    name: 'Lady Bird turnaround', short: 'I△→♭III△→♭VI△→♭II△', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',   quality: 'Maj7' },
      { degRoot: 3,  name: '♭IIIMaj7', quality: 'Maj7' },
      { degRoot: 8,  name: '♭VIMaj7', quality: 'Maj7' },
      { degRoot: 1,  name: '♭IIMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'Dameron turnaround', short: 'I△→♭III⁷→♭VI△→♭II⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
      { degRoot: 3,  name: '♭III7',  quality: '7' },
      { degRoot: 8,  name: '♭VIMaj7', quality: 'Maj7' },
      { degRoot: 1,  name: '♭II7',   quality: '7' },
    ]
  },
  {
    name: 'Chromatic turnaround', short: 'I△→♭III⁷→ii⁷→♭II⁷', cat: 'major',
    chords: [
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
      { degRoot: 3,  name: '♭III7',  quality: '7' },
      { degRoot: 2,  name: 'ii-7',   quality: 'm7' },
      { degRoot: 1,  name: '♭II7',   quality: '7' },
    ]
  },
  {
    name: 'ii-V of IV', short: 'v⁷→I⁷→IV△', cat: 'major',
    chords: [
      { degRoot: 7,  name: 'v-7',    quality: 'm7' },
      { degRoot: 0,  name: 'I7',     quality: '7' },
      { degRoot: 5,  name: 'IVMaj7', quality: 'Maj7' },
    ]
  },
  {
    name: 'Minor ii-V to major', short: 'iiø→V⁷alt→I△', cat: 'major',
    chords: [
      { degRoot: 2,  name: 'iiø7',   quality: 'm7b5' },
      { degRoot: 7,  name: 'V7alt',  quality: '7alt' },
      { degRoot: 0,  name: 'IMaj7',  quality: 'Maj7' },
    ]
  },
  {
    name: 'Minor iv-V-i', short: 'iv⁷→V⁷alt→i⁶', cat: 'minor',
    chords: [
      { degRoot: 5,  name: 'iv-7',   quality: 'm7' },
      { degRoot: 7,  name: 'V7alt',  quality: '7alt' },
      { degRoot: 0,  name: 'i-6',    quality: 'm6' },
    ]
  },
);

// Secondary ii-Vs: the ii-V of another chord in the key, numbered in the
// home key. A minor target gets the minor ii-V (half-diminished ii, altered
// V); the borrowed ones come from the parallel minor.
CADENCES.push(
  {
    name: 'ii-V of ii', short: 'iiiø→VI⁷alt→ii⁷', cat: 'major',
    chords: [
      { degRoot: 4,  name: 'iiiø7',   quality: 'm7b5' },
      { degRoot: 9,  name: 'VI7alt',  quality: '7alt' },
      { degRoot: 2,  name: 'ii-7',    quality: 'm7' },
    ]
  },
  {
    name: 'ii-V of iii', short: '♯ivø→VII⁷alt→iii⁷', cat: 'major',
    chords: [
      { degRoot: 6,  name: '♯ivø7',   quality: 'm7b5' },
      { degRoot: 11, name: 'VII7alt', quality: '7alt' },
      { degRoot: 4,  name: 'iii-7',   quality: 'm7' },
    ]
  },
  {
    name: 'ii-V of V', short: 'vi⁷→II⁷→V⁷', cat: 'major',
    chords: [
      { degRoot: 9,  name: 'vi-7',    quality: 'm7' },
      { degRoot: 2,  name: 'II7',     quality: '7' },
      { degRoot: 7,  name: 'V7',      quality: '7' },
    ]
  },
  {
    name: 'ii-V of vi', short: 'viiø→III⁷alt→vi⁷', cat: 'major',
    chords: [
      { degRoot: 11, name: 'viiø7',   quality: 'm7b5' },
      { degRoot: 4,  name: 'III7alt', quality: '7alt' },
      { degRoot: 9,  name: 'vi-7',    quality: 'm7' },
    ]
  },
  {
    name: 'Minor ii-V of IV', short: 'vø→I⁷alt→IV△', cat: 'major',
    chords: [
      { degRoot: 7,  name: 'vø7',     quality: 'm7b5' },
      { degRoot: 0,  name: 'I7alt',   quality: '7alt' },
      { degRoot: 5,  name: 'IVMaj7',  quality: 'Maj7' },
    ]
  },
  {
    name: 'ii-V of ♭VI', short: '♭vii⁷→♭III⁷→♭VI△', cat: 'major',
    chords: [
      { degRoot: 10, name: '♭vii-7',  quality: 'm7' },
      { degRoot: 3,  name: '♭III7',   quality: '7' },
      { degRoot: 8,  name: '♭VIMaj7', quality: 'Maj7' },
    ]
  },
);

Object.assign(SPEECH_MAP, {
  'ii-V of ii': 'two five of two', 'ii-V of iii': 'two five of three',
  'ii-V of V': 'two five of five', 'ii-V of vi': 'two five of six',
  'Minor ii-V of IV': 'minor two five of four', 'ii-V of ♭VI': 'two five of flat six',
});

Object.assign(SPEECH_MAP, {
  'Rhythm changes bridge': 'rhythm changes bridge', 'Dominant cycle': 'dominant cycle',
  'Autumn cycle': 'autumn leaves cycle', 'Descending ii-Vs': 'descending two fives',
  'Coltrane changes': 'Coltrane changes', 'Lady Bird turnaround': 'lady bird turnaround', 'Dameron turnaround': 'Tadd Dameron turnaround',
  'Chromatic turnaround': 'chromatic turnaround', 'ii-V of IV': 'two five of four',
  'Minor ii-V to major': 'minor two five to major', 'Minor iv-V-i': 'minor four five one',
});

Object.assign(SPEECH_MAP, {
  'iii-vi-ii-V': 'three six two five', 'I-VI7-ii-V': 'one, six dominant, two five',
  'Tritone sub': 'tritone substitution', 'Backdoor ii-V': 'backdoor two five',
  'I-I7-IV-iv': 'one, one seven, four, minor four', 'Minor turnaround': 'minor turnaround',
});

