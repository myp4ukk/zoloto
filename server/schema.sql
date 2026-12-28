create table public.score_log (ts timestamptz primary key, at timestamptz not null, price double precision not null, l smallint not null, s smallint not null, side smallint not null, sig smallint not null, items text not null, open boolean not null, warn boolean not null, rules text not null);
create index score_log_sig on public.score_log (ts) where sig <> 0;
create table public.vtrade (id bigint generated always as identity primary key, ts timestamptz not null, side smallint not null, entry double precision not null, stop double precision not null, risk double precision not null, l smallint not null, s smallint not null, items text not null, texts jsonb not null, rules text not null, res jsonb not null default '{}', done boolean not null default false);
create table public.score_stats (id int primary key check (id = 1), updated_at timestamptz not null, body jsonb not null);
alter table public.score_log enable row level security;
alter table public.vtrade enable row level security;
alter table public.score_stats enable row level security;
revoke all on public.score_log, public.vtrade, public.score_stats from anon, authenticated;
grant select on public.score_stats to anon;
create policy "terminal reads score stats" on public.score_stats for select to anon using (true);
comment on table public.score_log is 'Оценка ЛОНГ/ШОРТ каждые 5 минут, цена OKX. items: 10 пунктов по порядку, L лонг, S шорт, B обоим, 0 никому. sig: новый сигнал при разнице от 2 баллов, повтор той же стороны не раньше чем через 3 часа';
comment on table public.vtrade is 'Виртуальные сделки, без реальных денег. res: 3_3h, 5_3h (выход через 3 часа), 3_day, 5_day (до конца дня)';
create function public.score_refresh() returns void language sql security definer set search_path = '' as $$
with cur as (select rules from public.score_log order by ts desc limit 1),
r as (select a.* from public.score_log a, cur where a.rules = cur.rules and a.open),
o as (select r.ts, r.side, r.sig, r.price, greatest(r.l, r.s) m, r.l, r.s, h.h, (q.price - r.price) d
  from r cross join (values (1),(2),(3)) h(h) left join r q on q.ts = r.ts + make_interval(hours => h.h)),
sg as (select sig, h, count(*) n, count(d) k, count(*) filter (where sig*d-0.4 > 0) w, avg(sig*d-0.4) a from o where sig <> 0 group by 1,2),
bs as (select x.side sig, h, count(d) k, count(*) filter (where x.side*d-0.4 > 0) w, avg(x.side*d-0.4) a from o cross join (values (1),(-1)) x(side) group by 1,2),
bk as (select case when m >= 7 then 3 when m >= 5 then 2 else 1 end b, h, count(d) k, count(*) filter (where side*d-0.4 > 0) w, avg(side*d-0.4) a from o where side <> 0 group by 1,2),
tr as (select t.* from public.vtrade t, cur where t.rules = cur.rules),
tv as (select v.v, count(*) filter (where t.res ? v.v) n, count(*) filter (where (t.res->v.v->>'r')::float8 > 0) w, coalesce(sum((t.res->v.v->>'r')::float8),0) r,
  10000*exp(coalesce(sum(ln(greatest(0.5, 1+0.01*(t.res->v.v->>'r')::float8))),0)) bal from (values ('3_3h'),('5_3h'),('3_day'),('5_day')) v(v) left join tr t on true group by 1)
insert into public.score_stats select 1, now(), jsonb_build_object('rules',(select rules from cur),'since',(select min(a.ts) from public.score_log a, cur where a.rules=cur.rules),'rows',(select count(*) from r),
 'last',(select to_jsonb(x) from (select ts,price,l,s,side,items,open,warn from public.score_log order by ts desc limit 1) x),
 'signals',(select coalesce(jsonb_agg(to_jsonb(sg)),'[]') from sg),'base',(select coalesce(jsonb_agg(to_jsonb(bs)),'[]') from bs),'buckets',(select coalesce(jsonb_agg(to_jsonb(bk)),'[]') from bk),
 'recent',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select ts,sig,price,l,s,(array_agg(d order by h)) d from o where sig<>0 group by ts,sig,price,l,s order by ts desc limit 20) x),
 'totals',(select jsonb_object_agg(v,to_jsonb(tv)) from tv),'trades',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from tr order by ts desc limit 50) x))
on conflict (id) do update set updated_at = excluded.updated_at, body = excluded.body;
$$;
revoke execute on function public.score_refresh() from public, anon, authenticated;
grant execute on function public.score_refresh() to service_role;
-- системы 2 и 3 (миграция systems_2_3)
alter table public.vtrade add column sys text not null default 'score', alter column l drop not null, alter column s drop not null, alter column items drop not null, alter column texts drop not null;
create unique index vtrade_sys_ts on public.vtrade (sys, ts);
comment on column public.vtrade.sys is 'score: вход от 7 баллов; samples: вход по образцам; h4m15: снятие H4, слом и FVG M15. У samples и h4m15 исход в res.main, off это поправка к шкале спота';
create table public.systems_stats (id int primary key check (id = 1), updated_at timestamptz not null, body jsonb not null);
alter table public.systems_stats enable row level security;
revoke all on public.systems_stats from anon, authenticated;
grant select on public.systems_stats to anon;
create policy "terminal reads systems stats" on public.systems_stats for select to anon using (true);
create function public.systems_refresh() returns void language sql security definer set search_path = '' as $$
with cur as (select rules || '/t2' rules from public.score_log order by ts desc limit 1),
t as (select v.*, case when v.sys = 'score' then v.res->'3_24h' else v.res->'main' end x from public.vtrade v
  where (v.sys = 'score' and v.rules = (select rules from cur)) or (v.sys = 'samples' and v.rules = 'samples-1') or (v.sys = 'h4m15' and v.rules = 'h4m15-1')),
c as (select sys, (x->>'r')::float8 r, row_number() over (partition by sys order by (x->>'t')::timestamptz, id) i from t where x is not null),
q as (select c.*, sum(r) over (partition by sys order by i) cum from c),
p as (select q.*, greatest(0, max(cum) over (partition by sys order by i)) pk from q),
k as (select sys, count(*) n, count(*) filter (where r > 0) w, avg(r) a, sum(r) r, max(pk - cum) dd, 10000*exp(sum(ln(greatest(0.5, 1 + 0.01*r)))) bal from p group by sys)
insert into public.systems_stats select 1, now(), jsonb_build_object(
 'totals', (select jsonb_object_agg(s.v, jsonb_build_object('n', coalesce(k.n,0), 'w', coalesce(k.w,0), 'a', k.a, 'r', coalesce(k.r,0), 'dd', coalesce(k.dd,0), 'bal', coalesce(k.bal,10000))) from (values ('score'),('samples'),('h4m15')) s(v) left join k on k.sys = s.v),
 'trades', (select coalesce(jsonb_agg(to_jsonb(q) order by q.ts desc), '[]') from (select sys, ts, side, entry, stop, risk, off, x res from (select t.*, row_number() over (partition by sys order by ts desc) z from t where sys <> 'score') t where z <= 30) q))
on conflict (id) do update set updated_at = excluded.updated_at, body = excluded.body;
$$;
revoke execute on function public.systems_refresh() from public, anon, authenticated;
grant execute on function public.systems_refresh() to service_role;
