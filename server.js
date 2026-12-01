// 101 Okey — bağımlılıksız Node.js sunucusu (Node 18+)
// Çalıştır:  node server.js     →  http://localhost:3000
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const E = require('./engine.js');

const PORT = process.env.PORT || 3000;
const TURN_MS = +process.env.TURN_MS || 45000; // hamle süresi
const ENGINE = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
const HTML = fs.readFileSync(path.join(__dirname, 'index.src.html'), 'utf8')
  .replace('//__MODE__', () => "window.OKEY_MODE='server';")
  .replace('//__ENGINE__', () => ENGINE);

const tables = new Map(); // code -> { st, clients:Set<{res, uid}>, botT }

function newCode() {
  const A = 'ABCDEFGHJKLMNPRSTUVYZ';
  for (;;) {
    let s = '';
    for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    if (!tables.has(s)) return s;
  }
}
function broadcast(t) {
  for (const c of t.clients) {
    try { c.res.write('data: ' + JSON.stringify(viewFor(t, c.uid)) + '\n\n'); } catch (e) {}
  }
  scheduleTurn(t);
}
function viewFor(t, uid) {
  const v = E.view(t.st, uid);
  v.now = Date.now(); v.turnMs = TURN_MS;
  return v;
}
// Botlar oynar; insan oyuncunun süresi dolarsa hamlesi otomatik yapılır
function scheduleTurn(t) {
  clearTimeout(t.botT);
  const st = t.st;
  if (st.status !== 'playing' || !st.seats[st.turn]) return;
  const s = st.seats[st.turn];
  if (s.bot) {
    t.botT = setTimeout(() => {
      const n = E.botTurn(t.st);
      if (n) { n.v = (t.st.v || 0) + 1; t.st = n; broadcast(t); }
    }, 900);
  } else {
    const v = st.v;
    t.botT = setTimeout(() => { if (t.st.v === v) autoPlay(t); }, Math.max(0, (st.turnAt || Date.now()) + TURN_MS - Date.now()) + 300);
  }
}
function autoPlay(t) {
  let cur = t.st;
  const seat = cur.turn, s = cur.seats[seat];
  if (cur.status !== 'playing' || !s || s.bot) return;
  const tryA = (a) => { const r = E.apply(cur, { uid: s.uid }, a); if (r.ok) { cur = r.state; return true; } return false; };
  if (cur.phase === 'play' && cur.taken != null && cur.hands[seat].includes(cur.taken) && !cur.turnMelded) tryA({ type: 'return' });
  if (cur.phase === 'draw') tryA({ type: 'draw' });
  if (cur.status === 'playing' && cur.turn === seat && cur.phase === 'play') {
    const h = cur.hands[seat].slice().reverse();
    const bad = (id) => (E.info(id, cur).wild ? 2 : 0) + (E.isIslek(cur, id) ? 1 : 0);
    h.sort((a, b) => bad(a) - bad(b));
    for (const id of h) if (tryA({ type: 'discard', tile: id })) break;
  }
  if (cur === t.st) return;
  cur.log.push(`${s.name} süresi doldu, hamlesi otomatik yapıldı.`);
  cur.v = (t.st.v || 0) + 1;
  t.st = cur;
  broadcast(t);
}
function body(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } });
  });
}
const json = (res, o, code) => { res.writeHead(code || 200, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
const validUid = (u) => typeof u === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(u);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(HTML);
  }
  if (p === '/api/ping') { res.writeHead(204); return res.end(); }
  if (req.method === 'GET' && p === '/api/tables') {
    const list = [];
    for (const t of tables.values()) {
      if (t.st.status !== 'lobby') continue;
      const host = t.st.seats.find((s) => s && s.uid === t.st.host);
      list.push({ code: t.st.code, n: t.st.seats.filter(Boolean).length, host: host ? host.name : '' });
    }
    return json(res, list.slice(0, 30));
  }
  if (req.method === 'POST' && p === '/api/create') {
    const b = await body(req);
    if (!validUid(b.u)) return json(res, { ok: false, err: 'Geçersiz oyuncu' });
    if (tables.size > 500) return json(res, { ok: false, err: 'Sunucu dolu' });
    const code = newCode();
    let st = E.newTable(code, b.u);
    st = E.apply(st, { uid: b.u }, { type: 'sit', seat: 0, name: b.name }).state;
    tables.set(code, { st, clients: new Set(), botT: null, touched: Date.now() });
    return json(res, { ok: true, code });
  }
  if (req.method === 'POST' && p === '/api/act') {
    const b = await body(req);
    const t = tables.get(String(b.t || '').toUpperCase());
    if (!t) return json(res, { ok: false, err: 'Masa bulunamadı' });
    if (!validUid(b.u)) return json(res, { ok: false, err: 'Geçersiz oyuncu' });
    const r = E.apply(t.st, { uid: b.u, name: b.name }, b.a);
    if (!r.ok) return json(res, r);
    r.state.v = (t.st.v || 0) + 1;
    t.st = r.state; t.touched = Date.now();
    broadcast(t);
    return json(res, { ok: true });
  }
  if (req.method === 'GET' && p === '/api/events') {
    const code = String(url.searchParams.get('t') || '').toUpperCase();
    const uid = url.searchParams.get('u');
    const t = tables.get(code);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    if (!t || !validUid(uid)) { res.write('data: {"gone":true}\n\n'); return res.end(); }
    const c = { res, uid };
    t.clients.add(c); t.touched = Date.now();
    res.write('data: ' + JSON.stringify(viewFor(t, uid)) + '\n\n');
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000);
    req.on('close', () => { clearInterval(ping); t.clients.delete(c); });
    return;
  }
  res.writeHead(404); res.end('Yok');
});

// 6 saattir dokunulmayan masaları temizle
setInterval(() => {
  const now = Date.now();
  for (const [k, t] of tables) if (!t.clients.size && now - t.touched > 6 * 3600e3) { clearTimeout(t.botT); tables.delete(k); }
}, 10 * 60e3);

server.listen(PORT, () => console.log(`101 Okey sunucusu hazır: http://localhost:${PORT}`));
