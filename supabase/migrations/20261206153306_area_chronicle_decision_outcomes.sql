create table public.area_chronicle_decision_outcomes (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null unique references public.area_chronicle_decisions(id) on delete cascade,
  outcome_entry_id uuid not null unique references public.area_chronicle_entries(id) on delete cascade,
  selected_option_index integer not null,
  outcome_text text not null,
  vote_counts bigint[] not null,
  total_votes bigint not null default 0,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.area_chronicle_decision_outcomes enable row level security;
revoke all on public.area_chronicle_decision_outcomes from anon, authenticated;
grant select on public.area_chronicle_decision_outcomes to anon, authenticated;

create policy "Published Chronicle outcomes are public"
on public.area_chronicle_decision_outcomes
for select to anon, authenticated
using (
  exists (
    select 1 from public.area_chronicle_entries e
    where e.id = outcome_entry_id and e.status = 'published'
  )
);

create or replace function public.admin_record_area_chronicle_outcome(
  p_decision_id uuid,
  p_selected_option_index integer,
  p_outcome_text text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_decision public.area_chronicle_decisions;
  v_source public.area_chronicle_entries;
  v_counts bigint[];
  v_total bigint;
  v_max bigint;
  v_outcome_entry_id uuid;
  v_outcome_text text := trim(coalesce(p_outcome_text, ''));
begin
  if not public.is_area_admin() then
    raise exception 'Owner access required.';
  end if;

  select d.* into v_decision
  from public.area_chronicle_decisions d
  where d.id = p_decision_id
  for update;

  if not found then raise exception 'Decision not found.'; end if;
  if v_decision.closes_at is null or v_decision.closes_at > now() then
    raise exception 'This decision must have a closing date that has passed.';
  end if;
  if p_selected_option_index is null
     or p_selected_option_index < 0
     or p_selected_option_index >= cardinality(v_decision.options) then
    raise exception 'Choose a valid decision option.';
  end if;
  if length(v_outcome_text) not between 1 and 3000 then
    raise exception 'Outcome notes must contain 1–3,000 characters.';
  end if;
  if exists (
    select 1 from public.area_chronicle_decision_outcomes o
    where o.decision_id = p_decision_id
  ) then
    raise exception 'An outcome has already been recorded for this decision.';
  end if;

  select
    coalesce(array_agg(coalesce(votes.vote_count, 0)::bigint order by opt.idx), array[]::bigint[]),
    coalesce(sum(coalesce(votes.vote_count, 0)), 0)::bigint
  into v_counts, v_total
  from generate_subscripts(v_decision.options, 1) opt(idx)
  left join (
    select option_index, count(*)::bigint as vote_count
    from public.area_chronicle_decision_votes
    where decision_id = p_decision_id
    group by option_index
  ) votes on votes.option_index = opt.idx - 1;

  select max(vote_count) into v_max
  from unnest(v_counts) as counts(vote_count);

  if coalesce(v_max, 0) = 0 or v_counts[p_selected_option_index + 1] <> v_max then
    raise exception 'The recorded choice must be among the options with the highest vote count.';
  end if;

  select e.* into v_source
  from public.area_chronicle_entries e
  where e.id = v_decision.entry_id and e.status = 'published';

  if not found then raise exception 'The original Chronicle entry is unavailable.'; end if;

  insert into public.area_chronicle_entries
    (title, body, entry_type, status, territory_id, created_by, published_at)
  values
    (
      left('Outcome: ' || v_source.title, 120),
      'Citizen decision: ' || v_decision.options[p_selected_option_index + 1]
        || E'\n\n' || v_outcome_text,
      'outcome', 'published', v_source.territory_id, auth.uid(), now()
    )
  returning id into v_outcome_entry_id;

  insert into public.area_chronicle_decision_outcomes
    (decision_id, outcome_entry_id, selected_option_index, outcome_text, vote_counts, total_votes, recorded_by)
  values
    (p_decision_id, v_outcome_entry_id, p_selected_option_index, v_outcome_text, v_counts, v_total, auth.uid());

  return v_outcome_entry_id;
end;
$function$;

revoke all on function public.admin_record_area_chronicle_outcome(uuid, integer, text) from public, anon;
grant execute on function public.admin_record_area_chronicle_outcome(uuid, integer, text) to authenticated;
