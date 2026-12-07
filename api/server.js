/* ===== Starbright — Dream Big wall notes service =====
   Tiny HTTP API (Node built-ins only, no npm packages) that stores visitor notes
   durably so they survive restarts, rebuilds and updates.

   Storage: one JSON object per line in $DATA_DIR/notes.jsonl (append-only).
   Every write is fsync'd before the request succeeds, so an acknowledged note
   is on disk. To hide a note, delete its line from the file and restart the
   service (see README).

   GET  /api/notes   -> { notes: [{ id, name, city, msg, at }, ...] } newest first
   POST /api/notes   <- { name, city?, msg }  -> 201 { note }
   GET  /api/health  -> { ok: true, notes: <count> }
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || '/data';
const FILE = path.join(DATA_DIR, 'notes.jsonl');
const LIMITS = { name: 60, city: 60, msg: 500 };
const MAX_BODY = 4096;                                  /* bytes */
const RATE = { windowMs: 10 * 60 * 1000, max: 8 };      /* notes per IP per window */
const MAX_RETURNED = 500;

/* ---------- storage ---------- */
let notes = [];

function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.accessSync(DATA_DIR, fs.constants.W_OK);          /* fail loudly at startup, not on the first note */
  if (!fs.existsSync(FILE)) { console.log(`no notes yet; will create ${FILE}`); return; }
  const text = fs.readFileSync(FILE, 'utf8');
  let bad = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const n = JSON.parse(line);
      if (n && typeof n.id === 'string' && n.name && n.msg) notes.push(n); else bad++;
    } catch { bad++; }
  }
  /* if a crash ever left a half-written last line, start the next note on a fresh line */
  if (text.length && !text.endsWith('\n')) fs.appendFileSync(FILE, '\n');
  console.log(`loaded ${notes.length} note(s) from ${FILE}` + (bad ? ` (skipped ${bad} unreadable line(s))` : ''));
}

function append(note) {
  const fd = fs.openSync(FILE, 'a');
  try {
    fs.writeSync(fd, JSON.stringify(note) + '\n');
    fs.fsyncSync(fd);                                   /* on disk before we say "saved" */
  } finally {
    fs.closeSync(fd);
  }
}

/* ---------- helpers ---------- */
function clean(v, max) {
  return String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')            /* control chars -> spaces */
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
const publicNote = (n) => ({ id: n.id, name: n.name, city: n.city || '', msg: n.msg, at: n.at });

const hits = new Map();                                 /* ip -> [timestamps] */
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  if (list.length >= RATE.max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list);
  return false;
}
setInterval(() => {                                     /* keep the rate-limit map small */
  const now = Date.now();
  for (const [ip, list] of hits) if (!list.some((t) => now - t < RATE.windowMs)) hits.delete(ip);
}, RATE.windowMs).unref();

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(data);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(Object.assign(new Error('bad json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/* ---------- routes ---------- */
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');

  if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok: true, notes: notes.length });

  if (url.pathname !== '/api/notes') return send(res, 404, { error: 'not found' });

  if (req.method === 'GET') {
    return send(res, 200, { notes: notes.slice(-MAX_RETURNED).reverse().map(publicNote) });
  }

  if (req.method === 'POST') {
    if (!/application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'send JSON' });
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { error: e.message }); }

    /* honeypot: real people never fill the hidden "website" field */
    if (body.website) return send(res, 201, { note: null });

    const name = clean(body.name, LIMITS.name);
    const city = clean(body.city, LIMITS.city);
    const msg = clean(body.msg, LIMITS.msg);
    if (!name || !msg) return send(res, 400, { error: 'A name and a note are both needed.' });

    /* same note again (double-click, or a browser re-sending an old note): return the original */
    const dup = notes.find((n) => n.name === name && (n.city || '') === city && n.msg === msg);
    if (dup) return send(res, 200, { note: publicNote(dup) });

    const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
    if (rateLimited(ip)) return send(res, 429, { error: 'That’s a lot of kindness at once! Please wait a few minutes and try again.' });

    const note = { id: crypto.randomUUID(), name, city, msg, at: Date.now() };
    try { append(note); }
    catch (e) { console.error('could not save note:', e); return send(res, 500, { error: 'Could not save the note.' }); }
    notes.push(note);
    console.log(`saved note ${note.id} from "${name}"`);
    return send(res, 201, { note: publicNote(note) });
  }

  res.setHeader('Allow', 'GET, POST');
  return send(res, 405, { error: 'method not allowed' });
}

/* ---------- start ---------- */
try { load(); }
catch (e) { console.error(`cannot use ${DATA_DIR} for notes:`, e.message); process.exit(1); }

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { console.error(e); if (!res.headersSent) send(res, 500, { error: 'server error' }); });
});
server.listen(PORT, () => console.log(`notes service on :${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
