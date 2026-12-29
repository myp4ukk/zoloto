create table public.ger_px (t timestamptz primary key, o real not null, h real not null, l real not null, c real not null);
create table public.ger_vol (t timestamptz primary key, v real not null, b real not null, n int not null, lv jsonb not null, big jsonb not null default '[]');
create table public.ger_state (id int primary key check (id = 1), updated_at timestamptz not null, body jsonb not null);
alter table public.ger_px enable row level security;
alter table public.ger_vol enable row level security;
alter table public.ger_state enable row level security;
revoke all on public.ger_px, public.ger_vol, public.ger_state from anon, authenticated;
grant select on public.ger_vol, public.ger_state to anon;
create policy "terminal reads dax volume" on public.ger_vol for select to anon using (true);
create policy "terminal reads ger state" on public.ger_state for select to anon using (true);
comment on table public.ger_px is 'GER40 в шкале индекса DAX (EUR). Старше 30 дней часовые строки, старше недели на момент импорта 5 минут, дальше минутные';
comment on table public.ger_vol is 'Сделки фьючерсов DAX с Eurex (бесплатные данные с задержкой 15 минут), в контрактах FDAX: FDAX 1, FDXM 0.2, FDXS 0.04. b: покупки по правилу тика, это оценка. lv: объём по ценам, big: крупные ордера [мс, цена, объём, сторона]';
create function public.ger_bars(tf text, n int) returns jsonb language sql stable security definer set search_path = '' as $$
with p as (select case tf when '1m' then 60 when '3m' then 180 when '5m' then 300 when '15m' then 900 when '1h' then 3600 when '4h' then 14400 when '1d' then 86400 end s, least(greatest(n, 1), 3000) k),
f as (select now() - make_interval(secs => p.s * p.k * 2.2 + 432000) t0, p.* from p),
x as (select a.*, case when f.s > 3600 then (date_bin(make_interval(secs => f.s), a.t at time zone 'Europe/Berlin', timestamp '2024-01-01')) at time zone 'Europe/Berlin'
  else to_timestamp(floor(extract(epoch from a.t) / f.s) * f.s) end g from public.ger_px a, f where a.t >= f.t0),
b as (select g, (array_agg(o order by t))[1] o, max(h) h, min(l) l, (array_agg(c order by t desc))[1] c from x group by g),
w as (select case when f.s > 3600 then (date_bin(make_interval(secs => f.s), a.t at time zone 'Europe/Berlin', timestamp '2024-01-01')) at time zone 'Europe/Berlin'
  else to_timestamp(floor(extract(epoch from a.t) / f.s) * f.s) end g, sum(a.v) v, sum(a.b) b from public.ger_vol a, f where a.t >= f.t0 group by 1),
z as (select b.*, w.v, w.b vb from b left join w using (g) order by g desc limit (select k from p))
select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from g)::bigint, round(o::numeric, 1), round(h::numeric, 1), round(l::numeric, 1), round(c::numeric, 1), round(v::numeric, 2), round(vb::numeric, 2)) order by g), '[]') from z;
$$;
revoke execute on function public.ger_bars(text, int) from public;
grant execute on function public.ger_bars(text, int) to anon, service_role;
create function public.ger_compact() returns void language sql security definer set search_path = '' as $$
with d as (delete from public.ger_px where t < date_trunc('hour', now()) - interval '35 days' and t >= now() - interval '40 days' returning *)
insert into public.ger_px select date_trunc('hour', t), (array_agg(o order by t))[1], max(h), min(l), (array_agg(c order by t desc))[1] from d group by 1;
delete from public.ger_vol where t < now() - interval '60 days';
$$;
revoke execute on function public.ger_compact() from public, anon, authenticated;
create table public.news_ger40 (date date primary key, updated_at timestamptz not null default now(), body jsonb not null);
alter table public.news_ger40 enable row level security;
revoke all on public.news_ger40 from anon, authenticated;
grant select on public.news_ger40 to anon;
create policy "terminal reads ger40 news" on public.news_ger40 for select to anon using (true);
-- ger_flow(): объём по ценам и крупные сделки за последние торговые сутки, код в миграции ger_flow
-- второе правило «Ждать весь час»
alter table public.ger_trade drop constraint if exists ger_trade_src_check;
alter table public.ger_trade add constraint ger_trade_src_check check (src in ('live','ex','exw','amd','vz','vz2'));
-- вчерашняя зона объёма: оборот акций DAX по часам Берлина и готовая зона на день
create table public.ger_xetra (day date primary key, h jsonb not null, n smallint not null, at timestamptz not null default now());
create table public.ger_zone (day date primary key, zone_day date not null, lo double precision not null, hi double precision not null, mid double precision not null, at timestamptz not null default now());
alter table public.ger_xetra enable row level security; alter table public.ger_zone enable row level security;
revoke all on public.ger_xetra, public.ger_zone from anon, authenticated;
grant select on public.ger_zone to anon; create policy "terminal reads zone" on public.ger_zone for select to anon using (true);

