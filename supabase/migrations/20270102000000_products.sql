-- Packaged foods from Open Food Facts, in a table of their own: its licence (ODbL) covers this table and nothing else.
-- Never mix these rows with public.foods. Nothing people log is ever stored here.
create table public.products (
  id text primary key check (id ~ '^off-[0-9]{13}$'),       -- off- and the barcode
  name text not null,                                       -- with the brand in front
  brand text not null,
  serving text not null,
  g numeric not null check (g > 0),                         -- one serving, in ml where u is 'ml'
  u text check (u = 'ml'),
  kcal numeric not null check (kcal >= 0),                  -- these four are per serving
  p numeric not null check (p >= 0),
  c numeric not null check (c >= 0),
  f numeric not null check (f >= 0),
  scans int not null default 0,                             -- how often it was scanned in Open Food Facts: the well-known come first
  countries text[] not null default '{}',
  hay text not null                                         -- a space, then the name as norm() in src/lib/foods.js writes it
);
create index products_hay on public.products using gin (hay extensions.gin_trgm_ops);

-- Only the search below reads it, so nobody can page through the whole table with the app's key.
alter table public.products enable row level security;
revoke all on public.products from anon, authenticated;

-- Every word has to start a word of the name. near: a country code, whose products come first.
create function public.search_products(q text, max_rows int default 20, near text default null)
returns table (id text, name text, brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security definer set search_path = '' set pg_trgm.word_similarity_threshold = 0.65
as $$
#variable_conflict use_column
declare
  phrase text := btrim(regexp_replace(lower(left(coalesce(q, ''), 80)), '[^a-z0-9]+', ' ', 'g'));
  starts text[];
  n int := least(greatest(coalesce(max_rows, 20), 1), 40);
begin
  if length(phrase) < 3 then return; end if;
  select array_agg('% ' || w || '%') into starts from unnest((string_to_array(phrase, ' '))[1:8]) w;

  return query
  select t.id, t.name, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f
  from public.products t
  where t.hay like all (starts)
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
