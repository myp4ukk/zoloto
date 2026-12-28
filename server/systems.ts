import { agg, entries, finish, onlyOpen, SYS } from "./systems.js";
import { candles, spot } from "./feed.js";
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// входы раньше этого времени не записываются: сделки только вживую
const START = Date.parse("2026-12-28T10:40:00Z"), BACK = 3 * 36e5, M = 6e4;
// deno-lint-ignore no-explicit-any
type Any = any;
async function db(path: string, method = "GET", body?: unknown, prefer = "return=minimal"): Promise<Any> {
  const r = await fetch(U + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const iso = (t: number) => new Date(t).toISOString();
Deno.serve(async () => {
  try {
    const live = await db("vtrade?done=is.false&sys=in.(samples,h4m15)&order=ts");
    const from = Math.min(Date.now() - BACK, ...live.map((t: Any) => Date.parse(t.ts)));
    const h1 = onlyOpen(await candles("1H", 3000));
    const [m3, m15] = [await candles("3m", 2400), await candles("15m", 1200)];
    const m1 = await candles("1m", Math.ceil((Date.now() - from) / M) + 3), now = m1[m1.length - 1].t;
    const px = new Map(m1.map((c: Any) => [c.t, c.o])), off = await spot().then((s: number | null) => s ? +(s - m1[m1.length - 1].c).toFixed(2) : null).catch(() => null);
    const closed = (a: Any[], ms: number) => onlyOpen(a).filter((c: Any) => c.t + ms <= now);
    // последняя минута ещё не закрыта, исход считаем без неё
    const done = m1.slice(0, -1), out: Any = {};
    for (const sys of ["samples", "h4m15"] as const) {
      const all = entries(sys, sys === "samples" ? closed(m3, 3 * M) : closed(m15, 15 * M), sys === "samples" ? h1 : agg(h1, 4 * 36e5), (t: number) => px.get(t) ?? null);
      const [last] = await db(`vtrade?sys=eq.${sys}&order=ts.desc&limit=1`);
      let free = START - 1, busy = false;
      if (last) {
        let res = last.res.main;
        if (!last.done) {
          res = finish(sys, { t: Date.parse(last.ts), side: last.side, entry: last.entry, stop: last.stop, risk: last.risk }, done);
          if (res) await db(`vtrade?id=eq.${last.id}`, "PATCH", { res: { main: res }, done: true });
        }
        if (res) free = Date.parse(res.t); else busy = true;
      }
      let added = 0;
      for (const e of all) {
        if (busy) break;
        if (e.t <= free || e.t < now - BACK) continue;
        const res = finish(sys, e, done);
        await db("vtrade?on_conflict=sys,ts", "POST", { sys, ts: iso(e.t), side: e.side, entry: e.entry, stop: +e.stop.toFixed(2), risk: +e.risk.toFixed(2), rules: SYS[sys].rules, res: res ? { main: res } : {}, done: !!res, off }, "resolution=ignore-duplicates,return=minimal");
        added++;
        if (res) free = Date.parse(res.t); else busy = true;
      }
      out[sys] = { seen: all.length, last: all.length ? iso(all[all.length - 1].t) : null, added, busy };
    }
    await db("rpc/systems_refresh", "POST", {});
    return Response.json(out);
  } catch (e) {
    await db("rec_error", "POST", { venue: "systems", msg: String((e as Error).message).slice(0, 200) }).catch(() => {});
    return Response.json({ error: true }, { status: 500 });
  }
});
