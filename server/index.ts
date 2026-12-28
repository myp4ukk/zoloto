import { isOpen, RULES, score } from "./rules.js";
import { book, candles, delta, spot } from "./feed.js";
import { NEED, plan, TR, walk } from "./trade.js";
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// deno-lint-ignore no-explicit-any
async function db(path: string, method = "GET", body?: unknown, prefer = "return=minimal"): Promise<any> {
  const r = await fetch(U + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const iso = (t: number) => new Date(t).toISOString();
Deno.serve(async () => {
  const now = Date.now(), slot = Math.floor(now / 3e5) * 3e5;
  try {
    const [c5, h1, d1, b1, tape, news] = await Promise.all([candles("5m", 600), candles("1H", 500), candles("1Dutc", 300), book(),
      db(`tape_min?venue=eq.okx&minute=gte.${iso(now - 4 * 36e5)}&select=minute,buy,sell,is_full&order=minute`), db("news_analysis?select=body&order=date.desc&limit=1")]);
    await new Promise((r) => setTimeout(r, 11000));
    const [b2, sp] = await Promise.all([book(), spot().catch(() => null)]);
    delta(c5, tape);
    const q = score({ c: { "5m": c5, "1h": h1, "1d": d1 }, b1, b2, news: news[0]?.body?.overall ? news[0].body : null });
    if (!q) throw new Error("мало данных для оценки");
    const off = sp ? +(sp - q.price).toFixed(2) : null, open = isOpen(now), side = q.long - q.short >= 2 ? 1 : q.short - q.long >= 2 ? -1 : 0;
    const [prev] = await db(`score_log?rules=eq.${RULES}&open=is.true&ts=gte.${iso(slot - 66e4)}&ts=lt.${iso(slot)}&order=ts.desc&limit=1`);
    let sig = 0;
    if (open && side && prev && prev.side !== side) {
      const near = await db(`score_log?sig=eq.${side}&ts=gt.${iso(slot - 108e5)}&select=ts&limit=1`);
      if (!near.length) sig = side;
    }
    const row = await db("score_log?on_conflict=ts", "POST", { ts: iso(slot), at: iso(now), price: q.price, off, l: q.long, s: q.short, side, sig, items: q.items, open, warn: q.warn, rules: RULES }, "resolution=ignore-duplicates,return=representation");
    if (!row.length) return Response.json({ skip: true });
    // открытые сделки: сначала закрываем, потом решаем, можно ли открыть новую
    const live = await db("vtrade?done=is.false&sys=eq.score&order=ts");
    let busy = false;
    for (const t of live) {
      const m1 = await candles("1m", Math.min(1440, Math.ceil((now - Date.parse(t.ts)) / 6e4) + 2)), res = walk(t, m1.slice(0, -1));
      const done = Object.keys(res).length === 4;
      await db(`vtrade?id=eq.${t.id}`, "PATCH", { res, done });
      if (!res["3_24h"] || !res["5_24h"]) busy = true;
    }
    const s = q.long >= NEED ? 1 : q.short >= NEED ? -1 : 0;
    if (s && open && !q.warn && !busy && prev && (s > 0 ? prev.l : prev.s) < NEED) {
      const p = plan(s, q.price, c5);
      if (p) await db("vtrade", "POST", { ts: iso(Date.now()), side: s, off, ...p, l: q.long, s: q.short, items: q.items, texts: q.texts, rules: RULES + "/" + TR, res: {}, done: false });
    }
    await db("rpc/score_refresh", "POST", {});
    return Response.json({ long: q.long, short: q.short, items: q.items, side, sig, open });
  } catch (e) {
    await db("rec_error", "POST", { venue: "score", msg: String((e as Error).message).slice(0, 200) }).catch(() => {});
    return Response.json({ error: true }, { status: 500 });
  }
});
