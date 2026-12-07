/* ===== Beat Maker — 16-step sequencer + live pads on the shared light & sound engine =====
   Rows = sounds, columns = 16th-note steps. Bass / Lead / Chord follow the engine's
   chord progression (one chord per loop), so any pattern stays in key. */
(function () {
  'use strict';
  var S = window.StarbrightStage;
  if (!S) return;
  var padGrid = document.getElementById('padGrid');
  var seqGrid = document.getElementById('seqGrid');
  if (!padGrid || !seqGrid) return;
  var canvas = document.getElementById('bmCanvas');
  var eq = document.getElementById('bmEq');
  if (canvas) S.attach(canvas, eq, 5);

  var STEPS = 16;
  var ROWS = [
    { id: 'kick',  label: 'Kick',  key: 'A', color: '#F5C518' },
    { id: 'snare', label: 'Snare', key: 'S', color: '#FF3DA6' },
    { id: 'hat',   label: 'Hat',   key: 'D', color: '#2E8BFF' },
    { id: 'clap',  label: 'Clap',  key: 'F', color: '#27C24C' },
    { id: 'bass',  label: 'Bass',  key: 'G', color: '#7C3AED' },
    { id: 'lead',  label: 'Lead',  key: 'H', color: '#FF8A1E' },
    { id: 'chord', label: 'Chord', key: 'J', color: '#16C2C2' },
    { id: 'fx',    label: 'FX',    key: 'K', color: '#E23A3A' }
  ];

  /* presets: one 16-char string per row, x = on */
  var PRESETS = {
    starbright: { name: 'Starbright groove', bpm: 110, rows: {
      kick:  'x...x...x.x.x...', hat:   'x.x.x.x.x.x.x.x.', clap: '....x.......x...',
      bass:  'x.x.x.x.x.x.x.x.', lead:  '......x....x..x.', chord: 'x.......x.......' } },
    four: { name: 'Four on the floor', bpm: 124, rows: {
      kick:  'x...x...x...x...', hat:   '..x...x...x...x.', clap: '....x.......x...',
      bass:  'x..x..x...x..x..', chord: 'x.......x.......' } },
    hiphop: { name: 'Hip-hop', bpm: 90, rows: {
      kick:  'x......x..x.....', snare: '....x.......x...', hat:  'x.x.x.x.x.x.x.x.',
      bass:  'x......x..x.....', lead:  '......x.......x.', chord: 'x...............', fx: '...............x' } },
    pop: { name: 'Pop', bpm: 112, rows: {
      kick:  'x...x...x...x...', snare: '....x.......x...', hat:  'x.x.x.x.x.x.x.x.',
      bass:  'x.x...x.x.x...x.', lead:  'x..x..x...x.x...', chord: 'x.......x.......' } },
    blank: { name: 'Blank (start fresh)', bpm: 110, rows: {} }
  };

  /* pattern state: pattern[row][step] = bool */
  var pattern = ROWS.map(function () { return new Array(STEPS).fill(false); });
  var STORE = 'starbright_beat_v1';

  function applyRows(rows) {
    ROWS.forEach(function (r, ri) {
      var s = rows[r.id] || '';
      for (var i = 0; i < STEPS; i++) pattern[ri][i] = s.charAt(i) === 'x';
    });
  }
  /* chord moods: 4 chords, one per loop */
  /* a mood sets the chords, the tempo and the synth sound */
  var MOODS = {
    happy:     { name: 'Happy',     chords: ['C', 'G', 'Am', 'F'],  bpm: 112, tone: 'bright', desc: 'bright & bouncy' },
    emotional: { name: 'Emotional', chords: ['Am', 'F', 'C', 'G'],  bpm: 84,  tone: 'soft',   desc: 'slow & soft' },
    feelgood:  { name: 'Feel-good', chords: ['C', 'F', 'G', 'F'],   bpm: 118, tone: 'bright', desc: 'upbeat' },
    dreamy:    { name: 'Dreamy',    chords: ['F', 'G', 'Em', 'Am'], bpm: 90,  tone: 'pad',    desc: 'floaty pads' },
    epic:      { name: 'Epic',      chords: ['Am', 'G', 'F', 'E'],  bpm: 128, tone: 'big',    desc: 'big & driving' },
    chill:     { name: 'Chill',     chords: ['Dm', 'G', 'C', 'Am'], bpm: 78,  tone: 'soft',   desc: 'laid back' },
    rock:      { name: 'Rock',      chords: ['C', 'Bb', 'F', 'C'],  bpm: 124, tone: 'big',    desc: 'loud & gritty' }
  };
  var mood = 'happy';

  /* own-key lookup, so saved values like "constructor" can't match Object.prototype */
  function has(obj, key) { return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key); }

  /* which preset the grid currently matches ('custom' once the user edits it) */
  var current = 'starbright';
  function save() {
    try {
      var rows = {};
      ROWS.forEach(function (r, ri) { rows[r.id] = pattern[ri].map(function (on) { return on ? 'x' : '.'; }).join(''); });
      localStorage.setItem(STORE, JSON.stringify({ bpm: S.getBpm(), rows: rows, preset: current, chords: S.getProgression(), mood: mood, tone: S.getTone() }));
    } catch (_) {}
  }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (d && d.rows) {
        applyRows(d.rows); S.setBpm(d.bpm);
        if (Array.isArray(d.chords) && d.chords.length === 4) {
          S.setProgression(d.chords);
          mood = has(MOODS, d.mood) ? d.mood : 'custom';
        }
        if (d.tone) S.setTone(d.tone);
        current = has(PRESETS, d.preset) ? d.preset : 'custom';
        return true;
      }
    } catch (_) {}
    return false;
  }
  function showPreset() { if (presetSel) presetSel.value = current; }
  function markEdited() { if (current !== 'custom') { current = 'custom'; showPreset(); } }

  /* ---------- live pads (overlay on the stage) ---------- */
  padGrid.innerHTML = ROWS.map(function (p) {
    return '<button class="pad" type="button" data-pad="' + p.id + '" style="--pc:' + p.color + '" aria-label="' + p.label + ', key ' + p.key + '">' +
      '<span class="pad-glow"></span><span class="pad-label">' + p.label + '</span><span class="pad-key">' + p.key + '</span></button>';
  }).join('');
  var padById = {};
  Array.prototype.forEach.call(padGrid.children, function (el) { padById[el.getAttribute('data-pad')] = el; });
  function flashPad(id) {
    var el = padById[id]; if (!el) return;
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }
  function hit(id) { if (!padById[id]) return; S.trigger(id); flashPad(id); }
  padGrid.addEventListener('click', function (e) {
    var b = e.target.closest('.pad'); if (b) hit(b.getAttribute('data-pad'));
  });

  /* ---------- sequencer grid ---------- */
  var html = '<div class="seq-corner"></div>';
  for (var h = 0; h < STEPS; h++) html += '<div class="seq-num' + (h % 4 === 0 ? ' beat' : '') + '" data-col="' + h + '">' + (h + 1) + '</div>';
  ROWS.forEach(function (r, ri) {
    html += '<button class="seq-name" type="button" data-row="' + ri + '" style="--rc:' + r.color + '" title="Hear the ' + r.label.toLowerCase() + '">' + r.label + '</button>';
    for (var c = 0; c < STEPS; c++) {
      html += '<button class="cell' + (Math.floor(c / 4) % 2 ? ' alt' : '') + '" type="button" data-row="' + ri + '" data-col="' + c + '" style="--rc:' + r.color + '"' +
        ' aria-pressed="false" aria-label="' + r.label + ' step ' + (c + 1) + '"></button>';
    }
  });
  seqGrid.innerHTML = html;

  var cells = ROWS.map(function () { return []; });
  var colEls = []; for (var k = 0; k < STEPS; k++) colEls.push([]);
  Array.prototype.forEach.call(seqGrid.querySelectorAll('.cell, .seq-num'), function (el) {
    var c = +el.getAttribute('data-col');
    colEls[c].push(el);
    if (el.classList.contains('cell')) cells[+el.getAttribute('data-row')][c] = el;
  });

  function render() {
    ROWS.forEach(function (r, ri) {
      for (var c = 0; c < STEPS; c++) {
        var on = pattern[ri][c];
        cells[ri][c].classList.toggle('on', on);
        cells[ri][c].setAttribute('aria-pressed', on);
      }
    });
    updateChordHint();
  }
  /* nudge: chord changes are hard to hear when the Chord row has no squares */
  var CHORD_ROW = ROWS.map(function (r) { return r.id; }).indexOf('chord');
  function updateChordHint() {
    var hint = document.getElementById('seqChordHint');
    if (hint) hint.hidden = pattern[CHORD_ROW].some(Boolean);
  }
  function setCell(ri, c, on) {
    if (pattern[ri][c] === on) return;
    pattern[ri][c] = on;
    cells[ri][c].classList.toggle('on', on);
    cells[ri][c].setAttribute('aria-pressed', on);
    /* audition the sound when switching a step on while stopped */
    if (on && !S.isPlaying('beatmaker')) { S.trigger(ROWS[ri].id); flashPad(ROWS[ri].id); }
    markEdited();
    updateChordHint();
    save();
  }

  /* mouse: press + drag paints; touch & keyboard: tap/Enter toggles (keeps touch scrolling) */
  var painting = false, paintVal = false, lastDownMouse = false;
  function cellFrom(el) { return el && el.closest ? el.closest('.cell') : null; }
  seqGrid.addEventListener('pointerdown', function (e) {
    lastDownMouse = e.pointerType === 'mouse';
    if (!lastDownMouse || e.button !== 0) return;
    var el = cellFrom(e.target); if (!el) return;
    e.preventDefault();
    painting = true;
    var ri = +el.getAttribute('data-row'), c = +el.getAttribute('data-col');
    paintVal = !pattern[ri][c];
    setCell(ri, c, paintVal);
  });
  seqGrid.addEventListener('pointerover', function (e) {
    if (!painting) return;
    var el = cellFrom(e.target); if (!el) return;
    setCell(+el.getAttribute('data-row'), +el.getAttribute('data-col'), paintVal);
  });
  addEventListener('pointerup', function () { painting = false; });
  seqGrid.addEventListener('click', function (e) {
    var name = e.target.closest('.seq-name');
    if (name) { var id = ROWS[+name.getAttribute('data-row')].id; S.trigger(id); flashPad(id); return; }
    var el = cellFrom(e.target); if (!el) return;
    if (e.detail > 0 && lastDownMouse) return; /* mouse already toggled it on pointerdown; detail 0 = keyboard */
    var ri = +el.getAttribute('data-row'), c = +el.getAttribute('data-col');
    setCell(ri, c, !pattern[ri][c]);
  });

  /* ---------- playback ---------- */
  function source(step, t, bar) {
    var hits = [];
    for (var ri = 0; ri < ROWS.length; ri++) {
      if (pattern[ri][step]) { S.sound(ROWS[ri].id, t, step, bar); hits.push(ROWS[ri].id); }
    }
    return hits;
  }

  var playBtn = document.getElementById('seqPlay');
  function syncPlay() {
    var on = S.isPlaying('beatmaker');
    playBtn.setAttribute('aria-pressed', on);
    playBtn.innerHTML = on ? '&#9208; Stop' : '&#9654; Play';
  }
  playBtn.addEventListener('click', function () {
    if (S.isPlaying('beatmaker')) S.stop(); else S.play(source, 'beatmaker');
  });
  S.onTransport(syncPlay);

  var nowCol = -1;
  S.onStep(function (s, who, chordName, loopIdx) {
    if (nowCol > -1) colEls[nowCol].forEach(function (el) { el.classList.remove('now'); });
    nowCol = -1;
    if (s < 0 || who !== 'beatmaker') { markLoop(-1); return; }
    nowCol = s;
    colEls[s].forEach(function (el) { el.classList.add('now'); });
    ROWS.forEach(function (r, ri) { if (pattern[ri][s]) flashPad(r.id); });
    markLoop(loopIdx);
  });

  /* ---------- chords: one picker per loop + mood presets ---------- */
  var slotsEl = document.getElementById('seqChordSlots');
  var moodSel = document.getElementById('seqMood');
  slotsEl.innerHTML = [0, 1, 2, 3].map(function (i) {
    return '<label class="chord-slot" data-loop="' + i + '"><span>Loop ' + (i + 1) + '</span>' +
      '<select data-loop="' + i + '" aria-label="Chord for loop ' + (i + 1) + '">' +
      S.CHORD_NAMES.map(function (n) { return '<option value="' + n + '">' + n + '</option>'; }).join('') +
      '</select></label>';
  }).join('');
  var slotEls = Array.prototype.slice.call(slotsEl.children);
  var slotSels = slotEls.map(function (el) { return el.querySelector('select'); });
  Object.keys(MOODS).forEach(function (key) {
    var o = document.createElement('option'); o.value = key;
    o.textContent = MOODS[key].name + ': ' + MOODS[key].desc + ', ' + MOODS[key].bpm + ' BPM';
    moodSel.appendChild(o);
  });
  moodSel.appendChild(moodSel.querySelector('option[value="custom"]')); /* keep "My chords" last */

  var nowLoop = -1;
  function markLoop(i) {
    if (i === nowLoop) return;
    nowLoop = i;
    slotEls.forEach(function (el, k) { el.classList.toggle('now', k === i); });
  }
  function showChords() {
    var prog = S.getProgression();
    slotSels.forEach(function (sel, i) { sel.value = prog[i]; });
    moodSel.value = mood;
  }
  slotSels.forEach(function (sel, i) {
    sel.addEventListener('change', function () {
      var prog = S.getProgression(); prog[i] = sel.value;
      S.setProgression(prog);
      mood = 'custom'; moodSel.value = 'custom';
      /* hear it while stopped, with its loop box lit */
      if (!S.isPlaying('beatmaker')) S.previewProgression([sel.value], 0.9, function (k) { markLoop(k < 0 ? -1 : i); });
      save();
    });
  });
  document.getElementById('seqAddChords').addEventListener('click', function () {
    pattern[CHORD_ROW][0] = true; pattern[CHORD_ROW][8] = true; /* a chord at the start and middle of every loop */
    render(); markEdited(); save();
    if (!S.isPlaying('beatmaker')) { S.previewChord(S.getProgression()[0]); flashPad('chord'); }
  });
  moodSel.addEventListener('change', function () {
    var m = MOODS[moodSel.value];
    if (!m) { moodSel.value = mood; return; }
    mood = moodSel.value;
    S.setProgression(m.chords); S.setTone(m.tone); S.setBpm(m.bpm);
    showChords(); showBpm();
    if (S.isPlaying('beatmaker')) {
      /* instant feedback: hit the new chord for the loop that's playing right now */
      S.previewChord(m.chords[nowLoop > -1 ? nowLoop : 0]);
    } else {
      /* hear all four chords, two beats each, lighting each loop box as its chord plays */
      S.previewProgression(m.chords, 60 / m.bpm * 2, markLoop);
    }
    save();
  });

  /* tempo */
  var tempo = document.getElementById('seqTempo');
  var bpmOut = document.getElementById('seqBpm');
  function showBpm() { tempo.value = S.getBpm(); bpmOut.textContent = S.getBpm(); }
  tempo.addEventListener('input', function () { S.setBpm(tempo.value); bpmOut.textContent = S.getBpm(); });
  tempo.addEventListener('change', save);

  /* presets + clear */
  var presetSel = document.getElementById('seqPreset');
  Object.keys(PRESETS).forEach(function (key) {
    var o = document.createElement('option'); o.value = key; o.textContent = PRESETS[key].name;
    presetSel.appendChild(o);
  });
  presetSel.appendChild(presetSel.querySelector('option[value="custom"]')); /* keep "My beat" last */
  presetSel.addEventListener('change', function () {
    var key = presetSel.value, p = PRESETS[key];
    if (!p) { showPreset(); return; }
    current = key;
    applyRows(p.rows); S.setBpm(p.bpm); showBpm(); render(); save();
  });
  document.getElementById('seqClear').addEventListener('click', function () {
    current = 'blank';
    applyRows({}); render(); save(); showPreset();
  });

  /* keyboard pads */
  var KEYMAP = {};
  ROWS.forEach(function (p) { KEYMAP[p.key] = p.id; });
  var active = {};
  var lightbox = document.getElementById('lightbox');
  addEventListener('keydown', function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (lightbox && lightbox.classList.contains('open')) return; /* no drums over the logo viewer */
    var k = (e.key || '').toUpperCase();
    if (has(KEYMAP, k) && !active[k]) { active[k] = true; hit(KEYMAP[k]); }
  });
  addEventListener('keyup', function (e) { active[(e.key || '').toUpperCase()] = false; });
  /* a key held while switching windows never gets its keyup: forget held keys on blur */
  addEventListener('blur', function () { active = {}; });

  /* init: restore the saved beat, or start from the house groove */
  if (!load()) { current = 'starbright'; applyRows(PRESETS.starbright.rows); S.setBpm(PRESETS.starbright.bpm); }
  showBpm(); render(); syncPlay(); showPreset(); showChords();
})();
