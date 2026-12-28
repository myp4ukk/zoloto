// Оборот 40 акций DAX на Xetra по часам, для вчерашней зоны объёма (правило zona1011-pravilo.md). Источник: Yahoo, без ключа.
// Запуск по расписанию вечером и утром; записывает последние дни целиком, сегодняшний только после закрытия Xetra.
const U = Deno.env.get("SUPABASE_URL")! + "/rest/v1/", KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const S = "ADS AIR ALV BAS BAYN BEI BMW BNR CBK CON DBK DB1 DHL DTE DTG EOAN FME FRE G1A HEI HEN3 HNR1 IFX MBG MRK MTX MUV2 PAH3 QIA RHM RWE SAP G24 SIE ENR SHL SY1 VOW3 VNA ZAL".split(" ");
const db = async (path: string, body: unknown) => {
  const r = await fetch(U + path, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path.split("?")[0]} ${r.status} ${(await r.text()).slice(0, 200)}`);
};
const F = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" }), ber = (ms: number) => { const [day, t] = F.format(ms).split(" "), [h, m] = t.split(":").map(Number); return { day, m: h * 60 + m }; };
Deno.serve(async () => {
  const D: Record<string, { h: Record<string, number>; s: Set<string> }> = {}, bad: string[] = [];
  const one = async (s: string) => {
    for (let k = 0; k < 3; k++) {
      try {
        const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${s}.DE?interval=1h&range=5d`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12e3) });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = (await r.json()).chart.result[0], q = j.indicators.quote[0];
        (j.timestamp as number[]).forEach((t, i) => {
          const b = ber(t * 1e3), e = q.close[i] * q.volume[i]; if (!(e > 0) || b.m < 600 || b.m > 1020 || b.m % 60) return;
          const d = D[b.day] ??= { h: {}, s: new Set() }; d.h[b.m] = (d.h[b.m] || 0) + e; d.s.add(s);
        });
        return;
      } catch { await new Promise((z) => setTimeout(z, 1500 * (k + 1))); }
    }
    bad.push(s);
  };
  try {
    const Q = [...S]; await Promise.all([1, 2, 3, 4].map(async () => { for (let s; (s = Q.shift());) await one(s); }));
    const now = ber(Date.now()), rows = Object.entries(D).filter(([d]) => d < now.day || now.m >= 1075).map(([day, x]) => ({ day, h: x.h, n: x.s.size, at: new Date().toISOString() }));
    if (bad.length > 4 || !rows.length) throw new Error(`Yahoo: нет данных по ${bad.length} акциям из 40`);
    await db("ger_xetra?on_conflict=day", rows);
    return Response.json({ days: rows.map((r) => [r.day, r.n]), bad });
  } catch (e) { await db("rec_error", { venue: "ger-xetra", msg: String((e as Error).message).slice(0, 200) }).catch(() => {}); return Response.json({ error: String((e as Error).message) }, { status: 500 }); }
});
