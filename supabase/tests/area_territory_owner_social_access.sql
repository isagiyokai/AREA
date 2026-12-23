-- Rollback-only integration regression for territory-owner social participation.
begin;

insert into public.profiles(id,area_entry_tier) values
 ('50000000-0000-4000-8000-000000000001','nepo_odogwu'),
 ('50000000-0000-4000-8000-000000000002','lapo_senior');

insert into public.agbero_territories(id,owner_id,active)
values ('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',true);

insert into public.area_communities(id,name,slug,description,created_by,access_mode) values
 ('70000000-0000-4000-8000-000000000001','Open test room','open-test-room','','50000000-0000-4000-8000-000000000002','open'),
 ('70000000-0000-4000-8000-000000000002','Approval test room','approval-test-room','','50000000-0000-4000-8000-000000000002','approval'),
 ('70000000-0000-4000-8000-000000000003','Invite test room','invite-test-room','','50000000-0000-4000-8000-000000000002','invite_only');

insert into public.area_community_invites(token_hash,community_id,expires_at,max_uses,uses_count)
values (
 encode(extensions.digest(convert_to(repeat('a',48),'UTF8'),'sha256'),'hex'),
 '70000000-0000-4000-8000-000000000003',
 now()+interval '1 day',2,0
);

set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);

do $$
declare
  v_created uuid;
  v_request uuid;
  v_redeemed uuid;
  v_invite_uses integer;
  v_owner_messages integer;
begin
  -- Owner cannot enter their own territory, but ownership is sufficient street presence.
  insert into public.area_society_chat_messages(sender_id,body)
  values (auth.uid(),'Territory owner can speak in the Commons.');

  v_created:=public.create_area_community('Founder corner','founder-corner','A place started by the territory owner.');
  if not exists (
    select 1 from public.area_community_members
    where community_id=v_created and user_id=auth.uid() and role='owner'
  ) then raise exception 'Founder community ownership was not recorded.'; end if;

  if not public.join_area_community('70000000-0000-4000-8000-000000000001') then
    raise exception 'Territory owner could not join an open community.';
  end if;

  v_request:=public.request_area_community_join('70000000-0000-4000-8000-000000000002','Please let me in.');
  if not exists (
    select 1 from public.area_community_join_requests
    where id=v_request and user_id=auth.uid()
  ) then raise exception 'Territory owner join request was not recorded.'; end if;

  v_redeemed:=public.redeem_area_community_invite(repeat('a',48));
  if v_redeemed<>'70000000-0000-4000-8000-000000000003'::uuid then
    raise exception 'Territory owner could not redeem a valid community invite.';
  end if;
  select uses_count into v_invite_uses from public.area_community_invites
  where community_id=v_redeemed;
  if v_invite_uses<>1 then raise exception 'Invite use was not recorded exactly once.'; end if;

  perform set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);

  begin
    perform public.create_area_community('Blocked corner','blocked-corner','');
    raise exception 'TEST_EXPECTED_NON_OWNER_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_NON_OWNER_BLOCK' then raise; end if;
    if sqlerrm<>'Enter an active territory before participating in the street.' then
      raise exception 'Unexpected non-owner community creation result: %',sqlerrm;
    end if;
  end;

  begin
    perform public.join_area_community('70000000-0000-4000-8000-000000000001');
    raise exception 'TEST_EXPECTED_NON_OWNER_JOIN_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_NON_OWNER_JOIN_BLOCK' then raise; end if;
    if sqlerrm<>'Enter an active territory before participating in the street.' then
      raise exception 'Unexpected non-owner community join result: %',sqlerrm;
    end if;
  end;

  begin
    perform public.request_area_community_join('70000000-0000-4000-8000-000000000002','');
    raise exception 'TEST_EXPECTED_NON_OWNER_REQUEST_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_NON_OWNER_REQUEST_BLOCK' then raise; end if;
    if sqlerrm<>'Enter an active territory before participating in the street.' then
      raise exception 'Unexpected non-owner join request result: %',sqlerrm;
    end if;
  end;

  begin
    perform public.redeem_area_community_invite(repeat('a',48));
    raise exception 'TEST_EXPECTED_NON_OWNER_INVITE_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_NON_OWNER_INVITE_BLOCK' then raise; end if;
    if sqlerrm<>'Enter an active territory before participating in the street.' then
      raise exception 'Unexpected non-owner invite redemption result: %',sqlerrm;
    end if;
  end;

  begin
    insert into public.area_society_chat_messages(sender_id,body)
    values (auth.uid(),'Non-owner must still enter a territory.');
    raise exception 'TEST_EXPECTED_NON_OWNER_CHAT_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_NON_OWNER_CHAT_BLOCK' then raise; end if;
    if sqlerrm<>'Enter an active territory before participating in the street.' then
      raise exception 'Unexpected non-owner Commons result: %',sqlerrm;
    end if;
  end;

  perform set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
  select count(*) into v_owner_messages from public.area_society_chat_messages
  where sender_id=auth.uid();
  if v_owner_messages<>1 then raise exception 'Owner Commons message was not persisted.'; end if;
end;
$$;

reset role;
insert into public.agbero_memberships(citizen_id,status)
values ('50000000-0000-4000-8000-000000000002','inside');
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);

do $$
begin
  insert into public.area_society_chat_messages(sender_id,body)
  values (auth.uid(),'A citizen inside a territory can still use the Commons.');
  perform public.create_area_community('Member corner','member-corner','A community created by a citizen inside a territory.');
end;
$$;

reset role;
insert into public.citizen_penances(user_id,ends_at)
values ('50000000-0000-4000-8000-000000000001',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);

do $$
begin
  begin
    insert into public.area_society_chat_messages(sender_id,body)
    values (auth.uid(),'Penance must still block the territory owner.');
    raise exception 'TEST_EXPECTED_PENANCE_BLOCK';
  exception when others then
    if sqlerrm='TEST_EXPECTED_PENANCE_BLOCK' then raise; end if;
    if sqlerrm<>'You cannot send messages while serving an active penance.' then
      raise exception 'Unexpected penance result: %',sqlerrm;
    end if;
  end;
end;
$$;

rollback;
