-- More than one food table: at most 30 matches from each, so a big one never crowds out the others, and up to 100 in all.
-- The app puts them in order. Older versions ask for no number and still get 40.
create or replace function public.search_foods(q text, max_rows int default 40)
returns table (id text, name text, aka text[], brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  phrase text := btrim(regexp_replace(lower(left(coalesce(q, ''), 80)), '[^a-z0-9]+', ' ', 'g'));
  words text[];
  longest text;
  n int := least(greatest(coalesce(max_rows, 40), 1), 100);
begin
  if length(phrase) < 2 then return; end if;
  words := (string_to_array(phrase, ' '))[1:8];
  select w into longest from unnest(words) w order by length(w) desc limit 1;

  return query
  select r.id, r.name, r.aka, r.brand, r.serving, r.g, r.u, r.kcal, r.p, r.c, r.f from (
  select t.*, m.s + b.s - length(t.names[1]) / 100.0 as score,
    row_number() over (partition by t.source order by m.s + b.s - length(t.names[1]) / 100.0 desc, t.name, t.id) as place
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
  ) r where r.place <= 30
  order by r.score desc, r.name, r.id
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
