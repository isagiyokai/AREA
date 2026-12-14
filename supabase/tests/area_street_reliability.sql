-- Run only on the disposable PostgreSQL 17 CI harness or a disposable Supabase preview branch after applying:
--   20261212161200_area_entry_resume_state.sql
--   20261212190000_area_street_atomic_polls_and_private_social_reads.sql
--   20261212200000_area_reply_idempotency.sql
-- The transaction rolls back every fixture, poll, and reply.

begin;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '50000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'street-rpc@example.invalid', '', now(),
  '{}'::jsonb, '{"username":"street_rpc_test"}'::jsonb, now(), now()
);

insert into public.area_entry_tiers (tier_key, starting_ac)
values ('lapo_senior', 1500);

update public.profiles
set area_entry_tier = 'lapo_senior',
    area_class = 'lapo',
    area_grade = 'Senior Man'
where id = '50000000-0000-4000-8000-000000000001';

insert into private.area_entry_awakening (user_id, ability_key, ability_name, ability_description)
values ('50000000-0000-4000-8000-000000000001', 'street_sense', 'Street Sense', 'Reads the room before acting.');

insert into private.area_entry_encounters (user_id, reward_ac, title, description)
values ('50000000-0000-4000-8000-000000000001', 750, 'Unexpected Encounter', 'A neighbour shares a small reward.');

insert into private.area_admins (user_id)
values ('50000000-0000-4000-8000-000000000001')
on conflict (user_id) do nothing;

alter table public.posts disable trigger user;
alter table public.replies disable trigger user;

insert into public.posts (id, author_id, content)
values (
  '60000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  'Seed post for reply idempotency regression'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '50000000-0000-4000-8000-000000000001', true);

do $$
declare
  v_poll_post_id uuid;
  v_reply_first uuid;
  v_reply_retry uuid;
  v_entry_state jsonb;
  v_count integer;
begin
  v_poll_post_id := public.publish_area_poll(
    'Atomic poll regression fixture',
    array['First option', 'Second option'],
    now() + interval '3 days',
    null
  );

  if not exists (select 1 from public.posts where id = v_poll_post_id) then
    raise exception 'poll RPC did not create its post';
  end if;
  if not exists (select 1 from public.post_polls where post_id = v_poll_post_id) then
    raise exception 'poll RPC did not create its poll row';
  end if;
  select count(*) into v_count
  from public.poll_options po
  join public.post_polls pp on pp.id = po.poll_id
  where pp.post_id = v_poll_post_id;
  if v_count <> 2 then
    raise exception 'poll RPC must create exactly two options; got %', v_count;
  end if;

  select count(*) into v_count from public.posts;
  begin
    perform public.publish_area_poll(
      'Invalid duplicate options poll',
      array['Same', 'same'],
      null,
      null
    );
    raise exception 'expected duplicate poll options to be rejected';
  exception when others then
    if sqlerrm = 'expected duplicate poll options to be rejected' then
      raise;
    end if;
    if sqlerrm <> 'Poll options must be different.' then
      raise exception 'unexpected invalid-poll error: %', sqlerrm;
    end if;
  end;
  if (select count(*) from public.posts) <> v_count then
    raise exception 'invalid poll must not leave a partially-created post';
  end if;

  v_reply_first := public.create_area_reply(
    '60000000-0000-4000-8000-000000000001',
    'Idempotent reply fixture',
    '70000000-0000-4000-8000-000000000001'
  );
  v_reply_retry := public.create_area_reply(
    '60000000-0000-4000-8000-000000000001',
    'Idempotent reply fixture',
    '70000000-0000-4000-8000-000000000001'
  );
  if v_reply_first <> v_reply_retry then
    raise exception 'same reply request must return the same reply ID';
  end if;
  select count(*) into v_count
  from public.replies
  where author_id = auth.uid()
    and client_request_id = '70000000-0000-4000-8000-000000000001';
  if v_count <> 1 then
    raise exception 'idempotent reply retry must create exactly one row; got %', v_count;
  end if;

  begin
    perform public.create_area_reply(
      '60000000-0000-4000-8000-000000000001',
      'Different content for same key',
      '70000000-0000-4000-8000-000000000001'
    );
    raise exception 'expected reused reply key with different content to be rejected';
  exception when others then
    if sqlerrm = 'expected reused reply key with different content to be rejected' then
      raise;
    end if;
    if sqlerrm <> 'This reply request ID was already used for different content.' then
      raise exception 'unexpected reply idempotency error: %', sqlerrm;
    end if;
  end;

  if has_function_privilege('anon', 'public.get_area_entry_state()', 'EXECUTE')
     or has_function_privilege('anon', 'public.publish_area_poll(text,text[],timestamp with time zone,uuid)', 'EXECUTE')
     or has_function_privilege('anon', 'public.create_area_reply(uuid,text,uuid)', 'EXECUTE') then
    raise exception 'anonymous users must not execute authenticated entry/Street RPCs';
  end if;

  if (select prosecdef from pg_proc where oid = 'public.publish_area_poll(text,text[],timestamp with time zone,uuid)'::regprocedure)
     or (select prosecdef from pg_proc where oid = 'public.create_area_reply(uuid,text,uuid)'::regprocedure) then
    raise exception 'poll publishing and reply creation must remain SECURITY INVOKER';
  end if;

  v_entry_state := public.get_area_entry_state();
  if not (v_entry_state ? 'awakening') or not (v_entry_state ? 'roll') then
    raise exception 'entry resume response is missing its stable state keys';
  end if;
  if v_entry_state->'awakening'->>'ability_key' <> 'street_sense' then
    raise exception 'entry resume must restore the citizen ability';
  end if;
  if v_entry_state->'roll'->>'area_grade' <> 'Senior Man'
     or v_entry_state->'roll'->>'starting_ac' <> '1500' then
    raise exception 'entry resume must return the configured Lapo starting AC and grade';
  end if;
  if v_entry_state->'roll'->'encounter'->>'reward_ac' <> '750' then
    raise exception 'entry resume must restore the saved encounter reward';
  end if;
end;
$$;

reset role;
alter table public.posts enable trigger user;
alter table public.replies enable trigger user;

rollback;