-- ger_hours(): для каждого часа ступень 5 пунктов с наибольшим объёмом фьючерса DAX, [час, цена, объём ступени, объём часа].
-- Разница фьючерса и цены терминала берётся своя для каждого часа. Код в миграции ger_hours_basis
-- пятое правило: зона объёма за 24 часа. ger_xh: оборот завершённых часов сегодня; ger_zone24: зоны с минутой, с которой они действуют; ger_sig24: подсказки до входа для сайта
create table public.ger_xh (day date not null, h smallint not null, v double precision not null, n smallint not null, at timestamptz not null default now(), primary key (day, h));
create table public.ger_zone24 (t timestamptz primary key, day date not null, lo double precision not null, hi double precision not null, est boolean not null default false);
create table public.ger_sig24 (day date primary key, at timestamptz not null default now(), body jsonb not null);
alter table public.ger_xh enable row level security; alter table public.ger_zone24 enable row level security; alter table public.ger_sig24 enable row level security;
revoke all on public.ger_xh, public.ger_zone24, public.ger_sig24 from anon, authenticated;
grant select on public.ger_sig24 to anon; create policy "terminal reads hints" on public.ger_sig24 for select to anon using (true);
alter table public.ger_trade drop constraint if exists ger_trade_src_check;
alter table public.ger_trade add constraint ger_trade_src_check check (src in ('live','ex','exw','amd','vz','vz2','z24','p1','p2'));

-- Свежие зоны объёма для показа на графике (фьючерс DAX): d24 за сутки, day с 9:00 по Киеву. Правила их не используют.
-- Функция public.ger_vzones(), миграция ger_vol_zones.

-- ger_top(t0,t1): 20 пунктов с наибольшим объёмом фьючерса за окно; ger_shelf(): то же за последние закрытые полчаса. Только показ, миграции ger_top и ger_shelf_30m.

-- 29.12: ger_shelf() отдаёт и hist: все закрытые полчаса с 9:00, чтобы подсказка от полок считалась по порядку. Правила и счета её не используют

-- наблюдение за полками в реальном времени (gershelf.ts). В счёт не входит
create table public.ger_shelf_log (t timestamptz not null, k text not null check (k in ('24','30','day')), day date not null, lo double precision, hi double precision, q double precision, v double precision, primary key (t, k));
create table public.ger_shelf_ev (day date not null, k text not null, ctl smallint not null, t timestamptz not null, n smallint not null, side smallint not null, lo double precision not null, hi double precision not null, fr boolean not null, ok smallint, res text, tr jsonb, primary key (day, k, ctl, t));
create index on public.ger_shelf_log (day);
alter table public.ger_shelf_log enable row level security;
alter table public.ger_shelf_ev enable row level security;
revoke all on public.ger_shelf_log, public.ger_shelf_ev from anon, authenticated;
grant all on public.ger_shelf_log, public.ger_shelf_ev to service_role;
-- итог для сайта: s=false настоящие полки, s=true сдвинутые. Счёт с 30.12.2026
create function public.ger_shelf_sum() returns jsonb language sql stable security definer set search_path = '' as $$
select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 's', x.s, 'n', x.n, 'dec', x.dec, 'ok', x.ok, 'tn', x.tn, 'tw', x.tw, 'tr', x.tr, 'on', x.on2, 'or', x.or2, 'days', x.days)), '[]') from (
 select k, ctl > 0 s, count(*) n, count(*) filter (where ok in (0,1)) dec, count(*) filter (where ok = 1) ok, count(distinct day) days,
  count(*) filter (where tr->>'net' is not null) tn, count(*) filter (where (tr->>'net')::float8 > 0) tw, round(coalesce(sum((tr->>'net')::float8), 0)::numeric, 2) tr,
  count(*) filter (where tr->>'neto' is not null) on2, round(coalesce(sum((tr->>'neto')::float8), 0)::numeric, 2) or2
 from public.ger_shelf_ev where day >= '2026-12-30' group by 1, 2) x $$;
revoke execute on function public.ger_shelf_sum() from public;
grant execute on function public.ger_shelf_sum() to anon, authenticated, service_role;
