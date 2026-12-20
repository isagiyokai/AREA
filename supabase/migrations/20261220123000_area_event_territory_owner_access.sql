-- Allow a territory owner to host public events on their own ground.
-- Owners cannot create an inside membership in their own territory, so the
-- previous membership-only gate made the founding owner unable to host events.
create or replace function public.create_area_event(
  p_title text,
  p_description text,
  p_event_type text,
  p_starts_at timestamptz,
  p_ends_at timestamptz default null,
  p_location_label text default '',
  p_community_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_title text := btrim(coalesce(p_title,''));
  v_type text := coalesce(p_event_type,'community');
begin
  if v_user is null then raise exception 'Sign in to create an event.'; end if;
  if not exists(select 1 from public.profiles p where p.id=v_user and p.area_entry_tier is not null) then raise exception 'Complete your AREA entry before creating an event.'; end if;
  if exists(select 1 from public.citizen_penances cp where cp.user_id=v_user and cp.ends_at>now()) then raise exception 'You cannot create an event while serving an active penance.'; end if;
  if exists(select 1 from public.agbero_territories t where t.active=true)
    and not exists(select 1 from public.agbero_memberships m where m.citizen_id=v_user and m.status='inside')
    and not exists(select 1 from public.agbero_territories t where t.owner_id=v_user and t.active=true)
  then raise exception 'Enter an active territory before participating in the street.'; end if;
  if char_length(v_title)<4 or char_length(v_title)>80 then raise exception 'Event title must be 4–80 characters.'; end if;
  if char_length(coalesce(p_description,''))>1200 then raise exception 'Event description must be 1,200 characters or fewer.'; end if;
  if v_type not in ('community','watch_party','meetup','hangout','online','campus','other') then raise exception 'Choose a valid event type.'; end if;
  if p_starts_at is null or p_starts_at<=now() then raise exception 'Choose a future start time.'; end if;
  if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'Event end must be after its start.'; end if;
  if char_length(coalesce(p_location_label,''))>160 then raise exception 'Location or meeting link label is too long.'; end if;
  if p_community_id is not null and not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user) then raise exception 'Join the community before creating its event.'; end if;
  insert into public.area_events(title,description,event_type,starts_at,ends_at,location_label,community_id,created_by)
  values(v_title,btrim(coalesce(p_description,'')),v_type,p_starts_at,p_ends_at,btrim(coalesce(p_location_label,'')),p_community_id,v_user)
  returning id into v_id;
  return v_id;
end;
$function$;
revoke all on function public.create_area_event(text,text,text,timestamptz,timestamptz,text,uuid) from public, anon;
grant execute on function public.create_area_event(text,text,text,timestamptz,timestamptz,text,uuid) to authenticated;


-- A completed, owner-assigned non-cash obligation substitutes for the
-- corresponding unpaid AC charge. Do not block exit on the same debt again.
create or replace function public.citizen_leave_agbero_territory(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_membership public.agbero_memberships;
  v_mode text;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  where m.id=p_membership_id and m.citizen_id=auth.uid() and m.status='inside'
  for update;
  if not found then raise exception 'This territory membership is no longer active.'; end if;

  select access_mode into v_mode from public.agbero_territories
  where id=v_membership.territory_id and active=true;
  if v_mode is null then raise exception 'This territory is unavailable.'; end if;

  if v_mode='tollbound' and (
    (v_membership.duty_paid_ac<v_membership.duty_due_ac
      and (v_membership.noncash_obligation is null or not v_membership.noncash_completed))
    or
    (v_membership.recharge_paid_ac<v_membership.recharge_due_ac
      and (v_membership.recharge_obligation is null or not v_membership.recharge_obligation_completed))
  ) then
    raise exception 'This is a tollbound territory. Settle the outstanding duty and recharge, or complete the agreed non-cash obligations, before leaving.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and v_membership.recharge_obligation is not null
     and v_membership.recharge_obligation_completed then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(v_membership.citizen_id,now()) on conflict(citizen_id) do nothing;
  end if;

  update public.agbero_memberships set status='released',released_at=now()
  where id=p_membership_id;
end;
$function$;

create or replace function public.owner_release_agbero_citizen(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_membership public.agbero_memberships;
  v_mode text;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
  for update of m;
  if not found then raise exception 'Only the territory owner can release this citizen.'; end if;

  select access_mode into v_mode from public.agbero_territories
  where id=v_membership.territory_id;
  if v_mode='tollbound' and (
    (v_membership.duty_paid_ac<v_membership.duty_due_ac
      and (v_membership.noncash_obligation is null or not v_membership.noncash_completed))
    or
    (v_membership.recharge_paid_ac<v_membership.recharge_due_ac
      and (v_membership.recharge_obligation is null or not v_membership.recharge_obligation_completed))
  ) then
    raise exception 'This territory is tollbound. The citizen must settle their duties or complete the agreed non-cash obligations before release.';
  end if;

  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and v_membership.recharge_obligation is not null
     and v_membership.recharge_obligation_completed then
    insert into public.debtless_survivor_awards(citizen_id,earned_at)
    values(v_membership.citizen_id,now()) on conflict(citizen_id) do nothing;
  end if;

  update public.agbero_memberships set status='released',released_at=now()
  where id=p_membership_id;
end;
$function$;
