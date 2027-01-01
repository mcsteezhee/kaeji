-- Loads pg_trgm in this session: until then Supabase doesn't allow its threshold to be set on a function.
select extensions.similarity('a', 'b');

-- The same search as before, made fast: "like all" can't use the index, so the two longest words are looked up in it first.
-- Every word has to start a word of the name. near: a country code, whose products come first.
create or replace function public.search_products(q text, max_rows int default 20, near text default null)
returns table (id text, name text, brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security definer set search_path = '' set pg_trgm.word_similarity_threshold = 0.65 set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  phrase text := btrim(regexp_replace(lower(left(coalesce(q, ''), 80)), '[^a-z0-9]+', ' ', 'g'));
  starts text[];
  first text; second text;
  n int := least(greatest(coalesce(max_rows, 20), 1), 40);
begin
  if length(phrase) < 3 then return; end if;
  select array_agg('% ' || w || '%' order by length(w) desc) into starts from unnest((string_to_array(phrase, ' '))[1:8]) w;
  first := starts[1]; second := coalesce(starts[2], starts[1]);

  return query
  select t.id, t.name, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f
  from public.products t
  where t.hay like first and t.hay like second and t.hay like all (starts)
  order by (case when t.hay = ' ' || phrase then 6 when starts_with(t.hay, ' ' || phrase || ' ') then 2 when strpos(t.hay || ' ', ' ' || phrase || ' ') > 0 then 1 else 0 end)
    + ln(1 + t.scans) + (case when near = any (t.countries) then 4 else 0 end) - length(t.hay) / 40.0 desc, t.name, t.id
  limit n;
  if found or length(phrase) < 5 then return; end if;

  return query
  select t.id, t.name, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f
  from public.products t
  where phrase operator(extensions.<%) t.hay
  order by extensions.word_similarity(phrase, t.hay) desc, (near = any (t.countries)) is true desc, t.scans desc, t.id
  limit least(n, 10);
end $$;
revoke all on function public.search_products(text, int, text) from public;
grant execute on function public.search_products(text, int, text) to anon, authenticated;
