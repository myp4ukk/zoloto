// Правило «снятие Франкфурта, 10:00–11:00 по Киеву, тейк 1 к 2». Перенос peresech.py, otbor.py, kas.py и ses.py
// из /mnt/project-files/research/ger40-test без изменений: сверка сделок в /mnt/project-files/recorder/ger/verify.txt.
// Бары: { m: минута по часам Берлина (стенное время от 1970), o, h, l, c, w: длина бара в минутах }
export const RULE = { win: 600, tol: .1, buf: 3, k: 2, cost: 2 };
const lb = (a, x) => { let i = 0, j = a.length; while (i < j) { const m = i + j >> 1; a[m].m < x ? i = m + 1 : j = m; } return i; };
const mx = (a, i, j) => { let v = -Infinity; for (; i < j; i++) if (a[i].h > v) v = a[i].h; return v; }, mn = (a, i, j) => { let v = Infinity; for (; i < j; i++) if (a[i].l < v) v = a[i].l; return v; };
const cov = (a, i, j) => { let v = 0; for (; i < j; i++) v += a[i].w || 1; return v; };
// свечи старшего таймфрейма: s и e это номера первого и следующего за последним минутных баров
export function agg(a, m, from = 0) {
  const o = []; let x = null;
  for (let i = from; i < a.length; i++) { const b = a[i], k = Math.floor(b.m / m); if (!x || x.k !== k) { x = { k, s: i, h: b.h, l: b.l }; o.push(x); } x.e = i + 1; x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; }
  return o;
}
// снятие или касание края Франкфурта, затем закрытие обратно либо слом фрактала 1+1. Первый сигнал дня
export function signal(a, d, B5) {
  const D = d * 1440, A = lb(a, D + 480), b = lb(a, D + 540), c = lb(a, D + RULE.win), N = a.length;
  if (b - A < 48) return null;
  const hi = mx(a, A, b), lo = mn(a, A, b), z = RULE.tol * (hi - lo), W = 24, at = (x) => { let i = 0; while (i < B5.length && B5[i].s < x) i++; return i; };
  const qf = at(A), q0 = at(b), qe = at(c); let best = null;
  for (const s of [1, -1]) {
    const hh = (q) => s > 0 ? B5[q].h : -B5[q].l, ll = (q) => s > 0 ? B5[q].l : -B5[q].h, cc = (q) => s * B5[q].c, lv = s > 0 ? hi : -lo;
    let X = null, fl = NaN, t0 = 0;
    for (let q = qf + 3; q < Math.min(qe + W + 2, B5.length); q++) {
      if (Math.floor(a[B5[q].s].m / 1440) !== d) break;
      if (q >= q0) {
        if (X === null) { if (q >= qe) break; if (hh(q) >= lv - z) { X = hh(q); t0 = q; } } else if (hh(q) > X) { X = hh(q); t0 = q; } else if (q - t0 > W) X = null;
        if (X !== null) {
          const back = X > lv && cc(q) < lv, br = cc(q) < fl && cc(q - 1) >= fl;
          if (back || br) { const e = B5[q].e; if (e < N && a[e].m - a[e - 1].m <= 5 && (!best || e < best.i)) best = { i: e, side: -s, X: s * Math.max(X, lv), how: back ? "возврат" : "слом" }; break; }
        }
      }
      const m = q - 1; if (ll(m) < ll(m - 1) && ll(m) < ll(m + 1)) fl = ll(m);
    }
  }
  return best && a[best.i].m - D <= RULE.win ? { ...best, hi, lo } : null;
}
// все сигналы окна по порядку: для правила «ждать весь час» (перенос zhdat.py без изменений)
export function signals(a, d, B5) {
  const D = d * 1440, A = lb(a, D + 480), b = lb(a, D + 540), c = lb(a, D + RULE.win), N = a.length, R = [];
  if (b - A < 48) return R;
  const hi = mx(a, A, b), lo = mn(a, A, b), z = RULE.tol * (hi - lo), at = (x) => { let i = 0; while (i < B5.length && B5[i].s < x) i++; return i; }, qf = at(A), q0 = at(b), qe = at(c);
  for (const s of [1, -1]) {
    const hh = (q) => s > 0 ? B5[q].h : -B5[q].l, ll = (q) => s > 0 ? B5[q].l : -B5[q].h, cc = (q) => s * B5[q].c, lv = s > 0 ? hi : -lo;
    let X = null, fl = NaN;
    for (let q = qf + 3; q < qe; q++) {
      if (q >= q0) {
        if (X === null) { if (hh(q) >= lv - z) X = hh(q); } else if (hh(q) > X) X = hh(q);
        if (X !== null) {
          const back = X > lv && cc(q) < lv && (hh(q) > lv || cc(q - 1) >= lv), br = cc(q) < fl && cc(q - 1) >= fl, e = B5[q].e;
          if ((back || br) && e < N && a[e].m - a[e - 1].m <= 5 && a[e].m - D <= RULE.win) R.push({ i: e, side: -s, X: s * Math.max(X, lv), how: back ? "возврат" : "слом", hi, lo });
        }
      }
      const m = q - 1; if (ll(m) < ll(m - 1) && ll(m) < ll(m + 1)) fl = ll(m);
    }
  }
  return R.sort((p, q) => p.i - q.i || p.side - q.side);
}
// рядом с местом снятия есть FVG H1/H4 или важный уровень
export function near(a, d, S) {
  const D = d * 1440, A = lb(a, D + 480), b = lb(a, D + 540), w = S.hi - S.lo, e = S.side > 0 ? S.lo : S.hi, x = S.side > 0 ? mn(a, b, S.i) : mx(a, b, S.i), z0 = Math.min(e, x) - .1 * w, z1 = Math.max(e, x) + .1 * w;
  const days = []; for (let i = 0; i < a.length;) { const q = Math.floor(a[i].m / 1440); let j = lb(a, (q + 1) * 1440); if (j <= i) j = i + 1; if (cov(a, i, j) >= 300) days.push({ d: q, s: i, e: j, w: Math.floor((q + 3) / 7) }); i = j; }
  let k = days.findIndex((q) => q.d >= d); if (k < 0) k = days.length; const v = {}, cur = Math.floor((d + 3) / 7);
  if (k) { const p = days[k - 1]; v.PDH = mx(a, p.s, p.e); v.PDL = mn(a, p.s, p.e); }
  const P = days.filter((q) => q.w === cur - 1); if (P.length) { v.PWH = Math.max(...P.map((q) => mx(a, q.s, q.e))); v.PWL = Math.min(...P.map((q) => mn(a, q.s, q.e))); }
  const n0 = lb(a, D), night = cov(a, n0, A) >= 240; if (night) { v.AH = mx(a, n0, A); v.AL = mn(a, n0, A); v.DO = a[n0].o; }
  const f = days.find((q) => q.w === cur) || { s: n0, d }; if (f.d !== d || night) v.WO = a[f.s].o;
  const names = Object.keys(v).filter((n) => v[n] >= z0 && v[n] <= z1), t = D + 540, since = days.length ? days[Math.max(0, k - 20)].d * 1440 : 0, g = [];
  for (const m of [60, 240]) {
    const B = agg(a, m);
    for (let q = 2; q < B.length; q++) {
      const rdy = (B[q].k + 1) * m; if (rdy > t) break; if (rdy < since) continue;
      const l = S.side > 0 ? B[q - 2].h : B[q].h, h = S.side > 0 ? B[q].l : B[q - 2].l;
      if (!(h > l) || h - l < .1 * w || l > z1 || h < z0) continue;
      let ok = true; for (let i = B[q].e; i < a.length && a[i].m < t; i++) if (S.side > 0 ? a[i].l <= l : a[i].h >= h) { ok = false; break; }
      if (ok) g.push({ tf: m === 60 ? "1ч" : "4ч", lo: l, hi: h });
    }
  }
  return { names, fvg: g };
}
// средний размах 288 последних закрытых свечей M5: стоп не меньше его половины
export function unit(B5, i) { const z = B5.filter((x) => x.e <= i).slice(-288); return z.length < 288 ? NaN : z.reduce((s, x) => s + x.h - x.l, 0) / 288; }
export function finish(a, t) {
  const st = t.entry - t.side * t.risk, k = t.k || RULE.k, tp = t.entry + t.side * t.risk * k, i0 = lb(a, t.m), end = t.m + 1440 + ((Math.floor(t.m / 1440) + 3) % 7 === 4 ? 2880 : 0); let j = i0;
  const net = (g) => g - RULE.cost / t.risk;
  for (; j < a.length && a[j].m < end; j++) {
    const b = a[j];
    if (t.side > 0 ? b.l <= st : b.h >= st) { const x = j > i0 ? (t.side > 0 ? Math.min(st, b.o) : Math.max(st, b.o)) : st; return { r: net(t.side * (x - t.entry) / t.risk), why: "стоп", m: b.m, price: x }; }
    if (!(t.lim && j === i0) && (t.side > 0 ? b.h >= tp : b.l <= tp)) return { r: net(k), why: "тейк", m: b.m, price: tp };
  }
  if (j < a.length || t.over) { const b = a[Math.max(j - 1, i0)]; return { r: net(t.side * (b.c - t.entry) / t.risk), why: "сутки", m: b.m, price: b.c }; }
  return null;
}
// сделка дня d или null; skip: почему сигнал не стал сделкой
function make(a, d, B5, S) {
  const F = near(a, d, S), entry = a[S.i].o, u = unit(B5, S.i), room = S.side * (entry - S.X) + RULE.buf, t = { m: a[S.i].m, side: S.side, entry, X: S.X, how: S.how, risk: Math.max(room, .5 * u), names: F.names, fvg: F.fvg, hi: S.hi, lo: S.lo };
  t.ok = F.names.length + F.fvg.length > 0;
  if (!(u > 0) || room <= 0) t.skip = "нет места для стопа"; else if (!t.ok) t.skip = "рядом нет FVG и важного уровня";
  return t;
}
const m5 = (a, d) => agg(a, 5, lb(a, d * 1440 - 14 * 1440));
export function trade(a, d) { const B5 = m5(a, d), S = signal(a, d, B5); return S ? make(a, d, B5, S) : null; }
// первый сигнал окна, прошедший отбор; если таких нет, последний из отсеянных с пометкой none
export function tradeWait(a, d) {
  const B5 = m5(a, d); let last = null;
  for (const S of signals(a, d, B5)) { const t = make(a, d, B5, S); if (t.ok) return t; last = t; }
  return last && { ...last, none: true, skip: "за час подходящего входа не было" };
}
// Часовая АМД, тейк 1 к 3 (перенос amd.py и do1115.py без изменений). Накопление: 8 часовых свечей 02:00–10:00 по Киеву,
// ширина не больше 0,75 обычной. Манипуляция: свеча 10:00–11:00 выходит за одну сторону и закрывается обратно, вход сразу в 11:00.
export const AMD = { nb: 8, narrow: .75, look: 460, min: 115, k: 3 };
export function tradeAmd(a, d) {
  const D = d * 1440, H = agg(a, 60), h0 = (D + 540) / 60, q = H.findIndex((x) => x.k === h0), nb = AMD.nb;
  if (q < nb || H[q].e >= a.length) return null;
  const w = H.map((_, i) => { if (i < nb - 1 || H[i].k - H[i - nb + 1].k !== nb - 1) return NaN; const z = H.slice(i - nb + 1, i + 1); return Math.max(...z.map((x) => x.h)) - Math.min(...z.map((x) => x.l)); });
  const k = q - 1, i = H[q].e, b = H[q], z = H.slice(q - nb, q), hi = Math.max(...z.map((x) => x.h)), lo = Math.min(...z.map((x) => x.l));
  const t = { m: a[i].m, side: 0, entry: a[i].o, how: "АМД", risk: 0, k: AMD.k, names: [], fvg: [], hi, lo }, no = (skip) => ({ ...t, skip });
  if (!(w[k] >= 0) || h0 - H[k].k !== 1 || a[i].m - a[i - 1].m > 5 || a[i].m - D > 615) return no("не хватает цен");
  const v = w.slice(Math.max(0, k - AMD.look + 1), k + 1).filter((x) => x === x).sort((x, y) => x - y), n = v.length;
  if (n < AMD.min) return no("не хватает цен");
  if (!(w[k] <= AMD.narrow * (v[(n - 1) >> 1] + v[n >> 1]) / 2)) return no("ночью не было узкого накопления");
  const up = b.h > hi, dn = b.l < lo;
  if (up && dn) return no("цена вышла в обе стороны"); if (!up && !dn) return no("цена не вышла из накопления");
  t.side = up ? -1 : 1; t.X = up ? b.h : b.l;
  if ((up ? b.h - hi : lo - b.l) > w[k]) return no("цена ушла слишком далеко"); if (b.c < lo || b.c > hi) return no("свеча не закрылась обратно");
  const u = unit(m5(a, d), i), room = t.side * (t.entry - t.X) + RULE.buf; t.risk = Math.max(room, .5 * u);
  return u > 0 && room > 0 ? t : no("нет места для стопа");
}
// Пробой вчерашней зоны объёма, 10:00–11:00 по Киеву, тейк 1 к 2 (перенос obem.py, описание в zona1011-pravilo.md, без изменений).
// Зона: оборот 40 акций DAX на Xetra по часам, поровну по пятиминуткам и ступеням в 10 пунктов; самая крупная ступень и соседние от 70%.
export const ZONE = { row: 10, near: .7, h9: .16, age: 5 };
export function zoneOf(a, d, hours) {
  const v = Object.entries(hours).map(([h, x]) => [+h, x]).filter(([h, x]) => h >= 600 && h <= 1020 && x > 0); if (v.length < 4) return null;
  v.push([540, ZONE.h9 * v.reduce((s, x) => s + x[1], 0)]);
  const D = d * 1440, B = agg(a.slice(lb(a, D + 540), lb(a, D + 1050)), 5), P = new Map(); if (B.length < 20) return null;
  const by = new Map(); for (const b of B) { const h = Math.floor((b.k * 5 - D) / 60) * 60; by.has(h) || by.set(h, []); by.get(h).push(b); }
  const vol = new Map(v);
  for (const b of B) {
    const h = Math.floor((b.k * 5 - D) / 60) * 60, x = (vol.get(h) || 0) / by.get(h).length; if (!x) continue;
    const r0 = Math.floor(b.l / ZONE.row), r1 = Math.floor(b.h / ZONE.row); for (let r = r0; r <= r1; r++) P.set(r, (P.get(r) || 0) + x / (r1 - r0 + 1));
  }
  let k = null; for (const [r, x] of P) if (k === null || x > P.get(k)) k = r; if (k === null) return null;
  const t = P.get(k) * ZONE.near; let lo = k, hi = k; while ((P.get(lo - 1) || 0) >= t) lo--; while ((P.get(hi + 1) || 0) >= t) hi++;
  return { lo: lo * ZONE.row, hi: (hi + 1) * ZONE.row, mid: (k + .5) * ZONE.row };
}
// сделки дня: первый пробой каждой стороны; free: минута, до которой открыта прошлая сделка. why: почему сделок нет
export function tradesZone(a, d, z, free = 0) {
  const D = d * 1440, B5 = m5(a, d), out = [], seen = new Set(); let why = "пробоя зоны не было";
  for (let q = 1; q < B5.length; q++) {
    const b = B5[q], p = B5[q - 1], t = b.k * 5 + 5 - D; if (t < 540 || t > 600) continue;
    if (b.e >= a.length || a[b.e].m - a[b.e - 1].m > 5 || b.k - p.k > 1) continue;
    for (const s of [1, -1]) {
      if (seen.has(s) || !(s > 0 ? b.c > z.hi && p.c <= z.hi : b.c < z.lo && p.c >= z.lo)) continue; seen.add(s);
      const m = a[b.e].m, entry = a[b.e].o, X = s > 0 ? z.lo : z.hi, u = unit(B5, b.e), room = s * (entry - X) + RULE.buf;
      if (m < free) { why = "прошлая сделка ещё открыта"; continue; } if (!(u > 0) || room <= 0) { why = "нет места для стопа"; continue; }
      const T = { m, side: s, entry, X, how: "зона", risk: Math.max(room, .5 * u), names: [], fvg: [], hi: z.hi, lo: z.lo }, r = finish(a.slice(lb(a, m)), T);
      free = r ? r.m + 1 : m + 1440 + ((d + 3) % 7 === 4 ? 2880 : 0); out.push(T);
    }
  }
  return { out, why };
}
// Зона объёма за 24 часа, FVG M15 и вход лимитом на его тесте, 10:00–22:00 по Киеву, тейк 1 к 2 (перенос obem_24h.py, режим «24ч тест», без изменений).
// H: { номер дня: { минута часа по Берлину: оборот 40 акций DAX } }, часы 600–1020, или готовая функция «минута дня → зона». Зона: 20 пунктов с наибольшим объёмом, пересчёт раз в час.
const Z24 = { row: 5, n: 4, h9: .1602693955642622, age: 5, from: 540, to: 1260, wait: 120 };
function zones24(a, d, H) {
  const V = Object.keys(H).map(Number).filter((k) => k < d).sort((x, y) => x - y).map((k) => ({ d: k, h: H[k], s: Object.entries(H[k]).filter(([h, x]) => +h >= 600 && +h <= 1020 && x > 0) })).filter((x) => x.s.length >= 4);
  const nine = (k) => k < 5 ? null : V.slice(k - 5, k).reduce((q, x) => q + Z24.h9 * x.s.reduce((w, y) => w + y[1], 0), 0) / 5, pi = V.length - 1, p = pi >= 0 && d - V[pi].d <= Z24.age ? V[pi].d : null, C = new Map(), R = new Map();
  const prof = (day, h) => { // объём часа по ступеням 5 пунктов
    const id = day + "_" + h; if (C.has(id)) return C.get(id); const o = { P: new Map(), est: false }; let v = h === 540 ? nine(day === d ? V.length : pi) : day === d ? H[d]?.[h] : V[pi].h[h];
    // биржа отдаёт оборот часа с задержкой: пока его нет, берётся среднее того же часа за 5 дней
    if (day === d && h > 540 && v === undefined) { const q = V.slice(-5).map((x) => x.h[h]).filter((x) => x > 0); v = q.length ? q.reduce((x, y) => x + y, 0) / q.length : null; o.est = true; }
    const B = agg(a.slice(lb(a, day * 1440 + h), lb(a, Math.min(day * 1440 + h + 60, day * 1440 + 1050))), 5);
    if (v > 0) for (const b of B) { const r0 = Math.floor(b.l / 5), r1 = Math.floor(b.h / 5); for (let r = r0; r <= r1; r++) o.P.set(r, (o.P.get(r) || 0) + v / B.length / (r1 - r0 + 1)); }
    C.set(id, o); return o;
  };
  return (t) => {
    if (p === null) return null; const h = Math.max(540, Math.floor(t / 60) * 60); if (R.has(h)) return R.get(h);
    const T = new Map(); let est = false; for (let x = 540; x < 1050; x += 60) { const q = x + 60 <= h ? prof(d, x) : x >= h ? prof(p, x) : null; if (!q) continue; est = est || q.est; for (const [r, w] of q.P) T.set(r, (T.get(r) || 0) + w); }
    let z = null; if (T.size) { const k = [...T.keys()], e = Math.max(...k); let b = -1, w = -1; for (let r = Math.min(...k) - 3; r <= e; r++) { let q = 0; for (let i = 0; i < Z24.n; i++) q += T.get(r + i) || 0; if (q > w) { w = q; b = r; } } z = { lo: b * 5, hi: b * 5 + 20, h, est }; }
    R.set(h, z); return z;
  };
}
// now: минута по Берлину, до которой известны цены. Возвращает сделку дня, стоящие заявки и пробои, которые ждут FVG
function trade24(a, d, H, now = Infinity) {
  const D = d * 1440, A = lb(a, D + 480), b = lb(a, D + 540), out = { trade: null, tries: [], zone: null }; if (cov(a, A, b) < 48) return out;
  const g0 = .1 * (mx(a, A, b) - mn(a, A, b)), B5 = m5(a, d), B15 = agg(a, 15, lb(a, D - 10 * 1440)), Z = typeof H === "function" ? H : zones24(a, d, H), t1 = D + Z24.to, k0 = Math.max(2, B15.findIndex((x) => x.k * 15 >= D + 480)); let best = null; out.zone = Z;
  const attempt = (s, z, t) => {
    const T = { side: s, z, t, st: "prep" }, far = s > 0 ? z.lo : z.hi, near = s > 0 ? z.hi : z.lo; out.tries.push(T);
    for (let k = k0; k < B15.length; k++) {
      const x = B15[k], y = B15[k - 1], w = B15[k - 2], tc = x.k * 15 + 15; if (x.k * 15 >= t1) break; if (tc < t) continue; if (tc > t + Z24.wait) { T.st = "nofvg"; return; }
      const lim = Math.min(tc, now); for (let i = lb(a, t); i < a.length && a[i].m < lim; i++) if (a[i].m % 5 === 4 && a[i].m + 1 <= now && s * (a[i].c - far) < 0) { T.st = "back"; return; }
      if (tc > now) return; if (x.k - w.k !== 2) continue;
      const g = s > 0 ? x.l - w.h : w.l - x.h; if (s * (y.c - near) <= 0 || g < g0 || g <= 0) continue;
      const u = unit(B5, x.e); if (!(u > 0)) { T.st = "nofvg"; return; }
      const lv = s > 0 ? x.l : x.h, stop = s > 0 ? z.hi - 20 : z.lo + 20, r = Math.max(s * (lv - stop), .5 * u); Object.assign(T, { st: "order", lv, risk: r, tc, until: Math.min(tc + Z24.wait, t1), gap: s > 0 ? [w.h, x.l] : [x.h, w.l] });
      for (let j = x.e; j < a.length && a[j].m < T.until && a[j].m <= now; j++) {
        const q = a[j]; if (s > 0 ? q.l <= lv - 1 : q.h >= lv + 1) { T.st = "fill"; T.m = q.m; if (!best || q.m < best.m) best = T; return; }
        if (s > 0 ? q.h >= lv + 2 * r : q.l <= lv - 2 * r) { T.st = "missed"; return; }
        if (q.m % 5 === 4 && q.m + 1 <= now && s * (q.c - far) < 0) { T.st = "back"; return; }
      }
      if (now >= T.until) T.st = "late"; return;
    }
    if (now >= Math.min(t + Z24.wait, t1)) T.st = "nofvg";
  };
  for (let q = 1; q < B5.length; q++) {
    const t = B5[q].k * 5 + 5, x = B5[q].c, y = B5[q - 1].c; if (t <= D + Z24.from) continue; if (t - 5 >= t1 || t > now || best && best.m <= t) break;
    const z = Z(t - D); if (z) for (const s of [1, -1]) { const e = s > 0 ? z.hi : z.lo; if (s * (x - e) > 0 && s * (y - e) <= 0) attempt(s, z, t); }
  }
  if (best) out.trade = { m: best.m, side: best.side, entry: best.lv, X: best.side > 0 ? best.z.lo : best.z.hi, how: "зона24", risk: best.risk, names: [], fvg: [], hi: best.z.hi, lo: best.z.lo, lim: true, t0: best.t, tc: best.tc, gap: best.gap };
  return out;
}
// Пара правил, тейк 1 к 2 (перенос para.py без изменений). p, q: сигналы двух правил за день или null.
// Вход в минуту второго сигнала по его цене и с его стопом, если стоп первого ещё не задет. Пришли вместе: берётся дальний стоп.
function pair(a, p, q) {
  if (!p || !q) return { skip: "сигнал дало не больше одного правила" };
  if (p.m > q.m || p.m === q.m && p.risk > q.risk) [p, q] = [q, p];
  const st = p.entry - p.side * p.risk, i = lb(a, p.m), j = lb(a, q.m); let hit = false; for (let k = i; k < j && !hit; k++) hit = p.side > 0 ? a[k].l <= st : a[k].h >= st;
  if (hit) return { skip: "стоп первого правила задет до второго" }; if (p.side !== q.side) return { skip: "правила показали в разные стороны" };
  return { ...q, k: 2 };
}
export { trade24, zones24, Z24, pair };
