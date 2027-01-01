-- Numbers a shop makes up itself (13 digits from 2, 02, 04, 98 or 99) aren't looked up: another shop may use the same one for other food.
-- Well-known ones, such as Aldi's own products in France, still are.
delete from public.barcodes where lpad(code::text, 13, '0') ~ '^(2|02|04|98|99)';
create or replace function public.find_barcode(code text)
returns table (id text, name text, brand text, serving text, g numeric, u text, kcal numeric, p numeric, c numeric, f numeric)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare full_code text := lpad(find_barcode.code, 13, '0');
begin
  if find_barcode.code is null or find_barcode.code !~ '^[0-9]{8,13}$' then return; end if;
  return query select t.id, t.name, t.brand, t.serving, t.g, t.u, t.kcal, t.p, t.c, t.f from public.products t where t.id = 'off-' || full_code and (t.scans >= 20 or full_code !~ '^(2|02|04|98|99)');
  if found then return; end if;
  return query select 'off-' || full_code, t.name, null::text, case when t.g = 100 then '100 ' || coalesce(t.u, 'g') else '1 serving' end,
    t.g::numeric, t.u, t.kcal::numeric, t.p::numeric, t.c::numeric, t.f::numeric
  from public.barcodes t where t.code = full_code::bigint;
end $$;
