CREATE OR REPLACE FUNCTION public.owner_set_agbero_obligation(p_membership_id uuid, p_obligation text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_membership public.agbero_memberships;
begin
  if p_obligation is null or length(btrim(p_obligation))<3 then
    raise exception 'Describe the non-cash obligation.';
  end if;

  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id
    and m.status='inside'
    and t.owner_id=auth.uid()
    and m.duty_paid_ac<m.duty_due_ac
  for update of m;

  if not found then
    raise exception 'Only the territory owner can assign a non-cash obligation to an unpaid citizen.';
  end if;

  update public.agbero_memberships
  set noncash_obligation=left(btrim(p_obligation),240),
      noncash_completed=false
  where id=p_membership_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.owner_complete_agbero_obligation(p_membership_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_membership public.agbero_memberships;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id
    and m.status='inside'
    and t.owner_id=auth.uid()
    and m.noncash_obligation is not null
  for update of m;

  if not found then
    raise exception 'Only the territory owner can confirm an assigned obligation.';
  end if;

  update public.agbero_memberships
  set noncash_completed=true
  where id=p_membership_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.owner_set_agbero_recharge_obligation(p_membership_id uuid, p_obligation text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_membership public.agbero_memberships;
begin
  if p_obligation is null or length(btrim(p_obligation))<3 then
    raise exception 'Describe the non-cash recharge obligation.';
  end if;

  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id
    and m.status='inside'
    and t.owner_id=auth.uid()
    and m.recharge_paid_ac<m.recharge_due_ac
  for update of m;

  if not found then
    raise exception 'Only the territory owner can assign an obligation for an unpaid recharge.';
  end if;

  update public.agbero_memberships
  set recharge_obligation=left(btrim(p_obligation),240),
      recharge_obligation_completed=false
  where id=p_membership_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.owner_complete_agbero_recharge_obligation(p_membership_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_membership public.agbero_memberships;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id
    and m.status='inside'
    and t.owner_id=auth.uid()
    and m.recharge_paid_ac<m.recharge_due_ac
    and m.recharge_obligation is not null
  for update of m;

  if not found then
    raise exception 'Only the territory owner can confirm an assigned recharge obligation.';
  end if;

  update public.agbero_memberships
  set recharge_obligation_completed=true
  where id=p_membership_id;
end;
$function$;
