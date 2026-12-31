-- The food list, for search only. Nothing people log is ever stored here.
create extension if not exists pg_trgm with schema extensions;

create table public.foods (
  id text primary key check (id ~ '^[a-z]+-[A-Za-z0-9]+$'), -- the source's own code, such as hpb-F05060020; never changes
  source text not null,
  country text check (country ~ '^[A-Z]{2}$'),              -- null: sold in many countries
  name text not null,
  aka text[] not null default '{}',
  brand text,
  barcode text,
  serving text not null,
  g numeric check (g > 0),                                  -- one serving, in ml where u is 'ml'
  u text check (u = 'ml'),
  kcal numeric not null check (kcal >= 0),                  -- these four are per serving
  p numeric not null default 0 check (p >= 0),
  c numeric not null default 0 check (c >= 0),
  f numeric not null default 0 check (f >= 0),
  names text[] not null,                                    -- name, then aka, as norm() in src/lib/foods.js writes them
  hay text not null                                         -- the same in one line, for the index
);
create index foods_hay on public.foods using gin (hay extensions.gin_trgm_ops);
create index foods_barcode on public.foods (barcode) where barcode is not null;

-- Anyone may read the list. Nobody may change it through the app's key.
alter table public.foods enable row level security;
revoke all on public.foods from anon, authenticated;
grant select on public.foods to anon, authenticated;
create policy "Anyone can read the food list" on public.foods for select to anon, authenticated using (true);

-- Best matches first, scored like matchScore() in src/lib/foods.js. Only when nothing matches does it look for near spellings.
create function public.search_foods(q text, max_rows int default 40)
returns table (id text, name text, aka text[], brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  phrase text := btrim(regexp_replace(lower(left(coalesce(q, ''), 80)), '[^a-z0-9]+', ' ', 'g'));
  words text[];
  longest text;
  n int := least(greatest(coalesce(max_rows, 40), 1), 40);
begin
  if length(phrase) < 2 then return; end if;
  words := (string_to_array(phrase, ' '))[1:8];
  select w into longest from unnest(words) w order by length(w) desc limit 1;

  return query
  select t.id, t.name, t.aka, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f
  from public.foods t
  cross join lateral (
    select max(each.total) as s from unnest(t.names) nm
    cross join lateral (
      select sum(ws.v) as total, min(ws.v) as least from unnest(words) w
      cross join lateral (select case when nm = w then 6 when starts_with(nm, w) then 5 when strpos(nm, ' ' || w) > 0 then 4
        when length(w) > 3 and strpos(nm || ' ', w || ' ') > 0 then 2 else 0 end as v) ws
    ) each where each.least > 0
  ) m
  cross join lateral (
    select max(case when nm = phrase then 20 when starts_with(nm, phrase) then 10 when strpos(nm, phrase) > 0 then 5 else 0 end) as s from unnest(t.names) nm
  ) b
  where t.hay like '%' || longest || '%' and m.s is not null
  order by m.s + b.s - length(t.names[1]) / 100.0 desc, t.name, t.id
  limit n;
  if found or length(phrase) < 4 then return; end if;

  return query
  select t.id, t.name, t.aka, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f
  from public.foods t
  cross join lateral (select extensions.word_similarity(phrase, t.hay) as s) near
  where near.s >= 0.5
  order by near.s desc, length(t.name), t.id
  limit least(n, 10);
end $$;
revoke all on function public.search_foods(text, int) from public;
grant execute on function public.search_foods(text, int) to anon, authenticated;
