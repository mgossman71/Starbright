/* ===== Starbright — shared light & sound engine (singleton) =====
   One audio graph + one render loop + one step-sequencer transport.
   The Beat Maker drives it; Design Your Glow borrows it for click sounds. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
  }

  /* beam colors (pink / violet / blue concert look) */
  var COLS = ['#FF3DA6', '#7C3AED', '#2E8BFF', '#FF3DA6', '#7C3AED', '#2E8BFF'];

  /* shared world state */
  var energy = 0.32, flash = 0, latch = false;
  /* the analyser drives EQ + energy while a loop plays or shortly after a live hit */
  function live() { return analyser && (playing || performance.now() - lastHit < 1200); }

  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ---------- attached views ---------- */
  var views = [];
  function attach(canvas, eqEl, heads) {
    if (!canvas) return null;
    var v = {
      canvas: canvas, ctx: canvas.getContext('2d'),
      W: 0, H: 0, dpr: Math.min(devicePixelRatio || 1, 2),
      heads: heads || 6, beams: [],
      eq: eqEl || null, bars: []
    };
    if (v.eq) {
      var NB = 24;
      v.eq.innerHTML = Array.from({ length: NB }, function () { return '<i></i>'; }).join('');
      v.bars = Array.from(v.eq.children);
    }
    v.size = function () {
      var r = canvas.getBoundingClientRect();
      v.W = canvas.width = Math.max(280, r.width) * v.dpr;
      v.H = canvas.height = (r.height || 440) * v.dpr;
      var n = v.heads;
      v.beams = [];
      for (var i = 0; i < n; i++) {
        v.beams.push({
          fx: (i + 1) / (n + 1),
          base: (i - (n - 1) / 2) * 0.18,
          phase: Math.random() * 6.28,
          pulse: 0
        });
      }
    };
    v.size();
    views.push(v);
    return v;
  }
  addEventListener('resize', function () { views.forEach(function (v) { v.size(); }); });

  /* ---------- audio engine ---------- */
  var ac = null, master, analyser = null, freq = null, playing = false, sched = null, nextTime = 0, step = 0;
  var BPM = 110, stepDur = 60 / BPM / 4;
  var source = null, owner = null, bar = 0, lastHit = -1e9;
  var stepQ = [], stepListeners = [], transportListeners = [];
  var previewTimers = [], previewDone = null;

  /* chord library (voiced around middle C) + the 4-chord progression, one chord per 16-step loop */
  var CHORDS = {
    C:  { bass: 65.41,  tones: [261.63, 329.63, 392.00] },
    Dm: { bass: 73.42,  tones: [293.66, 349.23, 440.00] },
    D:  { bass: 73.42,  tones: [293.66, 369.99, 440.00] },
    Em: { bass: 82.41,  tones: [329.63, 392.00, 493.88] },
    E:  { bass: 82.41,  tones: [329.63, 415.30, 493.88] },
    F:  { bass: 87.31,  tones: [220.00, 261.63, 349.23] },
    G:  { bass: 98.00,  tones: [246.94, 293.66, 392.00] },
    Am: { bass: 110.00, tones: [220.00, 261.63, 329.63] },
    A:  { bass: 110.00, tones: [220.00, 277.18, 329.63] },
    Bb: { bass: 116.54, tones: [233.08, 293.66, 349.23] }
  };
  var CHORD_NAMES = ['C', 'Dm', 'D', 'Em', 'E', 'F', 'G', 'Am', 'A', 'Bb'];
  function chordObj(name) { var c = CHORDS[name] || CHORDS.C; return { name: CHORDS[name] ? name : 'C', bass: c.bass, tones: c.tones }; }
  var PROG = ['C', 'G', 'Am', 'F'].map(chordObj);
  function mod4(b) { return ((b % PROG.length) + PROG.length) % PROG.length; }
  function chordAt(b) { return PROG[mod4(b)]; }
  var noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    var b = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function env(node, t, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function kick(t) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    env(g, t, 0.004, 0.16, 0.9); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
  }
  function snare(t) {
    var s = ac.createBufferSource(); s.buffer = noise();
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2000; bp.Q.value = 0.9;
    var g = ac.createGain(); env(g, t, 0.002, 0.16, 0.45);
    s.connect(bp).connect(g).connect(master); s.start(t); s.stop(t + 0.18);
    var o = ac.createOscillator(), g2 = ac.createGain();
    o.type = 'triangle'; o.frequency.value = 190; env(g2, t, 0.002, 0.09, 0.25);
    o.connect(g2).connect(master); o.start(t); o.stop(t + 0.1);
  }
  function clap(t) {
    var s = ac.createBufferSource(); s.buffer = noise();
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
    var g = ac.createGain(); env(g, t, 0.002, 0.14, 0.4);
    s.connect(bp).connect(g).connect(master); s.start(t); s.stop(t + 0.16);
  }
  function hat(t, acc) {
    var s = ac.createBufferSource(); s.buffer = noise();
    var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    var g = ac.createGain(); env(g, t, 0.001, 0.05, acc ? 0.25 : 0.12);
    s.connect(hp).connect(g).connect(master); s.start(t); s.stop(t + 0.06);
  }
  function bass(t, f) {
    var o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 900;
    env(g, t, 0.006, 0.2, 0.22); o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.24);
    /* octave-up layer so the note (and chord changes) come through on laptop/phone speakers */
    var o2 = ac.createOscillator(), g2 = ac.createGain();
    o2.type = 'square'; o2.frequency.value = f * 2;
    var lp2 = ac.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 1400;
    env(g2, t, 0.006, 0.18, 0.09); o2.connect(lp2).connect(g2).connect(master); o2.start(t); o2.stop(t + 0.22);
  }
  /* synth "tone" for chords + lead, set by the Beat Maker's mood */
  var TONES = {
    bright: { wave: 'sawtooth', cutoff: 2600, attack: 0.012, release: 0.85, gain: 0.12, detune: 0,  lead: 'triangle', leadGain: 0.13 },
    soft:   { wave: 'triangle', cutoff: 1500, attack: 0.03,  release: 1.25, gain: 0.17, detune: 0,  lead: 'sine',     leadGain: 0.16 },
    pad:    { wave: 'sine',     cutoff: 1800, attack: 0.12,  release: 1.8,  gain: 0.16, detune: 7,  lead: 'sine',     leadGain: 0.15 },
    big:    { wave: 'sawtooth', cutoff: 4500, attack: 0.008, release: 0.95, gain: 0.1,  detune: 12, lead: 'square',   leadGain: 0.07 }
  };
  var tone = TONES.bright;
  function lead(t, f) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = tone.lead; o.frequency.value = f;
    env(g, t, 0.004, 0.22 + (tone.release - 0.85) * 0.3, tone.leadGain); o.connect(g).connect(master); o.start(t); o.stop(t + 0.5);
  }
  function chord(t, tones) {
    var notes = tones.concat([tones[0] * 2]);
    var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = tone.cutoff;
    lp.connect(master);
    notes.forEach(function (f, i) {
      var g = ac.createGain();
      env(g, t, tone.attack, tone.release - i * 0.05, tone.gain);
      g.connect(lp);
      var voices = tone.detune ? [-tone.detune, tone.detune] : [0];
      voices.forEach(function (cents) {
        var o = ac.createOscillator();
        o.type = tone.wave; o.frequency.value = f; o.detune.value = cents;
        o.connect(g); o.start(t); o.stop(t + tone.attack + tone.release + 0.1);
      });
    });
  }
  function fx(t) {
    var s = ac.createBufferSource(); s.buffer = noise();
    var bp = ac.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(400, t); bp.frequency.exponentialRampToValueAtTime(6000, t + 0.35); bp.Q.value = 4;
    var g = ac.createGain(); env(g, t, 0.02, 0.35, 0.3);
    s.connect(bp).connect(g).connect(master); s.start(t); s.stop(t + 0.4);
  }
  var INSTR = { kick: kick, snare: snare, hat: hat, clap: clap, bass: bass, lead: lead, chord: chord, fx: fx };

  /* play one named sound at time t; s = step (0-15) or null for a live pad hit, b = bar for chord */
  function sound(name, t, s, b) {
    var c = chordAt(b == null ? bar : b);
    if (name === 'hat') hat(t, s != null && s % 4 === 2);
    else if (name === 'bass') bass(t, c.bass);
    else if (name === 'lead') lead(t, c.tones[s == null ? Math.floor(Math.random() * 3) : (s >> 1) % 3] * 2);
    else if (name === 'chord') chord(t, c.tones);
    else if (INSTR[name]) INSTR[name](t);
  }
  /* beams/flash reaction for a sound (no audio) */
  function react(name) {
    lastHit = performance.now();
    flash = Math.max(flash, name === 'kick' || name === 'fx' ? 0.95 : 0.6);
    pulseBeams(name === 'kick' || name === 'chord' ? 3 : 2);
  }

  function ensure() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.9;
    analyser = ac.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.82;
    freq = new Uint8Array(analyser.frequencyBinCount);
    master.connect(analyser); analyser.connect(ac.destination);
  }

  function scheduler() {
    /* background tabs throttle setInterval to ~1s: skip the steps we missed instead of
       firing them all at once, keeping the loop position (step/bar) moving in time */
    var late = ac.currentTime - nextTime;
    if (late > 0.05) {
      var skip = Math.ceil(late / stepDur);
      for (var k = 0; k < skip; k++) { step = (step + 1) % 16; if (step === 0) bar++; }
      nextTime += skip * stepDur;
    }
    /* drop UI events that are already stale (rAF pauses in hidden tabs) */
    while (stepQ.length && stepQ[0].t < ac.currentTime - 0.25) stepQ.shift();
    while (nextTime < ac.currentTime + 0.12) {
      var hits = source(step, nextTime, bar) || [];
      stepQ.push({ s: step, t: nextTime, bar: bar, hits: hits });
      nextTime += stepDur;
      step = (step + 1) % 16;
      if (step === 0) bar++;
    }
  }
  function notifyTransport() {
    transportListeners.forEach(function (fn) { try { fn(playing, owner); } catch (_) {} });
  }

  function pulseBeams(count) {
    views.forEach(function (v) {
      for (var k = 0; k < count && v.beams.length; k++) {
        var b = v.beams[Math.floor(Math.random() * v.beams.length)];
        b.pulse = 1;
        b.phase += (Math.random() - 0.5) * 0.9;
      }
    });
  }

  /* ---------- public API ---------- */
  var api = {
    reduce: reduce,
    attach: attach,
    /* isPlaying() = anything playing; isPlaying('beatmaker') = that station owns the transport */
    isPlaying: function (who) { return who ? playing && owner === who : playing; },
    getBpm: function () { return BPM; },
    setBpm: function (n) {
      n = Math.max(40, Math.min(220, +n || 110));
      BPM = n; stepDur = 60 / BPM / 4;
    },
    chordName: function (b) { return chordAt(b == null ? bar : b).name; },
    CHORD_NAMES: CHORD_NAMES,
    getProgression: function () { return PROG.map(function (c) { return c.name; }); },
    /* names: 4 chord names, e.g. ['Am','F','C','G'] — takes effect on the next scheduled step */
    setProgression: function (names) {
      if (!names || !names.length) return;
      PROG = names.slice(0, 4).map(chordObj);
      while (PROG.length < 4) PROG.push(PROG[PROG.length - 1]);
    },
    /* audition one chord (chord + its bass note) right now */
    previewChord: function (name) {
      ensure(); if (ac.state === 'suspended') ac.resume();
      var c = chordObj(name), t = ac.currentTime + 0.001;
      chord(t, c.tones); bass(t, c.bass);
      react('chord');
    },
    /* audition a whole progression: each chord in turn, `gap` seconds apart.
       onChord(i) fires as chord i sounds, and onChord(-1) when the demo ends or is cancelled.
       Starting a new demo (or the transport) cancels the one in progress. */
    previewProgression: function (names, gap, onChord) {
      ensure(); if (ac.state === 'suspended') ac.resume();
      api.cancelPreview();
      gap = gap || 0.5;
      previewDone = onChord || null;
      names.forEach(function (n, i) {
        previewTimers.push(setTimeout(function () {
          var c = chordObj(n), t = ac.currentTime + 0.005;
          chord(t, c.tones); bass(t, c.bass); react('chord');
          if (onChord) onChord(i);
        }, i * gap * 1000));
      });
      previewTimers.push(setTimeout(function () { api.cancelPreview(); }, names.length * gap * 1000));
    },
    cancelPreview: function () {
      previewTimers.forEach(clearTimeout); previewTimers = [];
      var done = previewDone; previewDone = null;
      if (done) done(-1);
    },
    TONES: Object.keys(TONES),
    setTone: function (name) { if (TONES[name]) tone = TONES[name]; },
    getTone: function () { for (var k in TONES) if (TONES[k] === tone) return k; return 'bright'; },
    sound: function (name, t, s, b) { ensure(); sound(name, t, s, b); },
    react: react,
    onStep: function (fn) { stepListeners.push(fn); },
    onTransport: function (fn) { transportListeners.push(fn); },
    trigger: function (name) {
      ensure(); if (ac.state === 'suspended') ac.resume();
      if (!INSTR[name]) return;
      sound(name, ac.currentTime + 0.001, null, null);
      react(name);
    },
    /* play(src, who): src(step, time, bar) schedules sounds and returns the names it hit. */
    play: function (src, who) {
      if (typeof src !== 'function') return;
      ensure(); if (ac.state === 'suspended') ac.resume();
      api.cancelPreview(); /* the real song takes over from a chord demo */
      if (playing) api.stop(true);
      source = src; owner = who || null;
      playing = true; nextTime = ac.currentTime + 0.06; step = 0; bar = 0; stepQ = [];
      sched = setInterval(scheduler, 25);
      notifyTransport();
    },
    stop: function (quiet) {
      playing = false; clearInterval(sched); sched = null; stepQ = [];
      stepListeners.forEach(function (fn) { try { fn(-1, owner, null); } catch (_) {} });
      if (!quiet) notifyTransport();
    }
  };
  window.StarbrightStage = api;

  /* ---------- render loop (single, shared) ---------- */
  function drawView(v, t) {
    var ctx = v.ctx, W = v.W, H = v.H, cols = COLS, dpr = v.dpr;
    ctx.clearRect(0, 0, W, H);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, hexA(cols[0], 0.05 + energy * 0.05));
    bg.addColorStop(1, 'rgba(5,7,15,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    var fixY = H * 0.12, floorY = H * 0.9;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < v.beams.length; i++) {
      var b = v.beams[i], fx = b.fx * W, col = cols[i % cols.length];
      var sweep = reduce ? 0 : Math.sin(t / 1000 * (0.7 + energy) + b.phase) * (0.35 + energy * 0.25);
      var ang = b.base + sweep;
      var len = floorY - fixY;
      var tipX = fx + Math.sin(ang) * len, tipY = fixY + Math.cos(ang) * len;
      var half = (18 + energy * 40 + b.pulse * 30) * dpr;
      var grad = ctx.createLinearGradient(fx, fixY, tipX, tipY);
      var a = 0.16 + energy * 0.5 + flash * 0.4 + b.pulse * 0.25;
      grad.addColorStop(0, hexA(col, Math.min(a, 1)));
      grad.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - 6 * dpr, fixY); ctx.lineTo(fx + 6 * dpr, fixY);
      ctx.lineTo(tipX + half, tipY); ctx.lineTo(tipX - half, tipY);
      ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(18,24,40,.95)';
      ctx.beginPath(); ctx.roundRect(fx - 12 * dpr, fixY - 20 * dpr, 24 * dpr, 22 * dpr, 4 * dpr); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(fx, fixY, 5 * dpr, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      if (b.pulse > 0) b.pulse *= 0.88;
    }
    ctx.globalCompositeOperation = 'source-over';

    var fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, hexA(cols[0], 0.12)); fg.addColorStop(1, 'rgba(5,7,15,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = dpr;
    ctx.beginPath(); ctx.moveTo(0, floorY); ctx.lineTo(W, floorY); ctx.stroke();

    if (v.bars.length) {
      var NB = v.bars.length;
      if (live()) {
        var st = Math.floor(freq.length / NB);
        for (var q = 0; q < NB; q++) {
          var s2 = 0; for (var j = 0; j < st; j++) s2 += freq[q * st + j];
          var vv = (s2 / st) / 255;
          v.bars[q].style.height = (6 + vv * 110) + 'px';
          v.bars[q].style.filter = 'hue-rotate(' + (q * 6) + 'deg)';
        }
      } else {
        for (var z = 0; z < NB; z++) {
          var idle = reduce ? 0.05 : 0.06 + 0.5 * Math.abs(Math.sin(t / 520 + z * 0.4));
          v.bars[z].style.height = (6 + idle * 70) + 'px';
        }
      }
    }
  }

  function loop(t) {
    if (live()) {
      analyser.getByteFrequencyData(freq);
      var lo = 0; for (var i = 0; i < 6; i++) lo += freq[i]; lo = lo / 6 / 255;
      energy = Math.min(1, 0.32 + lo * 0.85);
      if (lo > 0.72 && !latch) { flash = 1; latch = true; }
      if (lo < 0.34) latch = false;
    } else {
      energy = reduce ? 0.28 : 0.3 + 0.12 * (0.5 + 0.5 * Math.sin(t / 700));
    }
    /* dispatch steps as they become audible: playhead UI + beam reactions */
    while (ac && stepQ.length && stepQ[0].t <= ac.currentTime) {
      var st = stepQ.shift();
      /* stale (tab was hidden) and a newer step is also due: skip straight to the newest */
      if (stepQ.length && stepQ[0].t <= ac.currentTime && st.t < ac.currentTime - 0.15) continue;
      st.hits.forEach(react);
      for (var li = 0; li < stepListeners.length; li++) {
        try { stepListeners[li](st.s, owner, chordAt(st.bar).name, mod4(st.bar)); } catch (_) {}
      }
    }
    for (var k = 0; k < views.length; k++) drawView(views[k], t);
    flash *= 0.9;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();



