// Минутные свечи фьючерса DAX (Eurex) в шкале индекса, для второго счёта правила.
// fut: [t сек, o, h, l, c] по минутам со сделками; idx: те же поля индекса GER40 из ger_px. Время Берлина считает ber(мс).
const EXP = Date.parse("2027-03-19T12:00:00Z"), DAY = 864e5;
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
export function exBars(fut, idx, ber, width) {
  const day = (t) => Math.floor(ber(t) / 1440), px = new Map(idx.map((x) => [x[0], (x[2] + x[3]) / 2])), B = new Map(), first = fut.length ? day(fut[0][0] * 1e3) : Infinity;
  // разница фьючерса и индекса: медиана за часы Xetra; для дня берётся прошлый день, уменьшенный по сроку до экспирации
  for (const x of fut) { const t = x[0] * 1e3, m = ber(t) % 1440; if (m < 540 || m >= 1020 || !px.has(x[0])) continue; const d = day(t); B.has(d) || B.set(d, []); B.get(d).push((x[2] + x[3]) / 2 - px.get(x[0])); }
  const D = [...B].filter(([, v]) => v.length >= 60).map(([d, v]) => [d, med(v)]).sort((a, b) => a[0] - b[0]), left = (d) => Math.max(1, EXP / DAY - d), bc = new Map();
  const basis = (d) => { if (!bc.has(d)) { const p = D.filter((x) => x[0] < d).pop() || D[0]; bc.set(d, p ? p[1] * left(d) / left(p[0]) : null); } return bc.get(d); };
  const out = [];
  for (const x of idx) { const t = x[0] * 1e3; if (day(t) >= first) break; out.push({ m: ber(t), o: x[1], h: x[2], l: x[3], c: x[4], w: width(t) }); }
  let p = null;
  for (const x of fut) {
    const t = x[0] * 1e3, m = ber(t), d = day(t), b = basis(d); if (b === null) return { bars: [], basis };
    // минуты без сделок внутри дня: цена стоит на месте
    if (p && Math.floor(p.m / 1440) === d) for (let k = p.m + 1; k < m; k++) out.push({ m: k, o: p.c, h: p.c, l: p.c, c: p.c, w: 1 });
    p = { m, o: x[1] - b, h: x[2] - b, l: x[3] - b, c: x[4] - b, w: 1 }; out.push(p);
  }
  return { bars: out, basis };
}
