// Виртуальные сделки по GER40: снятие Франкфурта 10:00–11:00 по Киеву, тейк 1 к 2. Реальных денег, биржи и счёта нет.
// Два правила по ценам фьючерса DAX с Eurex (задержка 15 минут): ex берёт первый сигнал дня, exw ждёт весь час первый сигнал,
// прошедший отбор. Третье правило amd: часовая АМД, вход в 11:00, тейк 1 к 3, те же цены биржи.
// Четвёртое vz: пробой вчерашней зоны объёма с 10:00 до 11:00, тейк 1 к 2 (vz2: вторая сделка дня, в другую сторону). Справочно live: первый сигнал по живой цене терминала.
// Запуск раз в минуту. Правило в gerrule.js, минутные цены пишет ger.ts. Сделка записывается один раз и больше не меняется.
import { AMD, finish, trade, tradeAmd, tradesZone, tradeWait, zoneOf } from "./gerrule.js";
import { exBars } from "./gerex.js";
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, M = 6e4;
const START = Date.parse("2026-12-28T14:00:00Z"); // более ранние дни в счёт не идут
const TOL = 10; // пунктов: на столько минутная цена терминала может обычно расходиться с фьючерсом
// deno-lint-ignore no-explicit-any
type Any = any;
async function db(path: string, method = "GET", body?: unknown, prefer = "return=minimal"): Promise<Any> {
  const r = await fetch(U + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null;
}
const F = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hour: "numeric", hourCycle: "h23" }), oc = new Map<number, number>();
const off = (t: number) => { const k = Math.floor(t / 36e5); let v = oc.get(k); if (v === undefined) { v = (+F.format(k * 36e5) - new Date(k * 36e5).getUTCHours() + 24) % 24 * 60; oc.set(k, v); } return v; };
const ber = (t: number) => Math.floor(t / M) + off(t), utc = (m: number) => { for (const o of [60, 120]) { const t = (m - o) * M; if (off(t) === o) return t; } return (m - 60) * M; }, iso = (t: number) => new Date(t).toISOString();
// строки цен: до 24.11.2026 часовые, до 22.12.2026 пятиминутные, дальше минутные
const H1 = Date.parse("2026-11-24T00:00:00Z"), H5 = Date.parse("2026-12-22T00:00:00Z");
const bars = async (from: number) => ((await db("rpc/ger_raw", "POST", { since: iso(from) })) as number[][]).map(([t, o, h, l, c]) => { t *= 1e3; return { m: ber(t), t, o, h, l, c, w: t < H1 ? 60 : t < H5 ? 5 : 1 }; });
const exch = async (n = 35) => { // последние n дней: до 28.12.2026 индекс, дальше биржа
  const s = { since: iso(Date.now() - n * 864e5) }, [f, i] = await Promise.all([db("rpc/ger_exraw", "POST", s), db("rpc/ger_raw", "POST", s)]);
  return exBars(f, i, ber, (t: number) => t < H1 ? 60 : t < H5 ? 5 : 1).bars;
};
const row = (t: Any, a: Any[], d: number, now: number) => {
  const X = t.side > 0 ? "l" : "h", xb = !t.side ? { m: t.m, h: t.entry } : a.filter((b: Any) => b.m >= d * 1440 + 480 && b.m < t.m).reduce((p: Any, b: Any) => (t.side > 0 ? b[X] < p[X] : b[X] > p[X]) ? b : p);
  return { ts: iso(utc(t.m)), at: iso(now), side: t.side, entry: +t.entry.toFixed(1), risk: t.skip ? null : +t.risk.toFixed(1), how: t.how, near: [...t.names, ...new Set(t.fvg.map((g: Any) => "FVG " + g.tf))], fr: [t.lo, t.hi].map((x) => +x.toFixed(1)), xm: iso(utc(xb.m)), x: +(+xb[X]).toFixed(1), skip: t.skip || null };
};
const save = (o: Any) => db("ger_trade?on_conflict=day,src", "POST", o, "resolution=ignore-duplicates,return=minimal");
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
// был ли этот прокол на бирже: крайняя цена фьючерсов за минуту и соседние две, минус обычная разница с индексом. null: данных ещё нет
async function onExchange(m: number, up: boolean, price: number, now: number): Promise<boolean | null> {
  const t = utc(m); if (now < t + 40 * M) return null;
  const q = `t=gte.${iso(t - 15 * M)}&t=lte.${iso(t + 15 * M)}`, [V, P] = await Promise.all([db("ger_vol?select=t,lv&" + q), db("ger_px?select=t,h,l&" + q)]), px = new Map(P.map((x: Any) => [Date.parse(x.t), (x.h + x.l) / 2]));
  const R = V.map((x: Any) => { const k = Object.keys(x.lv).map(Number), t = Date.parse(x.t); return { t, h: Math.max(...k), l: Math.min(...k), p: px.get(t) as number }; }), d = R.filter((x: Any) => x.p).map((x: Any) => (x.h + x.l) / 2 - x.p), z = R.filter((x: Any) => Math.abs(x.t - t) <= M);
  if (d.length < 8 || !z.length) return null;
  const b = med(d), e = up ? Math.max(...z.map((x: Any) => x.h)) - b : Math.min(...z.map((x: Any) => x.l)) - b; return up ? e >= price - TOL : e <= price + TOL;
}
Deno.serve(async () => {
  const now = Date.now(), nm = ber(now), d = Math.floor(nm / 1440), T = nm - d * 1440, day = new Date(d * 864e5).toISOString().slice(0, 10), out: Any = { day, T };
  try {
    // сигнал возможен с 09:05 до 10:00 по Берлину; ещё 20 минут запас на догрузку цен
    const can = utc(d * 1440 + 540) >= START, has = can && T >= 546 && T <= 780 ? (await db(`ger_trade?select=src&day=eq.${day}`)).map((x: Any) => x.src) : [];
    if (can && T >= 546 && T <= 620 && !has.includes("live")) {
      const a = await bars(now - 35 * 864e5), t = trade(a, d);
      if (t) { await save({ day, src: "live", ...row(t, a, d, now) }); out.live = t.skip || "сделка"; }
    }
    // биржа отдаёт сделки через 15 минут, поэтому тот же сигнал ищется позже, с запасом до 13:00 по Берлину
    if (can && T >= 560 && T <= 780 && !(has.includes("ex") && has.includes("exw"))) {
      const a = await exch();
      if (a.length && !has.includes("ex")) { const t = trade(a, d); if (t) { await save({ day, src: "ex", ...row(t, a, d, now) }); out.ex = t.skip || "сделка"; } }
      if (a.length && !has.includes("exw")) { // «не было» пишется, только когда пришли цены за всё окно
        const t: Any = tradeWait(a, d), full = T >= 640 && a[a.length - 1].m > d * 1440 + 600;
        if (t && (!t.none || full)) { await save({ day, src: "exw", ...row(t, a, d, now) }); out.exw = t.skip || "сделка"; }
      }
    }
    // АМД решается по свече 10:00–11:00 Киева; день без сделки тоже пишется, с причиной. 50 дней нужны для обычной ширины накопления
    if (can && T >= 616 && T <= 780 && !has.includes("amd")) {
      const a = await exch(50);
      if (a.length && a[a.length - 1].m > d * 1440 + 601) { const t: Any = tradeAmd(a, d); if (t) { await save({ day, src: "amd", ...row(t, a, d, now) }); out.amd = t.skip || "сделка"; } }
    }
    // вчерашняя зона объёма: считается утром один раз. Только по последнему торговому дню и только при обороте хотя бы 36 акций из 40
    const wd = (d + 3) % 7 < 5;
    if (can && wd && T >= 480 && T <= 780 && T % 3 === 0 && !(await db(`ger_zone?select=day&day=eq.${day}`)).length) {
      const a = await exch(), n = new Map<number, number>(); for (const b of a) { const k = Math.floor(b.m / 1440), t = b.m % 1440; if (k < d && k >= d - 5 && t >= 540 && t < 1050) n.set(k, (n.get(k) || 0) + b.w); }
      const z = Math.max(-1, ...[...n].filter(([, x]) => x >= 200).map(([k]) => k));
      if (z > 0) {
        const zd = new Date(z * 864e5).toISOString().slice(0, 10), x = (await db(`ger_xetra?select=h,n&day=eq.${zd}`))[0], q = x && x.n >= 36 ? zoneOf(a, z, x.h) : null;
        if (q) { await db("ger_zone?on_conflict=day", "POST", { day, zone_day: zd, ...q }, "resolution=ignore-duplicates,return=minimal"); out.zone = q; }
      }
    }
    if (can && wd && T >= 560 && T <= 780 && !has.includes("vz2") && !(has.includes("vz") && T > 700)) {
      const a = await exch(), z = a.length ? (await db(`ger_zone?select=lo,hi&day=eq.${day}`))[0] : null, full = a.length > 0 && T >= 640 && a[a.length - 1].m > d * 1440 + 601;
      const none = (skip: string) => { const i = a.findIndex((b: Any) => b.m >= d * 1440 + 600), b = a[i]; return save({ day, src: "vz", ...row({ m: b.m, side: 0, entry: b.o, how: "зона", risk: 0, names: [], fvg: [], lo: z?.lo ?? 0, hi: z?.hi ?? 0, skip }, a, d, now) }); };
      if (z) {
        const L = (await db(`ger_trade?select=ts,side,entry,risk,res&src=in.(vz,vz2)&skip=is.null&day=lt.${day}&order=ts.desc&limit=1`))[0]; let free = 0;
        if (L) { const m = ber(Date.parse(L.ts)), e = L.res ? { m: ber(Date.parse(L.res.t)) } : finish(a.filter((b: Any) => b.m >= m), { m, side: L.side, entry: L.entry, risk: L.risk }); free = e ? e.m + 1 : m + 1440 + ((Math.floor(m / 1440) + 3) % 7 === 4 ? 2880 : 0); }
        const q = tradesZone(a, d, z, free);
        for (const [i, t] of q.out.entries()) { const src = i ? "vz2" : "vz"; if (!has.includes(src)) { await save({ day, src, ...row(t, a, d, now) }); out[src] = "сделка"; } }
        if (!q.out.length && full && !has.includes("vz")) { await none(q.why); out.vz = q.why; }
      } else if (full && T >= 770 && !has.includes("vz")) { await none("нет зоны: не пришёл оборот акций"); out.vz = "нет зоны"; }
    }
    const O = await db("ger_trade?select=*&skip=is.null&or=(res.is.null,chk.is.null,chk->>done.is.null)&order=day.desc&limit=24");
    const EX = O.some((x: Any) => x.src !== "live" && !x.res) ? await exch() : [];
    for (const x of O) {
      const ex = x.src !== "live";
      const t = { m: ber(Date.parse(x.ts)), side: x.side, entry: x.entry, risk: x.risk, k: x.src === "amd" ? AMD.k : undefined, over: false }, up: Any = {};
      let res = x.res;
      if (!res) {
        const end = t.m + 1440 + ((Math.floor(t.m / 1440) + 3) % 7 === 4 ? 2880 : 0); t.over = nm >= end + (ex ? 45 : 3);
        const a = ex ? EX.filter((b: Any) => b.m >= t.m) : await bars(Date.parse(x.ts)), r = a.length ? finish(a, t) : null;
        if (r) up.res = res = { r: +r.r.toFixed(3), why: r.why, t: iso(utc(r.m)), price: +r.price.toFixed(1) };
      }
      const c = { ...(x.chk || {}) };
      if (ex) { if (res) up.chk = { done: true }; if (Object.keys(up).length) await db(`ger_trade?day=eq.${x.day}&src=eq.${x.src}`, "PATCH", up); continue; }
      if (c.x == null) { const v = await onExchange(ber(Date.parse(x.xm)), x.side < 0, x.x, now); if (v !== null) c.x = v; }
      if (res && res.why !== "сутки" && c.out == null) { const v = await onExchange(ber(Date.parse(res.t)), (res.why === "тейк") === (x.side > 0), res.price, now); if (v !== null) c.out = v; }
      if (res && (c.x != null && (c.out != null || res.why === "сутки") || now - Date.parse(res.t) > 6 * 36e5)) c.done = true;
      if (JSON.stringify(c) !== JSON.stringify(x.chk || {})) up.chk = c;
      if (Object.keys(up).length) await db(`ger_trade?day=eq.${x.day}&src=eq.live`, "PATCH", up);
    }
    await db("ger_trade_state?on_conflict=id", "POST", { id: 1, at: iso(now) }, "resolution=merge-duplicates,return=minimal");
    return Response.json({ ...out, open: O.length });
  } catch (e) { await db("rec_error", "POST", { venue: "ger-trade", msg: String((e as Error).message).slice(0, 200) }).catch(() => {}); return Response.json({ error: String((e as Error).message) }, { status: 500 }); }
});
