-- A citizen with an unpaid Agbero recharge must complete the assigned
-- non-cash obligation before the territory owner can release them.
-- The Debtless Survivor achievement is awarded only on that completed release.
create or replace function public.owner_release_agbero_citizen(p_membership_id uuid)
returns void language plpgsql security definer set search_path to ''
as $function$
declare v_membership public.agbero_memberships;
begin
  select m.* into v_membership
  from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
  for update of m;
  if v_membership.id is null then raise exception 'Only the territory owner can release this citizen.'; end if;
  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and (v_membership.recharge_obligation is null or not v_membership.recharge_obligation_completed) then
    raise exception 'Set and complete the non-cash recharge obligation, or have the citizen settle the recharge, before release.';
  end if;
  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac then
    insert into public.citizen_achievements(user_id,achievement_key,title,description,category,earned_at)
    select v_membership.citizen_id,'debtless-survivor','Debtless Survivor',
      'You completed your non-cash Agbero recharge obligation and were released without paying the recharge.',
      'AGBERO',now()
    where not exists(select 1 from public.citizen_achievements
      where user_id=v_membership.citizen_id and achievement_key='debtless-survivor');
  end if;
  update public.agbero_memberships set status='released',released_at=now() where id=p_membership_id;
end;
$function$;
