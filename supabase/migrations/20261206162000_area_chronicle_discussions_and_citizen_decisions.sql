create table if not exists public.area_chronicle_discussions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.area_chronicle_entries(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (length(trim(content)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists area_chronicle_discussions_entry_idx
  on public.area_chronicle_discussions(entry_id, created_at asc);
alter table public.area_chronicle_discussions enable row level security;
revoke all on public.area_chronicle_discussions from public, anon, authenticated;
grant select, insert on public.area_chronicle_discussions to authenticated;
drop policy if exists "Chronicle discussions are public" on public.area_chronicle_discussions;
create policy "Chronicle discussions are public"
  on public.area_chronicle_discussions for select to anon, authenticated using (
    exists (select 1 from public.area_chronicle_entries e where e.id = entry_id and e.status = 'published')
  );
drop policy if exists "Citizens can add their own Chronicle discussion" on public.area_chronicle_discussions;
create policy "Citizens can add their own Chronicle discussion"
  on public.area_chronicle_discussions for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.area_chronicle_entries e where e.id = entry_id and e.status = 'published')
  );

create table if not exists public.area_chronicle_decisions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references public.area_chronicle_entries(id) on delete cascade,
  options text[] not null check (cardinality(options) between 2 and 4),
  closes_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.area_chronicle_decisions enable row level security;
revoke all on public.area_chronicle_decisions from public, anon, authenticated;
grant select on public.area_chronicle_decisions to anon, authenticated;
drop policy if exists "Published Chronicle decisions are visible" on public.area_chronicle_decisions;
create policy "Published Chronicle decisions are visible"
  on public.area_chronicle_decisions for select to anon, authenticated
  using (exists (
    select 1 from public.area_chronicle_entries e
    where e.id = entry_id and e.status = 'published'
  ));

create table if not exists public.area_chronicle_decision_votes (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.area_chronicle_decisions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_index integer not null check (option_index between 0 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (decision_id, user_id)
);
alter table public.area_chronicle_decision_votes enable row level security;
revoke all on public.area_chronicle_decision_votes from public, anon, authenticated;

create or replace function public.admin_publish_area_chronicle_decision(
  p_title text,
  p_body text,
  p_options text[],
  p_closes_at timestamptz default null,
  p_territory_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_entry_id uuid;
  v_options text[];
  v_option text;
begin
  if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
  if length(trim(coalesce(p_title,''))) not between 4 and 120 then raise exception 'Title must be between 4 and 120 characters.'; end if;
  if length(trim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Entry must be between 1 and 5,000 characters.'; end if;
  if coalesce(cardinality(p_options),0) not between 2 and 4 then raise exception 'A decision needs 2–4 options.'; end if;
  v_options := array[]::text[];
  foreach v_option in array p_options loop
    if length(trim(coalesce(v_option,''))) not between 1 and 100 then raise exception 'Each option must contain 1–100 characters.'; end if;
    if lower(trim(v_option)) = any (select array_agg(lower(trim(x))) from unnest(v_options) x) then raise exception 'Decision options must be different.'; end if;
    v_options := array_append(v_options, trim(v_option));
  end loop;
  if p_closes_at is not null and (p_closes_at <= now() or p_closes_at > now() + interval '90 days') then
    raise exception 'Decision closing time must be within the next 90 days.';
  end if;
  if p_territory_id is not null and not exists (
    select 1 from public.agbero_territories t where t.id=p_territory_id and t.active=true
  ) then raise exception 'Choose an active territory.'; end if;
  insert into public.area_chronicle_entries
    (title,body,entry_type,status,territory_id,created_by,published_at)
  values (trim(p_title),trim(p_body),'decision','published',p_territory_id,auth.uid(),now())
  returning id into v_entry_id;
  insert into public.area_chronicle_decisions(entry_id,options,closes_at)
  values(v_entry_id,v_options,p_closes_at);
  return v_entry_id;
end;
$function$;
revoke all on function public.admin_publish_area_chronicle_decision(text,text,text[],timestamptz,uuid) from public,anon;
grant execute on function public.admin_publish_area_chronicle_decision(text,text,text[],timestamptz,uuid) to authenticated;

create or replace function public.get_area_chronicle_decision(p_entry_id uuid)
returns table (
  decision_id uuid,
  options text[],
  closes_at timestamptz,
  vote_counts bigint[],
  total_votes bigint,
  my_vote integer
)
language sql
stable
security definer
set search_path = ''
as $function$
  select d.id, d.options, d.closes_at,
    coalesce((
      select array_agg(coalesce(vt.votes,0)::bigint order by opt.idx)
      from generate_subscripts(d.options,1) opt(idx)
      left join (
        select v.option_index, count(*) as votes
        from public.area_chronicle_decision_votes v
        where v.decision_id=d.id
        group by v.option_index
      ) vt on vt.option_index=opt.idx-1
    ), array[]::bigint[]),
    (select count(*)::bigint from public.area_chronicle_decision_votes v where v.decision_id=d.id),
    (select v.option_index from public.area_chronicle_decision_votes v where v.decision_id=d.id and v.user_id=auth.uid())
  from public.area_chronicle_decisions d
  join public.area_chronicle_entries e on e.id=d.entry_id
  where d.entry_id=p_entry_id and e.status='published';
$function$;
revoke all on function public.get_area_chronicle_decision(uuid) from public;
grant execute on function public.get_area_chronicle_decision(uuid) to anon,authenticated;

create or replace function public.cast_area_chronicle_vote(p_decision_id uuid,p_option_index integer)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_decision public.area_chronicle_decisions;
begin
  if auth.uid() is null then raise exception 'Sign in to take part in this decision.'; end if;
  select d.* into v_decision
  from public.area_chronicle_decisions d
  join public.area_chronicle_entries e on e.id=d.entry_id
  where d.id=p_decision_id and e.status='published';
  if not found then raise exception 'This decision is no longer available.'; end if;
  if v_decision.closes_at is not null and v_decision.closes_at <= now() then raise exception 'Voting has closed.'; end if;
  if p_option_index < 0 or p_option_index >= cardinality(v_decision.options) then raise exception 'Choose a valid option.'; end if;
  insert into public.area_chronicle_decision_votes(decision_id,user_id,option_index)
  values(p_decision_id,auth.uid(),p_option_index)
  on conflict(decision_id,user_id) do update
    set option_index=excluded.option_index,updated_at=now();
end;
$function$;
revoke all on function public.cast_area_chronicle_vote(uuid,integer) from public,anon;
grant execute on function public.cast_area_chronicle_vote(uuid,integer) to authenticated;
