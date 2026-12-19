create or replace function public.get_community_witness_tallies(p_case_ids uuid[])
returns table(
  case_id uuid,
  total_votes integer,
  support_votes integer,
  oppose_votes integer,
  report_weight integer,
  report_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Sign in to view community witness counts.';
  end if;
  if coalesce(cardinality(p_case_ids), 0) > 50 then
    raise exception 'Request no more than 50 community cases at a time.';
  end if;

  return query
  select
    c.id,
    count(distinct v.voter_id)::integer,
    count(distinct v.voter_id) filter (where v.supports_hearing)::integer,
    count(distinct v.voter_id) filter (where not v.supports_hearing)::integer,
    coalesce(max(r.weighted), 0)::integer,
    coalesce(max(r.reporters), 0)::integer
  from public.community_cases c
  left join public.community_case_witness_votes v on v.case_id = c.id
  left join lateral (
    select
      sum(wr.report_weight) as weighted,
      count(*) as reporters
    from public.community_case_witness_reports wr
    where wr.case_id = c.id
  ) r on true
  where c.id = any(coalesce(p_case_ids, array[]::uuid[]))
  group by c.id;
end;
$function$;
