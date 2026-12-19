-- Preserve moderation, payment and event history while allowing a citizen to leave.
alter table public.area_community_bans alter column banned_by drop not null;
alter table public.area_community_bans drop constraint area_community_bans_banned_by_fkey;
alter table public.area_community_bans add constraint area_community_bans_banned_by_fkey
  foreign key (banned_by) references public.profiles(id) on delete set null;

alter table public.area_community_content_actions alter column acted_by drop not null;
alter table public.area_community_content_actions drop constraint area_community_content_actions_acted_by_fkey;
alter table public.area_community_content_actions add constraint area_community_content_actions_acted_by_fkey
  foreign key (acted_by) references public.profiles(id) on delete set null;

alter table public.area_community_invites alter column created_by drop not null;
alter table public.area_community_invites drop constraint area_community_invites_created_by_fkey;
alter table public.area_community_invites add constraint area_community_invites_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.area_events alter column created_by drop not null;
alter table public.area_events drop constraint area_events_created_by_fkey;
alter table public.area_events add constraint area_events_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

alter table public.community_cases
  alter column opened_by drop not null,
  alter column reporter_id drop not null,
  alter column target_user_id drop not null,
  alter column source_report_id drop not null;
alter table public.community_cases drop constraint community_cases_opened_by_fkey;
alter table public.community_cases add constraint community_cases_opened_by_fkey
  foreign key (opened_by) references auth.users(id) on delete set null;
alter table public.community_cases drop constraint community_cases_reporter_id_fkey;
alter table public.community_cases add constraint community_cases_reporter_id_fkey
  foreign key (reporter_id) references auth.users(id) on delete set null;
alter table public.community_cases drop constraint community_cases_target_user_id_fkey;
alter table public.community_cases add constraint community_cases_target_user_id_fkey
  foreign key (target_user_id) references public.profiles(id) on delete set null;
alter table public.community_cases drop constraint community_cases_source_report_id_fkey;
alter table public.community_cases add constraint community_cases_source_report_id_fkey
  foreign key (source_report_id) references public.content_reports(id) on delete set null;

alter table private.area_payment_orders alter column user_id drop not null;
alter table private.area_payment_orders drop constraint area_payment_orders_user_id_fkey;
alter table private.area_payment_orders add constraint area_payment_orders_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

create or replace function public.get_my_account_deletion_preflight()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_blockers text[] := array[]::text[];
  v_storage_count integer := 0;
  v_balance numeric := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage account deletion.';
  end if;

  if exists (select 1 from private.area_admins aa where aa.user_id = v_user_id) then
    v_blockers := array_append(v_blockers, 'Administrator access must be transferred or removed first.');
  end if;

  select coalesce(wa.balance_ac, 0) into v_balance
  from private.wallet_accounts wa where wa.user_id = v_user_id;
  if coalesce(v_balance, 0) <> 0 then
    v_blockers := array_append(v_blockers, 'Your AC balance must be settled to zero before deletion.');
  end if;

  if exists (select 1 from public.agbero_territories t where t.owner_id = v_user_id) then
    v_blockers := array_append(v_blockers, 'Transfer ownership of every territory you own first.');
  end if;

  if exists (select 1 from public.area_communities c where c.created_by = v_user_id) then
    v_blockers := array_append(v_blockers, 'Transfer ownership of every community you created first.');
  end if;

  if exists (
    select 1
    from public.agbero_memberships m
    join public.agbero_territories t on t.id = m.territory_id
    where m.citizen_id = v_user_id
      and m.status = 'inside'
      and t.access_mode = 'tollbound'
      and (
        m.duty_due_ac > m.duty_paid_ac
        or m.recharge_due_ac > m.recharge_paid_ac
        or (m.noncash_obligation is not null and not m.noncash_completed)
        or (m.recharge_obligation is not null and not m.recharge_obligation_completed)
      )
  ) then
    v_blockers := array_append(v_blockers, 'Set the territory to open or settle your outstanding Agbero obligations before deletion.');
  end if;

  if exists (
    select 1 from public.community_cases cc
    where cc.status = 'voting'
      and (cc.opened_by = v_user_id or cc.reporter_id = v_user_id or cc.target_user_id = v_user_id or cc.offended_user_id = v_user_id)
  ) then
    v_blockers := array_append(v_blockers, 'Wait until every active Wolves case involving you is resolved.');
  end if;

  if exists (
    select 1
    from public.community_case_votes cv
    join public.community_cases cc on cc.id = cv.case_id
    where cc.status = 'voting' and cv.voter_id = v_user_id
  ) or exists (
    select 1
    from public.community_case_witness_reports wr
    join public.community_cases cc on cc.id = wr.case_id
    where cc.status = 'voting' and wr.reporter_id = v_user_id
  ) or exists (
    select 1
    from public.community_case_witness_votes wv
    join public.community_cases cc on cc.id = wv.case_id
    where cc.status = 'voting' and wv.voter_id = v_user_id
  ) then
    v_blockers := array_append(v_blockers, 'Finish every active Wolves witness review or jury vote you are participating in.');
  end if;

  if exists (
    select 1 from public.argument_challenges ac
    where ac.status in ('pending', 'active')
      and (ac.challenger_id = v_user_id or ac.challenged_id = v_user_id)
  ) then
    v_blockers := array_append(v_blockers, 'Close or wait for your active Gbas Gbos exchanges.');
  end if;

  if exists (
    select 1 from public.area_territory_challenges tc
    where tc.status = 'open' and tc.challenger_id = v_user_id
  ) or exists (
    select 1
    from public.area_territory_challenge_votes tv
    join public.area_territory_challenges tc on tc.id = tv.challenge_id
    where tc.status = 'open' and tv.voter_id = v_user_id
  ) then
    v_blockers := array_append(v_blockers, 'Wait until territory leadership challenges you are involved in have resolved.');
  end if;

  if exists (
    select 1 from private.area_payment_orders po
    where po.user_id = v_user_id and po.status = 'pending'
  ) then
    v_blockers := array_append(v_blockers, 'Wait for your pending payment to settle or fail.');
  end if;

  select count(*)::integer into v_storage_count
  from storage.objects o
  where o.owner_id = v_user_id::text;

  return jsonb_build_object(
    'ok', cardinality(v_blockers) = 0,
    'blockers', to_jsonb(v_blockers),
    'storage_objects', v_storage_count
  );
