-- Every Wolves judgment must be authorized by the independent witness stage.
-- The legacy moderator shortcut created a judgment-phase case directly.
create or replace function public.open_community_case(p_report_id uuid,p_ac_penalty bigint default 0)
returns uuid language plpgsql security definer set search_path to ''
as $function$
begin
  raise exception 'Direct Wolves case opening is disabled. Every case must first pass through independent community witness review.';
end;
$function$;
revoke all on function public.open_community_case(uuid,bigint) from public,anon,authenticated;
