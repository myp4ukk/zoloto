// Наблюдение за полками объёма в реальном времени. Не правило и не сделки счёта.
// Определения взяты из otboi.py (дополнение 33) и polki.py (дополнение 32) и до конца января 2027 не меняются.
// a: минутные бары { m: минута Берлина, o, h, l, c }; log: какие полки были видны [{ m, k: '24'|'30'|'day', lo, hi }], lo null: полки нет.
const FROM = 540, TO = 1080, END = 1320, COST = 2, near20 = (a, b) => Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) >= 10;
export const KINDS = ["24", "30", "day"], CTL = 10;
// сдвиг контрольных полок: 30–80 пунктов в случайную сторону, один на день, не зависит от цены
export function shift(d, i) { let h = (d * 7919 + i * 104729) >>> 0; const r = () => { h = (h + 0x6D2B79F5) >>> 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; const s = r() < .5 ? -1 : 1; return s * (30 + 50 * r()); }
const five = (a) => { const o = []; let x = null; a.forEach((b, i) => { const k = Math.floor(b.m / 5); if (!x || x.k !== k) { x = { k, m: k * 5, s: i, h: b.h, l: b.l }; o.push(x); } x.e = i + 1; x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; }); return o; };
// как на сайте: полка, совпавшая с более важной, отдельно не показывается
export function seen(log, m) { const o = {}; for (const x of log) { if (x.m > m) break; o[x.k] = x; } const r = {}; for (const k of KINDS) { const z = o[k]; if (z && z.lo != null && !Object.values(r).some((q) => near20(q, z))) r[k] = { lo: z.lo, hi: z.hi }; } return r; }
function sim(a, j, s, r, k, te) {
  const e = a[j].o, st = e - s * r, tp = e + s * k * r;
  for (let i = j; i < a.length && a[i].m < te; i++) { const b = a[i];
    if (s > 0 ? b.l <= st : b.h >= st) return { g: s * ((i > j ? s > 0 ? Math.min(st, b.o) : Math.max(st, b.o) : st) - e) / r, m: b.m };
    if (s > 0 ? b.h >= tp : b.l <= tp) return { g: k, m: b.m }; }
  let i = a.length - 1; while (i > j && a[i].m >= te) i--; return a[a.length - 1].m >= te - 1 ? { g: s * (a[i].c - e) / r, m: a[i].m } : null;
}
// отбой: от точки захода цена раньше прошла 30 пунктов обратно, чем 30 вперёд. null: ещё не решено, -1: до 23:00 не решилось
function race(a, j, p, s, te) {
  for (let i = j + 1; i < a.length && a[i].m < te; i++) { const u = a[i].h >= p + 30, v = a[i].l <= p - 30; if (u || v) return u && v ? 0 : (s > 0 ? u : v) ? 1 : 0; }
  return a[a.length - 1].m >= te - 1 ? -1 : null;
}
// now: текущая минута; берутся только закрытые M5. Возвращает случаи по всем видам полок для сдвига off
export function touches(a, d, log, now, off = 0) {
  const D = d * 1440, te = D + END, B = five(a), F = a.filter((b) => b.m >= D + 480 && b.m < D + 540), out = [], S = {}; if (F.length < 48) return out;
  const fh = Math.max(...F.map((b) => b.h)), fl = Math.min(...F.map((b) => b.l)), pre = [0]; for (const b of B) pre.push(pre[pre.length - 1] + b.h - b.l);
  const unit = (i) => i >= 288 ? (pre[i] - pre[i - 288]) / 288 : NaN, mv = (z) => ({ lo: z.lo + off, hi: z.hi + off });
  for (let i = 1; i < B.length; i++) {
    const b = B[i]; if (b.m < D + FROM) continue; if (b.m >= D + TO || b.m + 5 > now) break; const V = seen(log, b.m);
    for (const k of KINDS) {
      if (!V[k]) { delete S[k]; continue; } const z = mv(V[k]); let q = S[k];
      if (!q || !near20(q.z, z)) { const c = B[i - 1].c; q = S[k] = { sd: c > z.hi ? 1 : c < z.lo ? -1 : 0, n: 0, act: false, ext: null, away: true }; } q.z = z;
      const { lo, hi } = z, s = b.c > hi ? 1 : b.c < lo ? -1 : 0, clear = () => { q.sd = s; q.n = 0; q.act = false; q.ext = null; q.away = true; q.ev = null; };
      if (!q.sd) { clear(); continue; } const sd = q.sd, u = sd > 0, tin = u ? b.l <= hi - 3 : b.h >= lo + 3, far = u ? b.h >= hi + 10 : b.l <= lo - 10;
      if (!q.act && !tin && far) q.away = true;
      if (tin && !q.act) { q.act = true;
        if (q.away || !q.n) { q.n++; const p = u ? hi - 3 : lo + 3; let j = b.s; while (j < b.e && !(u ? a[j].l <= p : a[j].h >= p)) j++;
          q.ev = { m: a[j].m, k, n: q.n, side: sd, lo, hi, p, cf: [fh, fl].some((x) => x >= lo - 10 && x <= hi + 10), ok: race(a, j, p, sd, te), res: null, tr: null }; out.push(q.ev); }
        q.away = false; }
      if (q.act) { const x = u ? b.l : b.h; q.ext = q.ext === null ? x : u ? Math.min(q.ext, x) : Math.max(q.ext, x); }
      if (s === -sd) { if (q.act && q.ev && !q.ev.res) q.ev.res = "break"; clear(); continue; }
      if (q.act && s === sd) { q.act = false; const v = q.ev;
        if (v && !v.res) { v.res = "back"; const j = b.e, U = unit(i + 1);
          if (j < a.length && a[j].m - a[j - 1].m <= 5 && U > 0) { const en = a[j].o; let r = sd * (en - q.ext) + 3;
            if (r > 0) { r = Math.max(r, .5 * U); const O = KINDS.filter((w) => w !== k && V[w]).map((w) => mv(V[w])).filter((w) => u ? w.lo > en : w.hi < en).sort((x, y) => sd * (x.lo - y.lo))[0], ko = O ? (sd * ((u ? O.lo : O.hi) - en) - 2) / r : null;
              const t2 = sim(a, j, sd, r, 2, te), to = ko > 0 ? sim(a, j, sd, r, ko, te) : null; v.tr = { m: a[j].m, en, r, net: t2 && t2.g - COST / r, m2: t2 && t2.m, ko, neto: to && to.g - COST / r }; } } }
        if (far) q.away = true; }
    }
  }
  return out;
}