end;
$function$;

create or replace function public.get_my_account_storage_objects()
returns table(bucket_id text, name text)
language sql
security definer
set search_path = ''
as $function$
  select o.bucket_id, o.name
  from storage.objects o
  where o.owner_id = auth.uid()::text
    and auth.uid() is not null;
$function$;

create or replace function public.prepare_my_account_deletion()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_preflight jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in to manage account deletion.';
  end if;

  perform 1 from public.profiles p where p.id = v_user_id for update;
  if not found then
    raise exception 'Account profile could not be found.';
  end if;

  v_preflight := public.get_my_account_deletion_preflight();
  if coalesce((v_preflight ->> 'ok')::boolean, false) = false then
    return v_preflight;
  end if;

  if coalesce((v_preflight ->> 'storage_objects')::integer, 0) > 0 then
    return jsonb_build_object('ok', false, 'blockers', jsonb_build_array('Your uploaded files could not be cleared. Retry account deletion or contact support.'));
  end if;

  update public.area_community_bans set banned_by = null where banned_by = v_user_id;
  update public.area_community_content_actions set acted_by = null where acted_by = v_user_id;
  update public.area_community_invites set created_by = null where created_by = v_user_id;

  update public.area_events
  set cancelled_at = case when starts_at > now() then coalesce(cancelled_at, now()) else cancelled_at end,
      created_by = null
  where created_by = v_user_id;

  update public.community_cases cc
  set opened_by = case when cc.opened_by = v_user_id then null else cc.opened_by end,
      reporter_id = case when cc.reporter_id = v_user_id then null else cc.reporter_id end,
      target_user_id = case when cc.target_user_id = v_user_id then null else cc.target_user_id end,
      source_report_id = case
        when cc.source_report_id in (select cr.id from public.content_reports cr where cr.reporter_id = v_user_id) then null
        else cc.source_report_id
      end
  where cc.opened_by = v_user_id
     or cc.reporter_id = v_user_id
     or cc.target_user_id = v_user_id
     or cc.source_report_id in (select cr.id from public.content_reports cr where cr.reporter_id = v_user_id);

  update private.area_payment_orders
  set user_id = null,
      provider_payload = jsonb_build_object('anonymized', true)
  where user_id = v_user_id;

  return jsonb_build_object('ok', true, 'blockers', '[]'::jsonb);
end;
$function$;

revoke all on function public.get_my_account_deletion_preflight() from public, anon;
grant execute on function public.get_my_account_deletion_preflight() to authenticated;
revoke all on function public.get_my_account_storage_objects() from public, anon;
grant execute on function public.get_my_account_storage_objects() to authenticated;
revoke all on function public.prepare_my_account_deletion() from public, anon;
grant execute on function public.prepare_my_account_deletion() to authenticated;
