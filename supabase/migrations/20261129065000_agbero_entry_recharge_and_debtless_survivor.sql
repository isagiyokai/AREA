-- Agbero entry recharge is separate from owner-controlled stamp duty.
alter table public.agbero_memberships
  add column if not exists recharge_due_ac bigint not null default 500,
  add column if not exists recharge_paid_ac bigint not null default 0,
  add column if not exists recharge_obligation text,
  add column if not exists recharge_obligation_completed boolean not null default false;

insert into public.area_economy_settings(setting_key, setting_value)
values ('agbero_recharge_ac', 500), ('agbero_area_share_percent', 0)
on conflict (setting_key) do update
set setting_value = case
  when excluded.setting_key = 'agbero_area_share_percent' then 0
  else public.area_economy_settings.setting_value
end;

create or replace function public.agbero_enter_territory(p_territory_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid(); v_territory public.agbero_territories;
  v_balance bigint:=0; v_recharge_due bigint:=500; v_recharge_paid bigint:=0;
  v_duty_paid bigint:=0; v_area_share bigint:=0; v_owner_share bigint:=0;
  v_share_pct bigint:=0; v_membership uuid;
begin
  if v_user is null then raise exception 'Sign in before entering a territory.'; end if;
  if exists(select 1 from public.agbero_memberships where citizen_id=v_user and status='inside') then
    raise exception 'You are already inside a territory. The owner must release you before you can move on.';
  end if;
  select * into v_territory from public.agbero_territories where id=p_territory_id and active=true;
  if v_territory.id is null then raise exception 'This territory is unavailable.'; end if;
  if v_territory.owner_id=v_user then raise exception 'You cannot be held inside your own territory.'; end if;
  select coalesce(setting_value,500) into v_recharge_due from public.area_economy_settings where setting_key='agbero_recharge_ac';
  v_recharge_due:=greatest(0,coalesce(v_recharge_due,500));
  select setting_value into v_share_pct from public.area_economy_settings where setting_key='agbero_area_share_percent';
  v_share_pct:=greatest(0,least(100,coalesce(v_share_pct,0)));
  insert into private.wallet_accounts(user_id,balance_ac) values(v_user,0) on conflict(user_id) do nothing;
  perform 1 from private.wallet_accounts where user_id=v_user for update;
  select balance_ac into v_balance from private.wallet_accounts where user_id=v_user;
  -- One 500 AC (₦10-equivalent) recharge per entry; inability to pay does not block entry.
  if v_recharge_due=0 or v_balance>=v_recharge_due then
    if v_recharge_due>0 then
      update private.wallet_accounts set balance_ac=balance_ac-v_recharge_due,updated_at=now() where user_id=v_user;
      insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
      values(v_user,v_recharge_due,'fee','Agbero entry recharge: '||v_territory.name);
      v_recharge_paid:=v_recharge_due; v_balance:=v_balance-v_recharge_due;
    end if;
  end if;
  -- Stamp duty is a separate owner-set charge and is settled only when fully affordable.
  if v_territory.stamp_duty_ac>0 and v_balance>=v_territory.stamp_duty_ac then
    v_duty_paid:=v_territory.stamp_duty_ac;
    v_area_share:=floor(v_duty_paid*v_share_pct/100.0)::bigint;
    v_owner_share:=v_duty_paid-v_area_share;
    update private.wallet_accounts set balance_ac=balance_ac-v_duty_paid,updated_at=now() where user_id=v_user;
    if v_owner_share>0 then
      insert into private.wallet_accounts(user_id,balance_ac) values(v_territory.owner_id,0) on conflict(user_id) do nothing;
      update private.wallet_accounts set balance_ac=balance_ac+v_owner_share,updated_at=now() where user_id=v_territory.owner_id;
      insert into private.ac_ledger(from_user_id,to_user_id,amount_ac,transaction_type,note)
      values(v_user,v_territory.owner_id,v_owner_share,'fee','Agbero stamp duty: '||v_territory.name);
    end if;
    if v_area_share>0 then
      insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
      values(v_user,v_area_share,'fee','AREA share of Agbero stamp duty: '||v_territory.name);
    end if;
    v_balance:=v_balance-v_duty_paid;
  end if;
  insert into public.agbero_memberships(territory_id,citizen_id,duty_due_ac,duty_paid_ac,recharge_due_ac,recharge_paid_ac)
  values(p_territory_id,v_user,v_territory.stamp_duty_ac,v_duty_paid,v_recharge_due,v_recharge_paid)
  returning id into v_membership;
  return jsonb_build_object('membership_id',v_membership,'territory',v_territory.name,
    'duty_due_ac',v_territory.stamp_duty_ac,'duty_paid_ac',v_duty_paid,
    'recharge_due_ac',v_recharge_due,'recharge_paid_ac',v_recharge_paid,'balance_ac',v_balance);
end;
$function$;

create or replace function public.pay_agbero_recharge(p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid:=auth.uid(); v_membership public.agbero_memberships;
  v_due bigint; v_balance bigint; v_territory_name text;
begin
  if v_user is null then raise exception 'Sign in to pay the Agbero recharge.'; end if;
  select * into v_membership from public.agbero_memberships
  where id=p_membership_id and citizen_id=v_user and status='inside' for update;
  if v_membership.id is null then raise exception 'This territory membership is no longer active.'; end if;
  v_due:=v_membership.recharge_due_ac-v_membership.recharge_paid_ac;
  if v_due<=0 then raise exception 'Your Agbero recharge is already settled.'; end if;
  insert into private.wallet_accounts(user_id,balance_ac) values(v_user,0) on conflict(user_id) do nothing;
  perform 1 from private.wallet_accounts where user_id=v_user for update;
  select balance_ac into v_balance from private.wallet_accounts where user_id=v_user;
  if v_balance<v_due then raise exception 'You need % AC to settle the Agbero recharge. Your wallet has % AC.',v_due,v_balance; end if;
  select name into v_territory_name from public.agbero_territories where id=v_membership.territory_id;
  update private.wallet_accounts set balance_ac=balance_ac-v_due,updated_at=now() where user_id=v_user;
  insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
  values(v_user,v_due,'fee','Agbero entry recharge: '||coalesce(v_territory_name,'territory'));
  update public.agbero_memberships set recharge_paid_ac=recharge_due_ac,
    recharge_obligation=null,recharge_obligation_completed=false where id=p_membership_id;
  return jsonb_build_object('paid_ac',v_due,'balance_ac',v_balance-v_due);
end;
$function$;

create or replace function public.owner_set_agbero_recharge_obligation(p_membership_id uuid,p_obligation text)
returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists(select 1 from public.agbero_memberships m join public.agbero_territories t on t.id=m.territory_id
    where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
      and m.recharge_paid_ac<m.recharge_due_ac) then
    raise exception 'Only the territory owner can assign an obligation for an unpaid recharge.';
  end if;
  if p_obligation is null or length(btrim(p_obligation))<3 then raise exception 'Describe the non-cash recharge obligation.'; end if;
  update public.agbero_memberships set recharge_obligation=left(btrim(p_obligation),240),
    recharge_obligation_completed=false where id=p_membership_id;
end;
$function$;

create or replace function public.owner_complete_agbero_recharge_obligation(p_membership_id uuid)
returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not exists(select 1 from public.agbero_memberships m join public.agbero_territories t on t.id=m.territory_id
    where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
      and m.recharge_paid_ac<m.recharge_due_ac and m.recharge_obligation is not null) then
    raise exception 'Only the territory owner can confirm an assigned recharge obligation.';
  end if;
  update public.agbero_memberships set recharge_obligation_completed=true where id=p_membership_id;
end;
$function$;

create or replace function public.owner_release_agbero_citizen(p_membership_id uuid)
returns void language plpgsql security definer set search_path to ''
as $function$
declare v_membership public.agbero_memberships;
begin
  select m.* into v_membership from public.agbero_memberships m
  join public.agbero_territories t on t.id=m.territory_id
  where m.id=p_membership_id and m.status='inside' and t.owner_id=auth.uid()
  for update of m;
  if v_membership.id is null then raise exception 'Only the territory owner can release this citizen.'; end if;
  if v_membership.recharge_paid_ac<v_membership.recharge_due_ac
     and v_membership.recharge_obligation is not null and v_membership.recharge_obligation_completed then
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

create or replace function public.pay_agbero_duty(p_membership_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_user uuid:=auth.uid(); v_membership public.agbero_memberships;
  v_territory public.agbero_territories; v_due bigint; v_balance bigint;
  v_area_share bigint; v_owner_share bigint; v_share_pct bigint:=0;
begin
  if v_user is null then raise exception 'Sign in to pay your stamp duty.'; end if;
  select * into v_membership from public.agbero_memberships
  where id=p_membership_id and citizen_id=v_user and status='inside' for update;
  if v_membership.id is null then raise exception 'This territory membership is no longer active.'; end if;
  v_due:=v_membership.duty_due_ac-v_membership.duty_paid_ac;
  if v_due<=0 then raise exception 'Your stamp duty is already settled.'; end if;
  select * into v_territory from public.agbero_territories where id=v_membership.territory_id;
  select setting_value into v_share_pct from public.area_economy_settings where setting_key='agbero_area_share_percent';
  v_share_pct:=greatest(0,least(100,coalesce(v_share_pct,0)));
  insert into private.wallet_accounts(user_id,balance_ac) values(v_user,0) on conflict(user_id) do nothing;
  perform 1 from private.wallet_accounts where user_id=v_user for update;
  select balance_ac into v_balance from private.wallet_accounts where user_id=v_user;
  if v_balance<v_due then raise exception 'You need % AC to settle the remaining duty. Your wallet has % AC.',v_due,v_balance; end if;
  v_area_share:=floor(v_due*v_share_pct/100.0)::bigint; v_owner_share:=v_due-v_area_share;
  update private.wallet_accounts set balance_ac=balance_ac-v_due,updated_at=now() where user_id=v_user;
  if v_owner_share>0 then
    insert into private.wallet_accounts(user_id,balance_ac) values(v_territory.owner_id,0) on conflict(user_id) do nothing;
    update private.wallet_accounts set balance_ac=balance_ac+v_owner_share,updated_at=now() where user_id=v_territory.owner_id;
    insert into private.ac_ledger(from_user_id,to_user_id,amount_ac,transaction_type,note)
    values(v_user,v_territory.owner_id,v_owner_share,'fee','Agbero stamp duty: '||v_territory.name);
  end if;
  if v_area_share>0 then
    insert into private.ac_ledger(from_user_id,amount_ac,transaction_type,note)
    values(v_user,v_area_share,'fee','AREA share of Agbero stamp duty: '||v_territory.name);
  end if;
  update public.agbero_memberships set duty_paid_ac=duty_due_ac where id=p_membership_id;
  return jsonb_build_object('paid_ac',v_due,'balance_ac',v_balance-v_due);
end;
$function$;

revoke all on function public.pay_agbero_recharge(uuid) from public,anon;
revoke all on function public.owner_set_agbero_recharge_obligation(uuid,text) from public,anon;
revoke all on function public.owner_complete_agbero_recharge_obligation(uuid) from public,anon;
grant execute on function public.pay_agbero_recharge(uuid) to authenticated;
grant execute on function public.owner_set_agbero_recharge_obligation(uuid,text) to authenticated;
grant execute on function public.owner_complete_agbero_recharge_obligation(uuid) to authenticated;
