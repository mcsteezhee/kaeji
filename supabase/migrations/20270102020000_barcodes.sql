-- More packaged foods from Open Food Facts, found only by their barcode: too many, and too little known, for the food search.
-- Its licence (ODbL) covers this table, as it does public.products. Nothing people scan or log is ever stored here.
create table public.barcodes (
  code bigint primary key check (code > 0 and code < 10000000000000),
  name text not null,                                       -- with the brand in front
  g real not null check (g > 0),                            -- one serving, in ml where u is 'ml'
  u text check (u = 'ml'),
  kcal smallint not null check (kcal >= 0),                 -- these four are per serving
  p real not null check (p >= 0),
  c real not null check (c >= 0),
  f real not null check (f >= 0)
);

-- Only the function below reads it, so nobody can page through the whole table with the app's key.
alter table public.barcodes enable row level security;
revoke all on public.barcodes from anon, authenticated;

-- The product with this barcode (8 to 13 digits), if there is one.
create function public.find_barcode(code text)
returns table (id text, name text, brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare full_code text := lpad(find_barcode.code, 13, '0');
begin
  if find_barcode.code is null or find_barcode.code !~ '^[0-9]{8,13}$' then return; end if;
  return query select t.id, t.name, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f from public.products t where t.id = 'off-' || full_code;
  if found then return; end if;
  return query select 'off-' || full_code, t.name, null::text, case when t.g = 100 then '100 ' || coalesce(t.u, 'g') else '1 serving' end,
    t.g::numeric, t.u, t.kcal::numeric, t.p::numeric, t.c::numeric, t.f::numeric
  from public.barcodes t where t.code = full_code::bigint;
end $$;
revoke all on function public.find_barcode(text) from public;
grant execute on function public.find_barcode(text) to anon, authenticated;
