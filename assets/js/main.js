/* ===== Starbright — main.js (core interactivity) ===== */
(function () {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* year */
  $('#year').textContent = new Date().getFullYear();

  /* ---------- nav ---------- */
  const nav = $('#nav');
  addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 24), { passive: true });
  const burger = $('#burger'), links = $('#navLinks');
  burger.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
  $$('a', links).forEach(a => a.addEventListener('click', () => {
    links.classList.remove('open'); burger.setAttribute('aria-expanded', false);
  }));

  /* ---------- scroll reveal ---------- */
  const targets = $$('#home .hero-copy > *, #home .hero-logo, .section .kicker, .section .h2, .section .sub, .dream-copy, .dream-side, .contact-copy, .note-form, .bm, .seq, .glow-app, .pad-grid');
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  targets.forEach(el => {
    const sec = el.closest('section') || document.body;
    if (!sec._ri) sec._ri = 0;
    el.classList.add('reveal');
    el.style.transitionDelay = Math.min((sec._ri++ % 8) * 0.06, 0.35) + 's';
    if (sec.id === 'home') {
      // hero is above the fold: animate in immediately, guaranteed
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    } else {
      io.observe(el);
    }
  });

  /* ---------- counters ---------- */
  const cio = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target, to = +el.dataset.count;
      cio.unobserve(el);
      if (reduce) { el.textContent = to; return; }
      const t0 = performance.now(), dur = 1100;
      (function step(t) {
        const p = Math.min((t - t0) / dur, 1);
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    });
  }, { threshold: 0.6 });
  $$('.stat-num').forEach(el => cio.observe(el));

  /* ---------- cursor glow ---------- */
  const glow = $('#cursor-glow');
  if (!reduce && matchMedia('(pointer:fine)').matches) {
    addEventListener('mousemove', (e) => {
      glow.style.opacity = 1;
      glow.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    }, { passive: true });
  }

  /* ---------- starfield ---------- */
  (function starfield() {
    const c = $('#starfield'); if (!c) return;
    const ctx = c.getContext('2d');
    let W, H, stars = [], shoot = null, dpr = Math.min(devicePixelRatio || 1, 2);
    const palette = ['255,255,255', '245,197,24', '46,139,255', '255,61,166', '39,194,76'];
    function build() {
      W = c.width = innerWidth * dpr; H = c.height = innerHeight * dpr;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      const n = Math.min(220, Math.floor(innerWidth * innerHeight / 9000));
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        r: (Math.random() * 1.3 + 0.3) * dpr,
        a: Math.random() * 0.6 + 0.2, tw: Math.random() * 0.02 + 0.004,
        p: Math.random() * Math.PI * 2, c: palette[Math.random() < 0.78 ? 0 : (1 + (Math.random() * 4 | 0))]
      }));
    }
    function frame() {
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        s.p += s.tw;
        const a = s.a + Math.sin(s.p) * 0.25;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7);
        ctx.fillStyle = `rgba(${s.c},${Math.max(a, 0)})`; ctx.fill();
      }
      if (!reduce) {
        if (!shoot && Math.random() < 0.004) shoot = { x: Math.random() * W * 0.7, y: Math.random() * H * 0.4, len: 0, sp: 12 * dpr, a: 1 };
        if (shoot) {
          shoot.len += shoot.sp; shoot.x += shoot.sp * 0.8; shoot.y += shoot.sp * 0.45; shoot.a -= 0.02;
          const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.len, shoot.y - shoot.len * 0.55);
          g.addColorStop(0, `rgba(255,255,255,${Math.max(shoot.a, 0)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 2 * dpr;
          ctx.beginPath(); ctx.moveTo(shoot.x, shoot.y); ctx.lineTo(shoot.x - shoot.len, shoot.y - shoot.len * 0.55); ctx.stroke();
          if (shoot.a <= 0) shoot = null;
        }
        requestAnimationFrame(frame);
      }
    }
    /* reduced motion draws a single still frame, so redraw it after every resize (build() clears the canvas) */
    build(); addEventListener('resize', () => { build(); if (reduce) frame(); });
    frame();
    if (!reduce) addEventListener('scroll', () => {
      const y = scrollY * 0.04;
      c.style.transform = `translateY(${-y}px)`;
    }, { passive: true });
  })();

  /* ---------- dynamic content ---------- */
  const cheers = [
    { q: "The future belongs to those who believe in the beauty of their dreams.", w: 'Eleanor Roosevelt', c: 'ER', col: '#F5C518' },
    { q: "It always seems impossible until it's done.", w: 'Nelson Mandela', c: 'NM', col: '#2E8BFF' },
    { q: "Whether you think you can, or you think you can't — you're right.", w: 'Henry Ford', c: 'HF', col: '#FF3DA6' },
    { q: "Great things are done by a series of small things brought together.", w: 'Vincent van Gogh', c: 'VG', col: '#27C24C' },
    { q: "The best way to predict the future is to invent it.", w: 'Alan Kay', c: 'AK', col: '#7C3AED' },
    { q: "Do not go where the path may lead; go instead where there is no path and leave a trail.", w: 'Ralph Waldo Emerson', c: 'RE', col: '#FF8A1E' }
  ];
  const wg = $('#dreamBigGrid');
  /* visitor notes are plain text: escape everything before it goes into markup */
  const esc = (s) => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const SAFE_COLOR = /^#[0-9a-f]{6}$/i;
  function cheerCard(c, fresh) {
    const col = SAFE_COLOR.test(c.col) ? c.col : '#F5C518';
    return `<div class="word${fresh ? ' fresh' : ' reveal'}"><p>&ldquo;${esc(c.q)}&rdquo;</p><div class="who"><span class="av" style="--av:${col}">${esc(c.c)}</span><div><b>${esc(c.w)}</b></div></div></div>`;
  }
  if (wg) wg.innerHTML = cheers.map(c => cheerCard(c, false)).join('');
  function addCheer(c, fresh = true) { if (wg) wg.insertAdjacentHTML('afterbegin', cheerCard(c, fresh)); }
  const NOTE_COLORS = ['#F5C518', '#2E8BFF', '#FF3DA6', '#27C24C', '#7C3AED', '#FF8A1E'];
  function noteToCheer(n) {
    const name = String(n.name || ''), msg = String(n.msg || ''), city = String(n.city || '');
    return {
      q: msg,
      w: name + (city ? ' · ' + city : ''),
      c: (name.charAt(0) || '★').toUpperCase(),
      col: NOTE_COLORS[(name.length + msg.length) % NOTE_COLORS.length]
    };
  }
  /* ---------- Dream Big wall: shared notes, stored by the notes service (/api/notes) ---------- */
  const NOTES_API = '/api/notes';
  const shownIds = new Set();
  function showNote(n, fresh) {
    if (!wg || !n || !n.name || !n.msg) return;
    if (n.id) { if (shownIds.has(n.id)) return; shownIds.add(n.id); }
    addCheer(noteToCheer(n), fresh);
    const el = wg.firstElementChild;
    if (!fresh && el) io.observe(el);   /* loaded notes use the scroll-reveal like the rest */
  }
  async function loadNotes() {
    try {
      const r = await fetch(NOTES_API, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      const list = Array.isArray(data.notes) ? data.notes : [];
      list.slice().reverse().forEach(n => showNote(n, false)); /* oldest first, so the newest ends up on top */
      return true;
    } catch (_) { return false; }
  }
  async function postNote(n) {
    const r = await fetch(NOTES_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(n) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || 'Could not save the note.'), { status: r.status });
    return body.note;
  }
  /* notes this browser kept before the shared wall existed */
  function localNotes() {
    try { const s = JSON.parse(localStorage.getItem('starbright_notes') || '[]'); return Array.isArray(s) ? s : []; }
    catch (_) { return []; }
  }
  /* one-time move of those notes onto the shared wall; anything that fails stays for next visit */
  async function migrateLocalNotes() {
    const saved = localNotes();
    if (!saved.length) return;
    const left = [];
    for (const n of saved) {
      if (!n || !n.name || !n.msg) continue;
      try { const s = await postNote({ name: n.name, city: n.city || '', msg: n.msg }); if (s) showNote(s, false); }
      catch (_) { left.push(n); }
    }
    try {
      if (left.length) localStorage.setItem('starbright_notes', JSON.stringify(left));
      else localStorage.removeItem('starbright_notes');
    } catch (_) {}
  }
  loadNotes().then(ok => {
    if (ok) migrateLocalNotes();
    else localNotes().forEach(n => showNote(n, false)); /* service unreachable: at least show this browser's own notes */
  });



  /* reveal dynamic cheer cards (rendered after the observer was built) */
  $$('#dreamBigGrid .word').forEach(el => {
    const sec = el.closest('section') || document.body;
    if (!sec._ri) sec._ri = 0;
    el.style.transitionDelay = Math.min((sec._ri++ % 8) * 0.06, 0.35) + 's';
    io.observe(el);
  });

  /* ---------- lightbox (single image — the hero logo) ---------- */
  const lb = $('#lightbox'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let lastFocus = null;
  function openSingle(src, alt, cap) {
    lastFocus = document.activeElement;
    lbImg.src = src; lbImg.alt = alt; lbImg.style.filter = ''; lbCap.textContent = cap;
    lb.classList.add('single'); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false');
    $('#lbClose').focus();
  }
  function close() {
    lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  const heroLogo = $('#heroLogo');
  if (heroLogo) heroLogo.addEventListener('click', () => {
    const img = heroLogo.querySelector('img');
    openSingle('/assets/img/logo.png', img ? img.alt : 'Starbright logo', 'The Starbright logo');
  });
  $('#lbClose').addEventListener('click', close);
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  addEventListener('keydown', (e) => {
    if (lb.classList.contains('open') && e.key === 'Escape') close();
  });

  /* ---------- scrollspy ---------- */
  const spy = new IntersectionObserver((es) => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const id = '#' + e.target.id;
      $$('#navLinks a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === id));
    });
  }, { threshold: 0.3, rootMargin: '-20% 0px -60% 0px' });
  $$('.section, #home').forEach(s => spy.observe(s));

  /* ---------- contact form (encouragement only) ---------- */
  const form = $('#noteForm'), note = $('#formNote');
  let sending = false;
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    const name = $('#fName').value.trim(), msg = $('#fMsg').value.trim(), city = $('#fCity').value.trim();
    const website = (form.querySelector('[name="website"]') || {}).value || ''; /* spam-bot trap, empty for people */
    if (!name || !msg) { note.textContent = 'Add a name and a note, then send it on!'; note.className = 'form-note err'; return; }
    const btn = form.querySelector('button[type="submit"]');
    sending = true; if (btn) btn.disabled = true;
    note.textContent = 'Sending your note…'; note.className = 'form-note';
    try {
      const saved = await postNote({ name, city, msg, website });
      if (saved) showNote(saved, true);
      note.textContent = 'Thank you, ' + name.split(' ')[0] + '! Your note just lit up the Dream Big wall.';
      note.className = 'form-note ok';
      form.reset();
      burst(btn);
    } catch (err) {
      /* keep what they typed in the form so nothing is lost */
      note.textContent = (err.status === 400 || err.status === 429) ? err.message
        : 'Sorry, your note couldn’t be saved just now. It’s still in the form, so please try again in a moment.';
      note.className = 'form-note err';
    } finally {
      sending = false; if (btn) btn.disabled = false;
    }
  });

  function burst(anchor) {
    if (reduce || !anchor) return;
    const colors = ['#F5C518', '#FF3DA6', '#2E8BFF', '#27C24C', '#7C3AED', '#FF8A1E'];
    const r = anchor.getBoundingClientRect();
    for (let i = 0; i < 26; i++) {
      const s = document.createElement('span');
      s.textContent = ['✦', '✧', '★'][i % 3];
      s.style.cssText = 'position:fixed;z-index:300;pointer-events:none;font-size:' + (10 + Math.random() * 14) + 'px;color:' + colors[i % colors.length] + ';left:' + (r.left + r.width / 2) + 'px;top:' + (r.top + r.height / 2) + 'px;transition:transform .9s cubic-bezier(.2,.8,.2,1),opacity .9s';
      document.body.appendChild(s);
      const ang = Math.random() * Math.PI * 2, dist = 70 + Math.random() * 160;
      requestAnimationFrame(() => {
        s.style.transform = 'translate(' + (Math.cos(ang) * dist) + 'px,' + (Math.sin(ang) * dist - 40) + 'px) rotate(' + (Math.random() * 360) + 'deg)';
        s.style.opacity = '0';
      });
      setTimeout(() => s.remove(), 950);
    }
  }
})();

