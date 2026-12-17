begin;

insert into public.posts(id,community_id,community_hidden_at,created_at) values
 ('10000000-0000-4000-8000-000000000001',null,null,now()-interval '7 days'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',null,now()-interval '1 day'),
 ('10000000-0000-4000-8000-000000000003',null,now()-interval '1 hour',now()-interval '1 day'),
 ('10000000-0000-4000-8000-000000000004',null,null,now()-interval '1 day'),
 ('10000000-0000-4000-8000-000000000005',null,null,now()-interval '2 days');

insert into public.replies(id,post_id,community_hidden_at,created_at) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,now()-interval '1 hour'),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',null,now()-interval '2 hours'),
 ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',now()-interval '1 hour',now()-interval '3 hours'),
 ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002',null,now()-interval '1 hour'),
 ('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002',null,now()-interval '2 hours'),
 ('30000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000003',null,now()-interval '1 hour'),
 ('30000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000004',null,now()-interval '3 days'),
 ('30000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000005',null,now()-interval '30 minutes'),
 ('30000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000005',null,now()-interval '40 minutes'),
 ('30000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000005',null,now()-interval '50 minutes');

insert into public.post_reactions(id,post_id,created_at) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',now()-interval '1 hour'),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',now()-interval '1 hour'),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003',now()-interval '1 hour'),
 ('40000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000005',now()-interval '20 minutes'),
 ('40000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000005',now()-interval '30 minutes'),
 ('40000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000005',now()-interval '40 minutes'),
 ('40000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000004',now()-interval '3 days');

set local role anon;
do $public$
declare
  v_count integer;
  v_top uuid;
  v_replies bigint;
  v_reactions bigint;
begin
  select count(*) into v_count
  from public.get_area_street_pulse(array[
    '10000000-0000-4000-8000-000000000001'::uuid,
    '10000000-0000-4000-8000-000000000002'::uuid,
    '10000000-0000-4000-8000-000000000003'::uuid,
    '10000000-0000-4000-8000-000000000004'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid
  ], 3);
  if v_count <> 2 then raise exception 'Expected two public conversations with recent visible activity, got %.',v_count; end if;

  select post_id into v_top
  from public.get_area_street_pulse(array[
    '10000000-0000-4000-8000-000000000001'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid
  ], 1);
  if v_top <> '10000000-0000-4000-8000-000000000005' then raise exception 'Most active conversation was not ranked first.'; end if;

  select reply_count,reaction_count into v_replies,v_reactions
  from public.get_area_street_pulse(array[
    '10000000-0000-4000-8000-000000000001'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid
  ], 5)
  where post_id='10000000-0000-4000-8000-000000000005';
  if v_replies <> 3 or v_reactions <> 3 then raise exception 'Recent counts are incorrect: replies %, reactions %.',v_replies,v_reactions; end if;

  if exists (
    select 1 from public.get_area_street_pulse(array[
      '10000000-0000-4000-8000-000000000002'::uuid,
      '10000000-0000-4000-8000-000000000003'::uuid
    ], 5)
  ) then raise exception 'Private or hidden posts leaked into the public Street Pulse.'; end if;
end;
$public$;
reset role;

do $limits$
begin
  if (select count(*) from public.get_area_street_pulse(null,3)) <> 0 then
    raise exception 'Null post ID input should return no rows.';
  end if;

  begin
    perform * from public.get_area_street_pulse(array_fill('10000000-0000-4000-8000-000000000001'::uuid,array[101]),3);
    raise exception 'More than 100 post IDs were accepted.';
  exception when others then
    if sqlerrm = 'More than 100 post IDs were accepted.' then raise; end if;
    if sqlerrm not like 'Street pulse accepts at most 100 post IDs.%' then raise; end if;
  end;
end;
$limits$;

do $security$
declare
  v_security_definer boolean;
  v_config text[];
begin
  select prosecdef,proconfig into v_security_definer,v_config
  from pg_proc where oid='public.get_area_street_pulse(uuid[],integer)'::regprocedure;
  if v_security_definer then raise exception 'Street Pulse must remain SECURITY INVOKER.'; end if;
  if not ('search_path=""'=any(v_config)) then raise exception 'Street Pulse must use an empty search_path.'; end if;
  if not has_function_privilege('anon','public.get_area_street_pulse(uuid[],integer)','EXECUTE') then raise exception 'Anonymous visitors need public pulse access.'; end if;
  if not has_function_privilege('authenticated','public.get_area_street_pulse(uuid[],integer)','EXECUTE') then raise exception 'Signed-in citizens need pulse access.'; end if;
end;
$security$;

rollback;
