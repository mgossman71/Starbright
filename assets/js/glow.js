/* ===== Design Your Glow — permanent-LED house you can program =====
   A night scene with pixel LED runs along the rooflines. Pick an occasion,
   an effect and your colors; tour a year of nights; pulse to the Beat Maker;
   share a link to your design. */
(function () {
  'use strict';
  var canvas = document.getElementById('glowCanvas');
  if (!canvas) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx = canvas.getContext('2d');
  var S = window.StarbrightStage || null;

  /* ---------- virtual scene size (everything is drawn in these units) ---------- */
  var VW = 1000, VH = 600, GROUND = 520;

  function hex2rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  var WHITE = [255, 255, 255];

  /* ---------- occasions + effects ---------- */
  var SCENES = {
    winter:    { label: 'Winter Ice',      icon: '❄️', month: 'January',   colors: ['#5AC8FA', '#FFFFFF', '#2E6BFF'], effect: 'twinkle' },
    valentine: { label: "Valentine's",     icon: '💘', month: 'February',  colors: ['#FF3DA6', '#FF2A4A', '#FFD1E6'], effect: 'breathe' },
    stpat:     { label: "St. Patrick's",   icon: '☘️', month: 'March',     colors: ['#1FD15A', '#0E8F3A', '#FFC62F'], effect: 'chase' },
    spring:    { label: 'Spring',          icon: '🌷', month: 'April',     colors: ['#FFB3D9', '#B8F5C8', '#C9B8FF'], effect: 'wave' },
    july4:     { label: 'Fourth of July',  icon: '🎆', month: 'July',      colors: ['#FF2A2A', '#FFFFFF', '#2E5BFF'], effect: 'chase' },
    gameday:   { label: 'Game Day',        icon: '🏈', month: 'September', colors: ['#6A2FB0', '#FFC62F', '#6A2FB0'], effect: 'chase' },
    halloween: { label: 'Halloween',       icon: '🎃', month: 'October',   colors: ['#FF7A00', '#8A2BE2', '#39FF14'], effect: 'comet' },
    harvest:   { label: 'Warm White',      icon: '🍂', month: 'November',  colors: ['#FFD39A', '#FFC070', '#FFE6C4'], effect: 'solid' },
    christmas: { label: 'Christmas',       icon: '🎄', month: 'December',  colors: ['#FF2A2A', '#1FD15A', '#FFF4E0'], effect: 'twinkle' },
    birthday:  { label: 'Birthday',        icon: '🎂', month: null,        colors: ['#FF3B3B', '#F5C518', '#2E8BFF'], effect: 'wave' },
    aurora:    { label: 'Northern Lights', icon: '🌌', month: null,        colors: ['#27E08A', '#16C2C2', '#7C3AED'], effect: 'wave' }
  };
  var ORDER = ['winter', 'valentine', 'stpat', 'spring', 'july4', 'gameday', 'halloween', 'harvest', 'christmas', 'birthday', 'aurora'];
  var TOUR = ['winter', 'valentine', 'stpat', 'spring', 'july4', 'gameday', 'halloween', 'harvest', 'christmas'];
  var BY_MONTH = ['winter', 'valentine', 'stpat', 'spring', 'spring', 'aurora', 'july4', 'aurora', 'gameday', 'halloween', 'harvest', 'christmas'];
  var EFFECTS = [
    { id: 'solid', label: 'Solid' }, { id: 'chase', label: 'Chase' }, { id: 'twinkle', label: 'Twinkle' },
    { id: 'wave', label: 'Wave' }, { id: 'breathe', label: 'Breathe' }, { id: 'comet', label: 'Comet' }
  ];
  var EFFECT_IDS = EFFECTS.map(function (e) { return e.id; });

  var state = { scene: 'christmas', effect: 'twinkle', colors: SCENES.christmas.colors.slice(), speed: 5, bright: 9, on: true, snow: true };

  /* ---------- LED runs: fascia under each roof slab + vertical corners ---------- */
  var RUNS = [
    [[140, 516], [140, 346]],   /* left corner, bottom -> top */
    [[120, 340], [660, 340]],   /* lower roofline */
    [[230, 334], [230, 206]],   /* upper left corner */
    [[210, 200], [580, 200]],   /* upper roofline */
    [[560, 206], [560, 334]],   /* upper right corner */
    [[630, 390], [900, 390]],   /* garage roofline */
    [[880, 396], [880, 516]]    /* garage corner */
  ];
  var px = [];
  RUNS.forEach(function (r) {
    var a = r[0], b = r[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = Math.max(2, Math.round(L / 8));
    for (var k = 0; k <= c; k++) {
      var f = k / c;
      px.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
    }
  });
  px.forEach(function (p, i) {
    p.seed = (i * 7919) % 97;
    p.rate = ((i * 37) % 11) / 11;
    p.phase = ((i * 53) % 29) / 29 * 6.283;
    p.u = p.x / VW;
    p.c = [0, 0, 0]; p.b = 0;
  });
  var N = px.length;

  /* ---------- static background (sky, house, windows, snow) drawn once per resize ---------- */
  var bg = document.createElement('canvas'), bgc = bg.getContext('2d');
  var scale = 1, dpr = Math.min(devicePixelRatio || 1, 2);

  function rand(seed) { var x = Math.sin(seed * 999.13) * 43758.5453; return x - Math.floor(x); }

  function drawBG(g) {
    var sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#03050d'); sky.addColorStop(0.6, '#0a1230'); sky.addColorStop(1, '#18224c');
    g.fillStyle = sky; g.fillRect(0, 0, VW, GROUND);

    for (var s = 0; s < 110; s++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.25 + rand(s + 3) * 0.6) + ')';
      g.beginPath(); g.arc(rand(s) * VW, rand(s + 50) * (GROUND - 200), 0.6 + rand(s + 9) * 1.1, 0, 7); g.fill();
    }
    var m = g.createRadialGradient(860, 88, 0, 860, 88, 80);
    m.addColorStop(0, 'rgba(255,248,225,.95)'); m.addColorStop(0.24, 'rgba(255,248,225,.92)');
    m.addColorStop(0.3, 'rgba(255,248,225,.16)'); m.addColorStop(1, 'rgba(255,248,225,0)');
    g.fillStyle = m; g.beginPath(); g.arc(860, 88, 80, 0, 7); g.fill();

    function pine(x, h) {
      g.fillStyle = '#050913';
      for (var t = 0; t < 3; t++) {
        var top = GROUND - h + t * h * 0.26, bot = top + h * 0.46, w = h * (0.2 + t * 0.08);
        g.beginPath(); g.moveTo(x, top); g.lineTo(x + w, bot); g.lineTo(x - w, bot); g.closePath(); g.fill();
      }
      g.fillRect(x - 4, GROUND - h * 0.2, 8, h * 0.2);
      g.fillStyle = 'rgba(220,232,255,.35)';
      for (var t2 = 0; t2 < 3; t2++) {
        var tp = GROUND - h + t2 * h * 0.26 + h * 0.43, ww = h * (0.2 + t2 * 0.08);
        g.fillRect(x - ww * 0.8, tp, ww * 1.6, 3);
      }
    }
    pine(48, 240); pine(100, 175); pine(958, 250); pine(918, 165);

    /* house volumes */
    g.fillStyle = '#0c1322'; g.fillRect(230, 200, 330, 140);
    g.fillStyle = '#0e1626'; g.fillRect(140, 340, 500, 180);
    g.fillStyle = '#0b1220'; g.fillRect(640, 390, 240, 130);
    /* roof slabs + snow on them */
    g.fillStyle = '#161e31';
    g.fillRect(205, 188, 380, 12); g.fillRect(115, 328, 550, 12); g.fillRect(625, 378, 280, 12);
    g.fillStyle = 'rgba(225,236,255,.6)';
    g.fillRect(205, 184, 380, 5); g.fillRect(115, 324, 550, 5); g.fillRect(625, 374, 280, 5);

    /* warm windows */
    function win(x, y, w, h, cols) {
      g.save();
      g.shadowColor = 'rgba(255,170,80,.35)'; g.shadowBlur = 20 * scale;
      var wg = g.createLinearGradient(x, y, x, y + h);
      wg.addColorStop(0, '#d9ac6c'); wg.addColorStop(1, '#a8612a');
      g.fillStyle = wg; g.fillRect(x, y, w, h);
      g.restore();
      g.strokeStyle = '#0c1322'; g.lineWidth = 4;
      for (var c = 1; c < cols; c++) { g.beginPath(); g.moveTo(x + w * c / cols, y); g.lineTo(x + w * c / cols, y + h); g.stroke(); }
      g.strokeRect(x, y, w, h);
    }
    win(258, 226, 125, 88, 3); win(408, 226, 125, 88, 3);
    win(165, 372, 95, 115, 2); win(285, 372, 95, 115, 2); win(505, 372, 110, 115, 2);
    /* door + porch light */
    g.fillStyle = '#3a2414'; g.fillRect(410, 410, 55, 110);
    g.fillStyle = '#d9a24a'; g.fillRect(454, 462, 4, 10);
    var pl = g.createRadialGradient(480, 420, 0, 480, 420, 40);
    pl.addColorStop(0, 'rgba(255,214,150,.8)'); pl.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = pl; g.beginPath(); g.arc(480, 420, 40, 0, 7); g.fill();
    /* garage door */
    g.fillStyle = '#1a2233'; g.fillRect(672, 425, 176, 95);
    g.strokeStyle = '#0e1526'; g.lineWidth = 3;
    for (var k = 1; k < 5; k++) { g.beginPath(); g.moveTo(672, 425 + k * 19); g.lineTo(848, 425 + k * 19); g.stroke(); }

    /* snow ground + window light spilling onto it */
    var sn = g.createLinearGradient(0, GROUND, 0, VH);
    sn.addColorStop(0, '#41517a'); sn.addColorStop(1, '#141b2e');
    g.fillStyle = sn; g.fillRect(0, GROUND, VW, VH - GROUND);
    g.fillStyle = 'rgba(225,236,255,.35)'; g.fillRect(0, GROUND, VW, 2);
    [[212, 60], [332, 60], [560, 70], [437, 40]].forEach(function (w) {
      g.save(); g.translate(w[0], GROUND + 14); g.scale(1, 0.25);
      var sg = g.createRadialGradient(0, 0, 0, 0, 0, w[1]);
      sg.addColorStop(0, 'rgba(255,190,110,.35)'); sg.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(0, 0, w[1], 0, 7); g.fill(); g.restore();
    });
    /* walkway */
    g.fillStyle = 'rgba(10,14,26,.55)';
    g.beginPath(); g.moveTo(418, GROUND); g.lineTo(458, GROUND); g.lineTo(500, VH); g.lineTo(380, VH); g.closePath(); g.fill();

    /* the LED track (visible when the lights are off) */
    g.fillStyle = '#20283c';
    px.forEach(function (p) { g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 7); g.fill(); });
  }

  function size() {
    var r = canvas.getBoundingClientRect();
    var w = Math.max(300, r.width);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr * VH / VW);
    scale = canvas.width / VW;
    bg.width = canvas.width; bg.height = canvas.height;
    bgc.setTransform(scale, 0, 0, scale, 0, 0);
    drawBG(bgc);
    if (!running) render();
  }

  /* ---------- effects: set p.c (rgb) and p.b (0..1) for pixel i ---------- */
  var clock = 0, syncStep = 0, beatPulse = 0, power = 0, ripples = [];
  function smooth(f) { return f * f * (3 - 2 * f); }
  function mod(a, n) { return ((a % n) + n) % n; }

  function shade(p, i, P, T, syncing) {
    var len = P.length, c, b = 1;
    switch (state.effect) {
      case 'solid':
        c = P[Math.floor(i / 3) % len];
        break;
      case 'chase':
        var off = syncing ? syncStep : T * 10;
        c = P[mod(Math.floor((i - off) / 3), len)];
        break;
      case 'twinkle':
        c = P[p.seed % len];
        var s = Math.pow(Math.max(0, Math.sin(T * (1.1 + p.rate * 2.2) + p.phase)), 10);
        b = 0.5 + 0.5 * s;
        if (s > 0.8) c = mix(c, WHITE, 0.55 * (s - 0.8) / 0.2);
        break;
      case 'wave':
        var pos = mod(p.u * 1.3 - T * 0.16, 1) * len, k = Math.floor(pos);
        c = mix(P[k % len], P[(k + 1) % len], smooth(pos - k));
        break;
      case 'breathe':
        var cyc = T / 2.6, kk = Math.floor(cyc);
        c = P[mod(kk, len)];
        b = 0.12 + 0.88 * Math.sin(Math.PI * (cyc - kk));
        break;
      case 'comet':
        var span = N + 26, head = mod(T * 42, span), best = 0, which = 0;
        for (var q = 0; q < 2; q++) {
          var d = mod(head + q * span / 2 - i, span);
          if (d < 24) { var v = 1 - d / 24; if (v > best) { best = v; which = q; } }
        }
        c = best > 0 ? mix(P[which % len], WHITE, best > 0.92 ? 0.6 : 0) : P[0];
        b = Math.max(0.07, best);
        break;
      default:
        c = P[0];
    }
    p.c = c; p.b = b;
  }

  /* ---------- per-frame render ---------- */
  var flakes = [];
  for (var f = 0; f < 80; f++) flakes.push({ x: rand(f + 200) * VW, y: rand(f + 400) * VH, r: 0.8 + rand(f + 600) * 1.8, v: 0.4 + rand(f + 800) * 0.8, ph: rand(f) * 6.28 });

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    var P = state.colors.map(hex2rgb);
    var syncing = !!(S && S.isPlaying()); /* music playing = the house dances */
    var mult = (state.bright / 10) * (syncing ? 0.3 + 0.7 * beatPulse : 1);
    var sr = 0, sg = 0, sb = 0, sw = 0;

    for (var i = 0; i < N; i++) {
      var p = px[i];
      shade(p, i, P, clock, syncing);
      var b = p.b * mult;
      /* power-on sweep runs along the trim in order */
      var edge = power * (N + 14) - i;
      if (edge <= 0) b = 0;
      else if (edge < 14 && power < 1) { b *= edge / 14; p.c = mix(p.c, WHITE, 0.6 * (1 - edge / 14)); b = Math.max(b, 0.9 * (1 - edge / 14)); }
      /* tap sparkles */
      for (var r = 0; r < ripples.length; r++) {
        var dd = Math.abs(Math.hypot(p.x - ripples[r].x, p.y - ripples[r].y) - ripples[r].r);
        if (dd < 34) { var kq = (1 - dd / 34) * ripples[r].a; p.c = mix(p.c, WHITE, 0.7 * kq); b = Math.max(b, kq); }
      }
      p.b = b;
      if (b > 0.01) { sr += p.c[0] * b; sg += p.c[1] * b; sb += p.c[2] * b; sw += b; }
    }

    ctx.globalCompositeOperation = 'lighter';
    /* wall wash below each pixel */
    for (var w = 0; w < N; w++) {
      var pw = px[w]; if (pw.b < 0.02) continue;
      var wy = pw.y + 20, wg = ctx.createRadialGradient(pw.x, wy, 0, pw.x, wy, 52);
      wg.addColorStop(0, rgba(pw.c, 0.1 * pw.b)); wg.addColorStop(1, rgba(pw.c, 0));
      ctx.fillStyle = wg; ctx.fillRect(pw.x - 52, wy - 52, 104, 104);
    }
    /* glow on the snow */
    if (sw > 0) {
      var avg = [sr / sw, sg / sw, sb / sw], amt = Math.min(1, sw / N);
      ctx.save(); ctx.translate(510, GROUND + 8); ctx.scale(1, 0.16);
      var gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 480);
      gg.addColorStop(0, rgba(avg, 0.6 * amt)); gg.addColorStop(1, rgba(avg, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 480, 0, 7); ctx.fill(); ctx.restore();
    }
    /* halo + bright core */
    for (var h = 0; h < N; h++) {
      var ph = px[h]; if (ph.b < 0.02) continue;
      var hg = ctx.createRadialGradient(ph.x, ph.y, 0, ph.x, ph.y, 17);
      hg.addColorStop(0, rgba(ph.c, 0.42 * ph.b)); hg.addColorStop(0.35, rgba(ph.c, 0.14 * ph.b)); hg.addColorStop(1, rgba(ph.c, 0));
      ctx.fillStyle = hg; ctx.fillRect(ph.x - 17, ph.y - 17, 34, 34);
      ctx.fillStyle = rgba(mix(ph.c, WHITE, 0.25), Math.min(1, 0.25 + ph.b));
      ctx.beginPath(); ctx.arc(ph.x, ph.y, 3.4, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    if (state.snow && !reduce) {
      ctx.fillStyle = 'rgba(235,242,255,.75)';
      flakes.forEach(function (fl) { ctx.beginPath(); ctx.arc(fl.x, fl.y, fl.r, 0, 7); ctx.fill(); });
    }
  }

  var running = false, raf = 0, last = 0, visible = false;
  function frame(now) {
    raf = 0;
    if (!visible) { running = false; return; }
    var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!reduce) clock += dt * (state.speed / 5);
    var target = state.on ? 1 : 0;
    if (reduce) power = target;
    else if (power !== target) power += Math.sign(target - power) * Math.min(Math.abs(target - power), dt / 1.4);
    beatPulse *= 0.9;
    for (var r = ripples.length - 1; r >= 0; r--) {
      ripples[r].r += dt * 650; ripples[r].a -= dt * 0.9;
      if (ripples[r].a <= 0) ripples.splice(r, 1);
    }
    if (state.snow && !reduce) {
      flakes.forEach(function (fl) {
        fl.y += fl.v * dt * 40; fl.x += Math.sin(now / 1400 + fl.ph) * dt * 8;
        if (fl.y > VH) { fl.y = -4; fl.x = Math.random() * VW; }
      });
    }
    render();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); }

  /* run only while on screen; the lights sweep on the first time it's seen */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { visible = e.isIntersecting; if (visible) start(); });
    }, { threshold: 0.2 }).observe(canvas);
  } else { visible = true; start(); }

  if ('ResizeObserver' in window) new ResizeObserver(function () { size(); }).observe(canvas);
  else addEventListener('resize', size);

  canvas.addEventListener('pointerdown', function (e) {
    var rc = canvas.getBoundingClientRect();
    ripples.push({ x: (e.clientX - rc.left) / rc.width * VW, y: (e.clientY - rc.top) / rc.height * VH, r: 0, a: 1 });
    if (!state.on) setPower(true);
  });

  /* ---------- controls ---------- */
  var scenesEl = document.getElementById('glowScenes');
  var effectsEl = document.getElementById('glowEffects');
  var colorsEl = document.getElementById('glowColors');
  var badge = document.getElementById('glowBadge');
  var monthEl = document.getElementById('glowMonth');
  var sceneEl = document.getElementById('glowScene');
  var powerBtn = document.getElementById('glowPower');
  var note = document.getElementById('glowNote');
  var speedEl = document.getElementById('glowSpeed');
  var brightEl = document.getElementById('glowBright');
  var snowEl = document.getElementById('glowSnow');
  var tourBtn = document.getElementById('glowTour');

  scenesEl.innerHTML = ORDER.map(function (k) {
    var s = SCENES[k];
    return '<button class="scene" type="button" data-scene="' + k + '" aria-pressed="false"><span class="ic" aria-hidden="true">' + s.icon + '</span>' +
      '<span class="nm">' + s.label + '</span><span class="sw" aria-hidden="true">' +
      s.colors.map(function (c) { return '<i style="--c:' + c + '"></i>'; }).join('') + '</span></button>';
  }).join('');
  effectsEl.innerHTML = EFFECTS.map(function (e) {
    return '<button class="fx-btn" type="button" data-fx="' + e.id + '" aria-pressed="false">' + e.label + '</button>';
  }).join('');
  colorsEl.innerHTML = [0, 1, 2].map(function (i) {
    return '<label title="Color ' + (i + 1) + '"><input type="color" data-ci="' + i + '" aria-label="Light color ' + (i + 1) + '" /></label>';
  }).join('');
  var colorInputs = Array.prototype.slice.call(colorsEl.querySelectorAll('input'));

  function sceneInfo() {
    if (state.scene === 'custom') return { month: 'Custom', label: 'Your design' };
    var s = SCENES[state.scene];
    return { month: s.month || 'Any night', label: s.label };
  }
  function syncUI(animateBadge) {
    Array.prototype.forEach.call(scenesEl.children, function (b) {
      var on = b.getAttribute('data-scene') === state.scene;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
    });
    Array.prototype.forEach.call(effectsEl.children, function (b) {
      var on = b.getAttribute('data-fx') === state.effect;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', on);
    });
    colorInputs.forEach(function (inp, i) {
      var c = state.colors[i] || state.colors[0];
      inp.value = c.toLowerCase(); inp.parentNode.style.setProperty('--c', c);
    });
    speedEl.value = state.speed; brightEl.value = state.bright;
    powerBtn.classList.toggle('on', state.on);
    powerBtn.setAttribute('aria-pressed', state.on);
    powerBtn.setAttribute('aria-label', state.on ? 'Turn the lights off' : 'Turn the lights on');
    var info = sceneInfo();
    monthEl.textContent = info.month; sceneEl.textContent = info.label;
    if (animateBadge) { badge.classList.remove('swap'); void badge.offsetWidth; badge.classList.add('swap'); }
    var fxName = EFFECTS[EFFECT_IDS.indexOf(state.effect)].label.toLowerCase();
    canvas.setAttribute('aria-label', 'A house at night with permanent LED trim, lit for ' + info.label + ' with a ' + fxName + ' effect' + (state.on ? '' : ' (lights off)'));
    if (!running) render();
  }

  function applyScene(key) {
    var s = SCENES[key]; if (!s) return;
    state.scene = key; state.colors = s.colors.slice(); state.effect = s.effect;
    if (!state.on) state.on = true;
    syncUI(true);
  }
  function setPower(on) { state.on = on; syncUI(false); }

  scenesEl.addEventListener('click', function (e) {
    var b = e.target.closest('.scene'); if (!b) return;
    stopTour(); applyScene(b.getAttribute('data-scene'));
  });
  effectsEl.addEventListener('click', function (e) {
    var b = e.target.closest('.fx-btn'); if (!b) return;
    stopTour(); state.effect = b.getAttribute('data-fx'); if (!state.on) state.on = true; syncUI(false);
  });
  colorInputs.forEach(function (inp) {
    inp.addEventListener('input', function () {
      stopTour();
      var i = +inp.getAttribute('data-ci');
      while (state.colors.length < 3) state.colors.push(state.colors[state.colors.length - 1]);
      state.colors[i] = inp.value;
      var changed = state.scene !== 'custom';
      state.scene = 'custom'; if (!state.on) state.on = true;
      syncUI(changed);
    });
  });
  speedEl.addEventListener('input', function () { state.speed = +speedEl.value; });
  brightEl.addEventListener('input', function () { state.bright = +brightEl.value; if (!running) render(); });
  powerBtn.addEventListener('click', function () { stopTour(); setPower(!state.on); });
  snowEl.addEventListener('change', function () { state.snow = snowEl.checked; if (!running) render(); });

  /* ---------- music: plays the Beat Maker's beat; the house dances while it plays ---------- */
  var musicBtn = document.getElementById('glowMusic');
  var musicLabel = document.getElementById('glowMusicLabel');
  var musicSub = document.getElementById('glowMusicSub');
  var seqPlay = document.getElementById('seqPlay');
  function syncMusic() {
    var on = !!(S && S.isPlaying());
    musicBtn.classList.toggle('on', on);
    musicBtn.setAttribute('aria-pressed', on);
    musicBtn.querySelector('.glow-music-ic').innerHTML = on ? '&#9632;' : '&#9835;';
    musicLabel.textContent = on ? 'Stop music' : 'Play music';
    musicSub.textContent = on ? 'Dancing to your Beat Maker beat at ' + S.getBpm() + ' BPM' : 'The lights dance to the beat';
  }
  if (S && seqPlay) {
    musicBtn.addEventListener('click', function () {
      if (S.isPlaying()) S.stop();
      else seqPlay.click(); /* starts the Beat Maker's own loop, so both sections stay in step */
      if (!state.on) setPower(true);
    });
    var shownBpm = 0;
    S.onStep(function (s) {
      if (s < 0) return;
      syncStep++;
      beatPulse = s % 4 === 0 ? 1 : Math.max(beatPulse, 0.55);
      /* keep the button's BPM current if the tempo or mood changes mid-song */
      if (s % 4 === 0 && S.getBpm() !== shownBpm) { shownBpm = S.getBpm(); syncMusic(); }
    });
    S.onTransport(syncMusic);
    syncMusic();
  } else {
    musicBtn.hidden = true;
  }

  /* ---------- watch the seasons change: a timed tour with a month timeline on the stage ---------- */
  var TOUR_MS = 3300;
  var tourTimer = null, tourIdx = 0;
  var yearEl = document.getElementById('glowYear');
  var yearFill = document.getElementById('glowYearFill');
  var yearMonths = document.getElementById('glowYearMonths');
  yearMonths.innerHTML = TOUR.map(function (k) {
    return '<span>' + SCENES[k].icon + '<i>' + SCENES[k].month.slice(0, 3) + '</i></span>';
  }).join('');
  var monthEls = Array.prototype.slice.call(yearMonths.children);
  function markYear() {
    monthEls.forEach(function (el, i) { el.classList.toggle('now', i === tourIdx); el.classList.toggle('done', i < tourIdx); });
    yearFill.style.transitionDuration = reduce ? '0s' : TOUR_MS + 'ms';
    yearFill.style.width = ((tourIdx + 1) / TOUR.length * 100) + '%';
  }
  function stopTour() {
    if (!tourTimer) return;
    clearInterval(tourTimer); tourTimer = null;
    tourBtn.classList.remove('on'); tourBtn.setAttribute('aria-pressed', 'false');
    tourBtn.innerHTML = '&#9654; Watch the seasons change';
    yearEl.hidden = true;
  }
  function startTour() {
    tourIdx = 0; applyScene(TOUR[0]);
    tourBtn.classList.add('on'); tourBtn.setAttribute('aria-pressed', 'true');
    tourBtn.innerHTML = '&#9632; Stop the tour';
    yearFill.style.transitionDuration = '0s'; yearFill.style.width = '0%';
    yearEl.hidden = false;
    void yearFill.offsetWidth;
    markYear();
    if (window.innerWidth < 960) canvas.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    tourTimer = setInterval(function () {
      tourIdx++;
      if (tourIdx >= TOUR.length) { stopTour(); return; }
      applyScene(TOUR[tourIdx]);
      markYear();
    }, TOUR_MS);
  }
  tourBtn.addEventListener('click', function () { if (tourTimer) stopTour(); else startTour(); });

  /* ---------- share link: #glow=scene.effect.c1-c2-c3.speed.bright ---------- */
  function encode() {
    return 'glow=' + [state.scene, state.effect, state.colors.slice(0, 3).map(function (c) { return c.slice(1).toLowerCase(); }).join('-'), state.speed, state.bright].join('.');
  }
  function decode(str) {
    var p = str.split('.');
    if (p.length !== 5) return false;
    if (p[0] !== 'custom' && !Object.prototype.hasOwnProperty.call(SCENES, p[0])) return false;
    if (EFFECT_IDS.indexOf(p[1]) < 0) return false;
    var cols = p[2].split('-');
    if (!cols.length || cols.length > 3 || !cols.every(function (c) { return /^[0-9a-f]{6}$/i.test(c); })) return false;
    var sp = +p[3], br = +p[4];
    if (!(sp >= 1 && sp <= 10) || !(br >= 2 && br <= 10)) return false;
    state.scene = p[0]; state.effect = p[1];
    state.colors = cols.map(function (c) { return '#' + c.toUpperCase(); });
    state.speed = Math.round(sp); state.bright = Math.round(br); state.on = true;
    return true;
  }
  document.getElementById('glowShare').addEventListener('click', function () {
    var url = location.origin + location.pathname + '#' + encode();
    function done() { note.textContent = 'Link copied! Send it to someone and they’ll see your house exactly like this.'; }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link:', url); });
    else window.prompt('Copy this link:', url);
  });

  /* ---------- init: shared link > tonight's occasion ---------- */
  /* a mangled link (e.g. a stray %) must never stop the section from loading */
  var fromLink = false;
  if (location.hash.indexOf('#glow=') === 0) {
    try { fromLink = decode(decodeURIComponent(location.hash.slice(6))); } catch (_) { fromLink = false; }
  }
  if (!fromLink) {
    var tonight = BY_MONTH[new Date().getMonth()];
    state.scene = tonight; state.colors = SCENES[tonight].colors.slice(); state.effect = SCENES[tonight].effect;
  }
  size();
  syncUI(false);
  monthEl.textContent = fromLink ? 'Shared with you' : 'Tonight';
  if (fromLink) {
    setTimeout(function () { document.getElementById('glow').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }, 350);
  }
})();
