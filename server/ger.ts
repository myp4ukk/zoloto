// GER40: минутные цены, поправка к шкале индекса и сделки фьючерсов DAX. Запуск раз в минуту.
// Цена: индекс GER40 у Gate (в долларах), делённый на EURUSD у Gate. Поправка сводит её к индексу GER40 у BingX, он совпадает с Germany 40 CFD.
// Объём: бесплатные данные Eurex с задержкой 15 минут (MiFIR), только для некоммерческого показа.
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const G = "https://api.gateio.ws/api/v4/futures/usdt/candlesticks?interval=1m&contract=index_";
const X = "https://mfs.deutsche-boerse.com/api/download/DEUR-posttrade-";
// контракты марта 2027, вес в контрактах FDAX (25, 5 и 1 евро за пункт). Сменить до 19.03.2027
const W: Record<string, number> = { DE000F0RRDX7: 1, DE000F0RRD18: .2, DE000F3WV5T7: .04 };
const M = 6e4, FILES = 45;
// deno-lint-ignore no-explicit-any
type Any = any;
async function db(path: string, method = "GET", body?: unknown, prefer = "return=minimal"): Promise<Any> {
  const r = await fetch(U + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const iso = (t: number) => new Date(t).toISOString();
const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`${new URL(u).host} HTTP ${r.status}`); return r.json(); };
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const BF = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", year: "numeric", month: "numeric", day: "numeric", weekday: "short", hour: "numeric", hourCycle: "h23" });
export function hol(y: number, m: number, d: number) {
  if ((m === 1 || m === 5) && d === 1 || m === 12 && [24, 25, 26, 31].includes(d)) return true;
  const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b / 4 | 0) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c / 4 | 0) - h - c % 4) % 7, q = (a + 11 * h + 22 * l) / 451 | 0, z = h + l - 7 * q + 114;
  const e = Date.UTC(y, (z / 31 | 0) - 1, z % 31 + 1), t = Date.UTC(y, m - 1, d);
  return t === e - 1728e5 || t === e + 864e5;
}
const cache = new Map<number, boolean>();
export function isOpen(t: number) {
  const k = Math.floor(t / 36e5); let v = cache.get(k);
  if (v === undefined) { const p = Object.fromEntries(BF.formatToParts(k * 36e5).map((x) => [x.type, x.value])); v = !["Sat", "Sun"].includes(p.weekday) && +p.hour !== 23 && !hol(+p.year, +p.month, +p.day); cache.set(k, v); }
  return v;
}
async function prices(st: Any, now: number) {
  const [last] = await db("ger_px?select=t&order=t.desc&limit=1"), from = Math.max(last ? Date.parse(last.t) : 0, now - 6 * 864e5), to = Math.min(now, from + 1900 * M), q = `&from=${from / 1e3 | 0}&to=${to / 1e3 | 0}`;
  const [g, e, bx] = await Promise.all([get(G + "GER40_USDT" + q), get(G + "EURUSD_USDT" + q), get("https://open-api.bingx.com/openApi/swap/v2/quote/premiumIndex?symbol=NCSIGER2USD-USDT").catch(() => null)]);
  const E = new Map<number, Any>(e.map((x: Any) => [x.t, x])), raw: Any[] = [];
  for (const a of g) { const b = E.get(a.t); if (!b) continue; const o = a.o / b.o, c = a.c / b.c, m = (+b.o + +b.c) / 2; raw.push({ t: a.t * 1e3, o, h: Math.max(o, c, a.h / m), l: Math.min(o, c, a.l / m), c }); }
  if (!raw.length) return 0;
  // индекс BingX живой только в часы Xetra, вне их остаётся последняя поправка
  const H = Object.fromEntries(BF.formatToParts(now).map((x) => [x.type, x.value])).hour, ix = +bx?.data?.indexPrice, r = raw[raw.length - 1];
  if (ix > 0 && isOpen(now) && +H >= 9 && +H < 17 && now - r.t < 3 * M && Math.abs(r.c - ix) < 300 && ix !== st.ix) { st.s = [...(st.s || []), +(r.c - ix).toFixed(2)].slice(-11); st.off = med(st.s); st.offT = now; }
  if (ix > 0) st.ix = ix;
  const f = (x: number) => +(x - st.off).toFixed(2), rows = raw.filter((x) => x.t + M <= now && x.t >= from && isOpen(x.t)).map((x) => ({ t: iso(x.t), o: f(x.o), h: f(x.h), l: f(x.l), c: f(x.c) }));
  if (rows.length) await db("ger_px?on_conflict=t", "POST", rows, "resolution=merge-duplicates,return=minimal");
  st.px = f(r.c); st.pxT = r.t;
  return rows.length;
}
// только сделки из общего стакана: договорные блоки (не CLOB) идут по посторонней цене и портят дельту и свечи
async function minute(t: number): Promise<Any[] | null | false> {
  const r = await fetch(X + iso(t).slice(0, 16).replace(":", "_") + ".json.gz", { signal: AbortSignal.timeout(9000) });
  if (r.status === 404) { await r.body?.cancel(); return null; }
  if (r.status === 429) { await r.body?.cancel(); return false; }
  if (!r.ok) throw new Error("Eurex HTTP " + r.status);
  const b = new Uint8Array(await r.arrayBuffer());
  const s = b[0] === 31 && b[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(b), o: Any[] = [];
  for (const l of s.split("\n")) { if (!l.includes("DE000F0RRDX7") && !l.includes("DE000F0RRD18") && !l.includes("DE000F3WV5T7")) continue; const x = JSON.parse(l); if (x.price > 0 && x.quantity > 0 && x.tradingSystem === "CLOB") o.push({ i: x.instrumentIdentificationCode, t: x.tradingDateAndTime, p: +x.price, q: +x.quantity, w: W[x.instrumentIdentificationCode] }); }
  return o.sort((a, c) => a.t < c.t ? -1 : a.t > c.t ? 1 : 0);
}
async function volumes(st: Any, now: number) {
  if (st.ver !== 3) { // 28.12.2026: день посчитан заранее тем же кодом, без блоков и со свечами
    const a = await get("https://raw.githubusercontent.com/myp4ukk/zoloto/main/data/ger-vol-20261228.json");
    for (let i = 0; i < a.rows.length; i += 200) await db("ger_vol?on_conflict=t", "POST", a.rows.slice(i, i + 200), "resolution=merge-duplicates,return=minimal");
    st.ver = 3; st.volT = a.volT; st.tick = {};
  }
  let t = st.volT ? st.volT + M : Date.parse("2026-12-28T00:00:00Z"); const T: number[] = [];
  while (T.length < FILES && t < now - 15 * M) { T.push(t); t += M; }
  // по одному файлу: на параллельные запросы Eurex отвечает 429. Не успели за 35 секунд, остальное возьмёт следующий запуск
  const got: Any[] = [], t0 = Date.now(); for (const x of T) { if (Date.now() - t0 > 35e3) break; const a = await minute(x).catch((e) => { if (!got.length) throw e; return false as const; }); if (a === false) break; got.push(a); }
  const rows: Any[] = [], last: Any = st.tick || {};
  for (let k = 0; k < got.length; k++) {
    const a = got[k];
    // свежий файл ещё не выложен: подождём его, старый пропускаем (ночью их нет)
    if (!a) { if (now - T[k] < 25 * M) break; st.volT = T[k]; continue; }
    let v = 0, b = 0; const lv: Record<string, number> = {}, big: Any[] = [];
    for (let i = 0; i < a.length;) {
      // исполнения с одним временем: один рыночный ордер
      let j = i; while (j < a.length && a[j].t === a[i].t && a[j].i === a[i].i) j++;
      const z = a.slice(i, j), L = last[z[0].i] || { p: z[0].p, d: 0 }, p1 = z[z.length - 1].p, d = p1 > L.p ? 1 : p1 < L.p ? -1 : L.d; let q = 0, pq = 0;
      for (const x of z) { const y = x.q * x.w; q += y; pq += y * x.p; lv[x.p] = +((lv[x.p] || 0) + y).toFixed(2); }
      last[z[0].i] = { p: p1, d }; v += q; b += d > 0 ? q : d < 0 ? 0 : q / 2;
      if (q >= 3) big.push([Date.parse(z[0].t), +(pq / q).toFixed(1), +q.toFixed(1), d]);
      i = j;
    }
    if (v) rows.push({ t: iso(T[k]), o: a[0].p, h: Math.max(...a.map((x: Any) => x.p)), l: Math.min(...a.map((x: Any) => x.p)), c: a[a.length - 1].p, v: +v.toFixed(2), b: +b.toFixed(2), n: a.length, lv, big });
    st.volT = T[k];
  }
  st.tick = last;
  if (rows.length) await db("ger_vol?on_conflict=t", "POST", rows, "resolution=merge-duplicates,return=minimal");
  return rows.length;
}
// разница фьючерса и индекса: медиана по последним минутам, нужна, чтобы показать уровни объёма в шкале индекса
async function basis(st: Any) {
  const v = await db("ger_vol?select=t,lv&order=t.desc&limit=30"); if (!v.length) return;
  const p = new Map((await db(`ger_px?select=t,c&t=gte.${v[v.length - 1].t.replace("+", "%2B")}&t=lte.${v[0].t.replace("+", "%2B")}`)).map((x: Any) => [Date.parse(x.t), x.c])), d: number[] = [];
  for (const x of v) { const c = p.get(Date.parse(x.t)) as number; if (!c) continue; let s = 0, q = 0; for (const [k, y] of Object.entries(x.lv)) { s += +k * (y as number); q += y as number; } if (q) d.push(s / q - c); }
  if (d.length >= 5) st.basis = +med(d).toFixed(1);
}
Deno.serve(async () => {
  const now = Date.now(), out: Any = {}, err = (n: string) => (e: Error) => { out[n] = "ошибка"; return db("rec_error", "POST", { venue: "ger-" + n, msg: String(e.message).slice(0, 200) }).catch(() => {}); };
  try {
    const [s] = await db("ger_state?id=eq.1"), st = s?.body || { off: 45.3, s: [] };
    if (!st.seed) {
      const a = await get("https://raw.githubusercontent.com/myp4ukk/zoloto/main/data/ger40-seed.json");
      for (let i = 0; i < a.length; i += 3000) await db("ger_px?on_conflict=t", "POST", a.slice(i, i + 3000).map((x: number[]) => ({ t: iso(x[0] * 1e3), o: x[1] / 100, h: x[2] / 100, l: x[3] / 100, c: x[4] / 100 })), "resolution=ignore-duplicates,return=minimal");
      st.seed = a.length; out.seed = a.length;
    }
    out.px = await prices(st, now).catch(err("px"));
    out.vol = await volumes(st, now).catch(err("vol"));
    await basis(st).catch(err("basis"));
    await db("ger_state?on_conflict=id", "POST", { id: 1, updated_at: iso(Date.now()), body: st }, "resolution=merge-duplicates,return=minimal");
    return Response.json({ ...out, off: st.off, basis: st.basis, volT: st.volT && iso(st.volT) });
  } catch (e) { await err("all")(e as Error); return Response.json({ error: true }, { status: 500 }); }
});
