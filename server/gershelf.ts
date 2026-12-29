// Наблюдение: как цена реагирует на полки объёма в реальном времени. В счёт и правила не входит, сделок нет.
// Раз в минуту записывает полки такими, какими их показывает сайт (ger_shelf_log, задним числом не меняются),
// раз в пять минут разбирает подходы к ним и к 10 случайно сдвинутым копиям (ger_shelf_ev). Определения в gershelf.js.
import { CTL, shift, touches } from "./gershelf.js";
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, M = 6e4;
// deno-lint-ignore no-explicit-any
type Any = any;
async function db(path: string, method = "GET", body?: unknown, prefer = "return=minimal"): Promise<Any> {
  const r = await fetch(U + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null;
}
const F = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hour: "numeric", hourCycle: "h23" }), oc = new Map<number, number>();
const off = (t: number) => { const k = Math.floor(t / 36e5); let v = oc.get(k); if (v === undefined) { v = (+F.format(k * 36e5) - new Date(k * 36e5).getUTCHours() + 24) % 24 * 60; oc.set(k, v); } return v; };
const ber = (t: number) => Math.floor(t / M) + off(t), utc = (m: number) => { for (const o of [60, 120]) { const t = (m - o) * M; if (off(t) === o) return t; } return (m - 60) * M; }, iso = (t: number) => new Date(t).toISOString();
Deno.serve(async () => {
  const now = Date.now(), nm = ber(now), d = Math.floor(nm / 1440), T = nm - d * 1440, day = iso(d * 864e5).slice(0, 10), out: Any = { day, T };
  try {
    if ((d + 3) % 7 > 4 || T < 480 || T > 1330) return Response.json(out);
    const same = (s: number) => Math.floor(ber(s * 1e3) / 1440) === d;
    if (T < 1080) {
      const [sh, vz, s24, L] = await Promise.all([db("rpc/ger_shelf", "POST", {}), db("rpc/ger_vzones", "POST", {}), db(`ger_sig24?select=body&day=eq.${day}`), db(`ger_shelf_log?select=k,lo,hi&day=eq.${day}&order=t.desc&limit=400`)]);
      const V: Any = {}, a = s24[0]?.body?.zs?.[0], m = sh?.m30, y = vz?.z?.day;
      // те же условия показа, что на сайте; без сегодняшних сделок фьючерса биржа закрыта и наблюдения нет
      const open = sh?.t && same(sh.t) && vz?.t && same(vz.t);
      if (a && (open || T < 540)) V["24"] = { lo: a[1], hi: a[2] };
      if (open && m && m[3] >= 250) V["30"] = { lo: m[0], hi: m[1], q: m[2], v: m[3] };
      if (open && y && y[3] >= 300) V.day = { lo: y[0], hi: y[1], q: y[2], v: y[3] };
      const add: Any[] = []; for (const k of ["24", "30", "day"]) { const p = L.find((x: Any) => x.k === k), z = V[k]; if (z ? !p || p.lo !== z.lo : p && p.lo !== null) add.push({ day, t: iso(utc(nm)), k, lo: z?.lo ?? null, hi: z?.hi ?? null, q: z?.q ?? null, v: z?.v ?? null }); }
      if (add.length) await db("ger_shelf_log?on_conflict=t,k", "POST", add, "resolution=ignore-duplicates,return=minimal"); out.log = add.length;
    }
    if (T >= 546 && T % 5 === 1) {
      const [R, G] = await Promise.all([db("rpc/ger_raw", "POST", { since: iso(now - 5 * 864e5) }), db(`ger_shelf_log?select=t,k,lo,hi&day=eq.${day}&order=t`)]);
      const a = (R as number[][]).map(([t, o, h, l, c]) => ({ m: ber(t * 1e3), o, h, l, c })).filter((b) => b.m < nm), log = G.map((x: Any) => ({ ...x, m: ber(Date.parse(x.t)) })), rows: Any[] = [], f = (x: Any, n = 1) => x == null ? null : +x.toFixed(n);
      if (a.length && log.length) for (let i = 0; i <= CTL; i++) for (const v of touches(a, d, log, nm, i ? shift(d, i) : 0)) {
        const r: Any = v.tr; rows.push({ day, k: v.k, ctl: i, t: iso(utc(v.m)), n: v.n, side: v.side, lo: f(v.lo), hi: f(v.hi), fr: v.cf, ok: v.ok, res: v.res, tr: r && { t: iso(utc(r.m)), en: f(r.en), r: f(r.r), net: f(r.net, 3), ko: f(r.ko, 2), neto: f(r.neto, 3) } });
      }
      if (rows.length) await db("ger_shelf_ev?on_conflict=day,k,ctl,t", "POST", rows, "resolution=merge-duplicates,return=minimal"); out.ev = rows.length;
    }
    return Response.json(out);
  } catch (e) { await db("rec_error", "POST", { venue: "ger-shelf", msg: String((e as Error).message).slice(0, 200) }).catch(() => {}); return Response.json({ error: String((e as Error).message) }, { status: 500 }); }
});
