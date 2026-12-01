(function (root) {
'use strict';
const COLORS = ['Kırmızı', 'Sarı', 'Mavi', 'Siyah'];
const OPEN_MIN = 101, PAIRS_MIN = 5, MAX_ROUNDS = 7, PENALTY = 101;
const clone = (o) => JSON.parse(JSON.stringify(o));
function info(id, st) {
if (id >= 104) return { id, c: st.okC, n: st.okN, fake: true, wild: false };
const c = Math.floor(id / 26), n = Math.floor((id % 26) / 2) + 1;
return { id, c, n, fake: false, wild: c === st.okC && n === st.okN };
}
function face(id) {
if (id >= 104) return { c: -1, n: 0, fake: true };
return { c: Math.floor(id / 26), n: Math.floor((id % 26) / 2) + 1, fake: false };
}
const tileValue = (id, st) => info(id, st).n;
function evalRun(ts) {
const L = ts.length, nor = ts.filter((t) => !t.wild), wild = ts.filter((t) => t.wild);
if (L < 3 || L > 13 || !nor.length) return null;
const c = nor[0].c;
if (nor.some((t) => t.c !== c)) return null;
const nums = nor.map((t) => t.n);
if (new Set(nums).size !== nums.length) return null;
let best = null;
for (let s = 1; s + L - 1 <= 14; s++) {
const e = s + L - 1, pos = {};
let ok = true;
for (const t of nor) {
const p = t.n === 1 && s > 1 ? 14 : t.n;
if (p < s || p > e || pos[p]) { ok = false; break; }
pos[p] = t;
}
if (!ok) continue;
let pts = 0;
for (let p = s; p <= e; p++) pts += p === 14 ? 1 : p;
if (!best || pts > best.pts) {
const w = wild.slice(), order = [];
for (let p = s; p <= e; p++) order.push(pos[p] ? pos[p].id : w.shift().id);
best = { k: 'run', pts, order };
}
}
return best;
}
function evalSet(ts) {
const L = ts.length, nor = ts.filter((t) => !t.wild), wild = ts.filter((t) => t.wild);
if (L < 3 || L > 4 || !nor.length) return null;
const n = nor[0].n;
if (nor.some((t) => t.n !== n)) return null;
if (new Set(nor.map((t) => t.c)).size !== nor.length) return null;
const order = nor.slice().sort((a, b) => a.c - b.c).map((t) => t.id).concat(wild.map((t) => t.id));
return { k: 'set', pts: n * L, order };
}
function validateMeld(ids, st, kind) {
if (new Set(ids).size !== ids.length) return null;
const ts = ids.map((id) => info(id, st));
const r = kind === 'set' ? null : evalRun(ts);
const s = kind === 'run' ? null : evalSet(ts);
if (r && s) return r.pts >= s.pts ? r : s;
return r || s;
}
function isTwin(id, st) {
if (id >= 104 || st.indicator == null || id === st.indicator) return false;
const f = face(id), g = face(st.indicator);
return f.c === g.c && f.n === g.n;
}
function validPair(ids, st) {
if (ids.length !== 2 || ids[0] === ids[1]) return null;
const a = info(ids[0], st), b = info(ids[1], st);
const ta = isTwin(ids[0], st), tb = isTwin(ids[1], st);
if (a.wild || b.wild || ta || tb || (a.c === b.c && a.n === b.n)) {
const n = a.wild || ta ? b.n : a.n;
return { k: 'pair', pts: n * 2, order: ids.slice() };
}
return null;
}
function partition(ids, st, limit) {
limit = limit || 15000;
const by = {}, wilds = [];
for (const id of ids) {
const t = info(id, st);
if (t.wild) wilds.push(id);
else (by[t.c * 14 + t.n] = by[t.c * 14 + t.n] || []).push(id);
}
const W = wilds.length, cands = [];
const has = (k) => by[k] && by[k].length;
for (let c = 0; c < 4; c++) {
for (let s = 1; s <= 12; s++) {
for (let e = s + 2; e <= (s === 1 ? 13 : 14); e++) {
const keys = []; let miss = 0, pts = 0;
for (let p = s; p <= e; p++) {
const n = p === 14 ? 1 : p;
pts += n;
if (has(c * 14 + n)) keys.push(c * 14 + n); else miss++;
}
if (miss <= W && keys.length) cands.push({ keys, w: miss, pts });
}
}
}
for (let n = 1; n <= 13; n++) {
const pc = [0, 1, 2, 3].filter((c) => has(c * 14 + n));
for (let m = 1; m < 1 << pc.length; m++) {
const keys = pc.filter((_, i) => m & (1 << i)).map((c) => c * 14 + n);
for (let w = 0; w <= Math.min(W, 2); w++) {
const L = keys.length + w;
if (L >= 3 && L <= 4) cands.push({ keys, w, pts: n * L });
}
}
}
cands.sort((a, b) => b.pts - a.pts || a.w - b.w);
const avail = {};
let rem = W * 13;
for (const k in by) { avail[k] = by[k].length; rem += (k % 14) * by[k].length; }
let wl = W, best = { pts: 0, sel: [] }, nodes = 0;
const sel = [];
(function dfs(i, cur, remv) {
if (cur > best.pts) best = { pts: cur, sel: sel.slice() };
if (++nodes > limit || cur + remv <= best.pts) return;
for (let j = i; j < cands.length; j++) {
const cd = cands[j];
if (cd.w > wl) continue;
let ok = true;
const need = {};
for (const k of cd.keys) { need[k] = (need[k] || 0) + 1; if (!(avail[k] >= need[k])) { ok = false; break; } }
if (!ok) continue;
let used = cd.w * 13;
for (const k of cd.keys) { avail[k]--; used += k % 14; }
wl -= cd.w; sel.push(cd);
dfs(j, cur + cd.pts, remv - used);
sel.pop(); wl += cd.w;
for (const k of cd.keys) avail[k]++;
if (nodes > limit) return;
}
})(0, 0, rem);
const pools = {};
for (const k in by) pools[k] = by[k].slice();
const wp = wilds.slice(), melds = [];
let pts = 0;
for (const cd of best.sel) {
const m = cd.keys.map((k) => pools[k].pop());
for (let i = 0; i < cd.w; i++) m.push(wp.pop());
const v = validateMeld(m, st);
if (v) { melds.push(v.order); pts += v.pts; }
}
return { pts, melds };
}
function findPairs(ids, st) {
const by = {}, wilds = [], pairs = [], singles = [];
for (const id of ids) {
const t = info(id, st);
if (t.wild || isTwin(id, st)) wilds.push(id); else (by[t.c * 14 + t.n] = by[t.c * 14 + t.n] || []).push(id);
}
for (const k in by) {
const a = by[k];
while (a.length >= 2) pairs.push([a.pop(), a.pop()]);
if (a.length) singles.push(a[0]);
}
singles.sort((a, b) => tileValue(b, st) - tileValue(a, st));
while (wilds.length && singles.length) pairs.push([singles.shift(), wilds.pop()]);
if (wilds.length === 2) pairs.push([wilds.pop(), wilds.pop()]);
return pairs;
}
function newTable(code, hostUid) {
return {
code, host: hostUid, status: 'lobby', seats: [null, null, null, null],
round: 0, dealer: 0, scores: [0, 0, 0, 0], log: [], v: 0, updated: Date.now(),
hands: [[], [], [], []], pile: [], discards: [[], [], [], []], melds: [],
opened: [0, 0, 0, 0], openPts: [0, 0, 0, 0], indicator: null, okC: 0, okN: 1,
turn: 0, phase: 'draw', taken: null, turnMelded: false, result: null,
maxRounds: MAX_ROUNDS, pen: [0, 0, 0, 0], discN: [0, 0, 0, 0], history: [], over: false, turnAt: 0, chat: [],
};
}
function shuffle(a) {
for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
return a;
}
function deal(st) {
const tiles = shuffle(Array.from({ length: 106 }, (_, i) => i));
const ii = tiles.findIndex((t) => t < 104);
const ind = tiles.splice(ii, 1)[0];
const f = face(ind);
st.indicator = ind; st.okC = f.c; st.okN = (f.n % 13) + 1;
st.hands = [[], [], [], []];
const start = st.dealer;
for (let i = 0; i < 4; i++) {
const s = (start + i) % 4;
st.hands[s] = tiles.splice(0, s === start ? 22 : 21);
}
st.pile = tiles;
st.discards = [[], [], [], []]; st.melds = [];
st.opened = [0, 0, 0, 0]; st.openPts = [0, 0, 0, 0];
st.turn = start; st.phase = 'play'; st.taken = null; st.turnMelded = false;
st.pen = [0, 0, 0, 0]; st.discN = [0, 0, 0, 0];
st.status = 'playing'; st.round++; st.result = null; st.turnAt = Date.now();
addLog(st, `${st.round}/${st.maxRounds}. el başladı. ${nm(st, start)} 22 taşla başlıyor.`);
}
const nm = (st, i) => (st.seats[i] && st.seats[i].name) || `Oyuncu ${i + 1}`;
function addLog(st, m) { st.log.push(m); if (st.log.length > 25) st.log.splice(0, st.log.length - 25); }
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Oyuncu';
function endRound(st, w, okeyFinish) {
const pts = [0, 0, 0, 0];
for (let i = 0; i < 4; i++) {
if (i === w) { pts[i] = -101; continue; }
if (!st.opened[i]) { pts[i] = 202; continue; }
let s = st.hands[i].reduce((a, id) => a + tileValue(id, st), 0);
if (st.opened[i] === 'p') s *= 2;
pts[i] = s;
}
if (okeyFinish) for (let i = 0; i < 4; i++) if (i !== w) pts[i] *= 2;
const base = pts.slice();
for (let i = 0; i < 4; i++) { pts[i] += st.pen[i]; st.scores[i] += pts[i]; }
st.history.push(pts.slice());
st.result = { winner: w, pts, base, pen: st.pen.slice(), okeyFinish: !!okeyFinish, hands: clone(st.hands) };
st.status = 'roundEnd';
st.over = st.round >= st.maxRounds;
addLog(st, w >= 0 ? `${nm(st, w)} eli ${okeyFinish ? 'okey atarak ' : ''}bitirdi!` : 'Ortadaki taşlar bitti, el kimse bitirmeden kapandı.');
if (st.over) {
const min = Math.min(...st.scores);
addLog(st, `Parti bitti! Kazanan: ${st.scores.map((x, i) => (x === min ? nm(st, i) : null)).filter(Boolean).join(', ')}`);
}
}
function isIslek(st, t) {
return st.melds.some((m) => m.k !== 'pair' && validateMeld(m.t.concat([t]), st, m.k));
}
function inHand(hand, ids) {
if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) return false;
return ids.every((id) => hand.includes(id));
}
const removeFrom = (hand, ids) => { for (const id of ids) hand.splice(hand.indexOf(id), 1); };
function apply(st0, actor, a) {
const st = clone(st0);
const fail = (err) => ({ ok: false, err });
const done = () => { st.updated = Date.now(); return { ok: true, state: st }; };
if (!a || typeof a.type !== 'string') return fail('Geçersiz hamle');
const me = st.seats.findIndex((s) => s && s.uid === actor.uid);
const isHost = actor.uid === st.host;
switch (a.type) {
case 'sit': {
if (st.status !== 'lobby') return fail('Oyun başladı');
const i = a.seat | 0;
if (i < 0 || i > 3 || st.seats[i]) return fail('Bu koltuk dolu');
if (me >= 0) st.seats[me] = null;
st.seats[i] = { uid: actor.uid, name: cleanName(a.name || actor.name), bot: false };
return done();
}
case 'stand':
if (st.status !== 'lobby' || me < 0) return fail('Kalkamazsın');
st.seats[me] = null; return done();
case 'bot': {
if (!isHost) return fail('Sadece masa sahibi');
const i = a.seat | 0;
if (st.status !== 'lobby' || i < 0 || i > 3 || st.seats[i]) return fail('Koltuk dolu');
st.seats[i] = { uid: 'bot-' + i + '-' + Math.random().toString(36).slice(2, 8), name: 'Bot ' + ['Ayşe', 'Mehmet', 'Zeynep', 'Ali'][i], bot: true };
return done();
}
case 'kick': {
if (!isHost) return fail('Sadece masa sahibi');
const i = a.seat | 0, s = st.seats[i];
if (!s || s.uid === st.host) return fail('Çıkarılamaz');
if (st.status === 'lobby') st.seats[i] = null;
else { st.seats[i] = { uid: 'bot-' + i + '-' + Math.random().toString(36).slice(2, 8), name: s.name + ' (bot)', bot: true }; addLog(st, `${s.name} yerine bot oynuyor.`); }
return done();
}
case 'start':
if (!isHost) return fail('Sadece masa sahibi başlatabilir');
if (st.status !== 'lobby') return fail('Oyun zaten başladı');
if (st.seats.some((s) => !s)) return fail('4 koltuk da dolu olmalı (boşlara bot ekleyebilirsin)');
st.dealer = Math.floor(Math.random() * 4);
deal(st); return done();
case 'next':
if (!isHost) return fail('Sadece masa sahibi');
if (st.status !== 'roundEnd') return fail('El bitmedi');
if (st.over) { st.round = 0; st.scores = [0, 0, 0, 0]; st.history = []; st.over = false; }
st.dealer = (st.dealer + 1) % 4; deal(st); return done();
case 'chat': {
const i = a.i | 0;
if (me < 0 || i < 0 || i >= 16) return fail('Mesaj gönderilemedi');
st.chat = (st.chat || []).filter((c) => Date.now() - c.at < 60000);
const last = st.chat.filter((c) => c.s === me).pop();
if (last && Date.now() - last.at < 1500) return fail('Biraz yavaş :)');
st.chat.push({ s: me, i, at: Date.now() });
if (st.chat.length > 12) st.chat.splice(0, st.chat.length - 12);
return done();
}
case 'reset':
if (!isHost) return fail('Sadece masa sahibi');
{ const keep = st.seats, host = st.host, code = st.code;
const n = newTable(code, host); n.seats = keep; n.log = ['Skorlar sıfırlandı.'];
return { ok: true, state: n }; }
}
if (st.status !== 'playing') return fail('Oyun şu an oynanmıyor');
if (me !== st.turn) return fail('Sıra sende değil');
const hand = st.hands[me];
const left = (me + 3) % 4;
switch (a.type) {
case 'draw':
if (st.phase !== 'draw') return fail('Zaten taş çektin');
if (!st.pile.length) return fail('Ortada taş kalmadı');
hand.push(st.pile.pop()); st.phase = 'play';
return done();
case 'take': {
if (st.phase !== 'draw') return fail('Zaten taş çektin');
const d = st.discards[left];
if (!d.length) return fail('Yerde taş yok');
const t = d.pop(); hand.push(t); st.taken = t; st.phase = 'play';
addLog(st, `${nm(st, me)} yerden taş aldı.`);
return done();
}
case 'return':
if (st.phase !== 'play' || st.taken == null || !hand.includes(st.taken) || st.turnMelded) return fail('Geri koyamazsın');
removeFrom(hand, [st.taken]); st.discards[left].push(st.taken); st.taken = null; st.phase = 'draw';
return done();
case 'open': {
if (st.phase !== 'play') return fail('Önce taş çek');
if (st.opened[me]) return fail('Zaten açtın');
const ms = a.melds;
if (!Array.isArray(ms) || !ms.length) return fail('Per yok');
const all = [].concat(...ms);
if (!inHand(hand, all)) return fail('Taşlar elinde değil');
if (hand.length - all.length < 1) return fail('Atmak için en az bir taş kalmalı');
const vs = [];
if (a.pairs) {
for (const m of ms) { const v = validPair(m, st); if (!v) return fail('Geçersiz çift'); vs.push(v); }
if (vs.length < PAIRS_MIN) return fail(`Çiftten açmak için en az ${PAIRS_MIN} çift gerekir`);
} else {
for (const m of ms) { const v = validateMeld(m, st); if (!v) return fail('Geçersiz per var'); vs.push(v); }
const sum = vs.reduce((x, v) => x + v.pts, 0);
if (sum < OPEN_MIN) return fail(`Toplam ${sum} — açmak için en az ${OPEN_MIN} gerekir`);
}
removeFrom(hand, all);
for (const v of vs) st.melds.push({ o: me, k: v.k, t: v.order });
st.opened[me] = a.pairs ? 'p' : 's';
st.openPts[me] = a.pairs ? vs.length : vs.reduce((x, v) => x + v.pts, 0);
st.turnMelded = true;
addLog(st, `${nm(st, me)} elini açtı (${a.pairs ? vs.length + ' çift' : st.openPts[me] + ' puan'}).`);
if (st.taken != null && all.includes(st.taken)) {
const p = tileValue(st.taken, st) * (a.pairs ? 20 : 10);
st.pen[left] += p;
addLog(st, `${nm(st, me)}, ${nm(st, left)} adlı oyuncunun attığı taşla açtı → ${nm(st, left)} +${p} ceza.`);
}
return done();
}
case 'meld': {
if (st.phase !== 'play') return fail('Önce taş çek');
if (!st.opened[me]) return fail('Önce elini açmalısın');
const ids = a.tiles;
if (!inHand(hand, ids)) return fail('Taşlar elinde değil');
if (hand.length - ids.length < 1) return fail('Atmak için en az bir taş kalmalı');
const v = st.opened[me] === 'p' ? validPair(ids, st) : validateMeld(ids, st);
if (!v) return fail(st.opened[me] === 'p' ? 'Çiftten açan sadece çift indirebilir' : 'Geçersiz per');
removeFrom(hand, ids);
st.melds.push({ o: me, k: v.k, t: v.order }); st.turnMelded = true;
return done();
}
case 'add': {
if (st.phase !== 'play') return fail('Önce taş çek');
if (!st.opened[me]) return fail('İşlemek için önce elini açmalısın');
const m = st.melds[a.meld | 0];
if (!m) return fail('Per bulunamadı');
if (m.k === 'pair') return fail('Çiftlere taş işlenmez');
const ids = a.tiles;
if (!inHand(hand, ids)) return fail('Taşlar elinde değil');
if (hand.length - ids.length < 1) return fail('Atmak için en az bir taş kalmalı');
const v = validateMeld(m.t.concat(ids), st, m.k);
if (!v) return fail('Bu taş(lar) bu pere işlenmez');
removeFrom(hand, ids); m.t = v.order; st.turnMelded = true;
return done();
}
case 'discard': {
if (st.phase !== 'play') return fail('Önce taş çek');
const t = a.tile;
if (!hand.includes(t)) return fail('Taş elinde değil');
if (st.taken != null && (t === st.taken || hand.includes(st.taken)))
return fail('Yerden aldığın taşı bu el kullanmalısın (ya da geri koy)');
if (hand.length === 1 && !st.opened[me]) return fail('Açmadan bitiremezsin');
const finishing = hand.length === 1;
if (!finishing && info(t, st).wild) {
st.pen[me] += PENALTY;
addLog(st, `${nm(st, me)} okey attı (+${PENALTY} ceza).`);
} else if (!finishing && isIslek(st, t)) {
st.pen[me] += PENALTY;
addLog(st, `${nm(st, me)} işlek taş attı (+${PENALTY} ceza).`);
}
removeFrom(hand, [t]); st.discards[me].push(t); st.discN[me]++;
if (!hand.length) { endRound(st, me, info(t, st).wild); return done(); }
st.turn = (me + 1) % 4; st.phase = 'draw'; st.taken = null; st.turnMelded = false; st.turnAt = Date.now();
if (!st.pile.length) endRound(st, -1);
return done();
}
}
return fail('Bilinmeyen hamle');
}
function view(st, uid) {
const v = clone(st);
const me = st.seats.findIndex((s) => s && s.uid === uid);
v.me = me; v.isHost = st.host === uid;
v.pileN = st.pile.length; delete v.pile;
v.hands = st.hands.map((h, i) => (i === me ? h : h.length));
v.seats = st.seats.map((s) => (s ? { name: s.name, bot: s.bot, you: s.uid === uid, host: s.uid === st.host } : null));
delete v.host;
return v;
}
function botDiscard(st, seat) {
const hand = st.hands[seat];
const ts = hand.map((id) => info(id, st));
const used = new Set();
if (!st.opened[seat]) for (const m of partition(hand, st, 4000).melds) m.forEach((id) => used.add(id));
let pool = ts.filter((t) => !t.wild && !used.has(t.id) && t.id !== st.taken);
if (!pool.length) pool = ts.filter((t) => !t.wild && t.id !== st.taken);
if (!pool.length) pool = ts.filter((t) => t.id !== st.taken);
let best = null, bs = 1e9;
for (const t of pool) {
let s = 0;
for (const u of ts) {
if (u.id === t.id) continue;
if (u.wild) continue;
const d = Math.abs(u.n - t.n);
if (u.c === t.c && d === 1) s += 3; else if (u.c === t.c && d === 2) s += 1;
if (u.c !== t.c && d === 0) s += 2;
if (u.c === t.c && d === 0) s += 1;
}
s -= t.n / 20;
if (isIslek(st, t.id)) s += 1000; // işlek taşı atma
if (s < bs) { bs = s; best = t.id; }
}
return best;
}
function botStep(st, seat) {
const hand = st.hands[seat];
if (st.phase === 'draw') return { type: 'draw' };
if (!st.opened[seat]) {
const p = partition(hand, st);
const used = p.melds.reduce((a, m) => a + m.length, 0);
if (p.pts >= OPEN_MIN && hand.length - used >= 1) return { type: 'open', melds: p.melds };
const pr = findPairs(hand, st);
if (pr.length >= PAIRS_MIN && hand.length - pr.length * 2 >= 1) return { type: 'open', pairs: true, melds: pr };
} else {
if (st.opened[seat] === 's') {
const p = partition(hand, st, 5000);
for (const m of p.melds) if (hand.length - m.length >= 1) return { type: 'meld', tiles: m };
} else {
const pr = findPairs(hand, st).filter((p) => !p.every((id) => info(id, st).wild));
if (pr.length && hand.length - 2 >= 1) return { type: 'meld', tiles: pr[0] };
}
if (hand.length > 1) {
const order = hand.slice().sort((a, b) => (info(a, st).wild ? 1 : 0) - (info(b, st).wild ? 1 : 0));
for (const id of order) {
if (info(id, st).wild && hand.length > 2) continue;
for (let mi = 0; mi < st.melds.length; mi++) {
const m = st.melds[mi];
if (m.k === 'pair') continue;
if (validateMeld(m.t.concat([id]), st, m.k)) return { type: 'add', meld: mi, tiles: [id] };
}
}
}
}
return { type: 'discard', tile: botDiscard(st, seat) };
}
function botTurn(st) {
if (st.status !== 'playing') return null;
const seat = st.turn, s = st.seats[seat];
if (!s || !s.bot) return null;
let cur = st;
for (let i = 0; i < 40; i++) {
if (cur.status !== 'playing' || cur.turn !== seat) break;
const a = botStep(cur, seat);
const r = apply(cur, { uid: s.uid }, a);
if (!r.ok) {
const h = cur.hands[seat];
const alt = cur.phase === 'draw' ? { type: 'draw' } : { type: 'discard', tile: h.find((id) => id !== cur.taken) };
const r2 = apply(cur, { uid: s.uid }, alt);
if (!r2.ok) break;
cur = r2.state; continue;
}
cur = r.state;
}
return cur === st ? null : cur;
}
const api = { isTwin, COLORS, OPEN_MIN, PAIRS_MIN, MAX_ROUNDS, PENALTY, isIslek, info, face, tileValue, validateMeld, validPair, partition, findPairs,
newTable, apply, view, botStep, botTurn, clone, cleanName };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Okey = api;
})(typeof window !== 'undefined' ? window : globalThis);
