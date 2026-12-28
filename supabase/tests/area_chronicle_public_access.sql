begin;
set local role anon;
do $$
begin
  if public.is_area_admin() is distinct from false then
    raise exception 'Anonymous requests must never be treated as AREA administrators.';
  end if;
  perform count(*) from public.area_chronicle_entries where status='published';
end $$;
rollback;
