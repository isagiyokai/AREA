-- AREA production hardening v1.
-- Keep influence calculations under the querying role's RLS context.
ALTER VIEW public.area_citizen_influence SET (security_invoker = true);

-- The court page requests at most 30 cases. Cap public RPC input to prevent
-- authenticated callers from submitting unbounded UUID arrays.
CREATE OR REPLACE FUNCTION public.get_community_case_tallies(p_case_ids uuid[])
RETURNS TABLE(case_id uuid, total_votes integer, uphold_votes integer, dismiss_votes integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to view community vote counts.';
  END IF;
  IF COALESCE(cardinality(p_case_ids), 0) > 50 THEN
    RAISE EXCEPTION 'Request no more than 50 community cases at a time.';
  END IF;

  RETURN QUERY
  SELECT c.id,
         count(v.voter_id)::integer,
         count(v.voter_id) FILTER (WHERE v.uphold)::integer,
         count(v.voter_id) FILTER (WHERE NOT v.uphold)::integer
  FROM public.community_cases c
  LEFT JOIN public.community_case_votes v ON v.case_id = c.id
  WHERE c.id = ANY(COALESCE(p_case_ids, ARRAY[]::uuid[]))
  GROUP BY c.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_community_witness_tallies(p_case_ids uuid[])
RETURNS TABLE(
  case_id uuid,
  total_votes integer,
  support_votes integer,
  oppose_votes integer,
  report_weight integer,
  report_count integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to view community witness counts.';
  END IF;
  IF COALESCE(cardinality(p_case_ids), 0) > 50 THEN
    RAISE EXCEPTION 'Request no more than 50 community cases at a time.';
  END IF;

  RETURN QUERY
  SELECT c.id,
         count(DISTINCT v.voter_id)::integer,
         count(DISTINCT v.voter_id) FILTER (WHERE v.supports_hearing)::integer,
         count(DISTINCT v.voter_id) FILTER (WHERE NOT v.supports_hearing)::integer,
         COALESCE(max(r.weighted), 0)::integer,
         COALESCE(max(r.reporters), 0)::integer
  FROM public.community_cases c
  LEFT JOIN public.community_case_witness_votes v ON v.case_id = c.id
  LEFT JOIN LATERAL (
    SELECT sum(report_weight) AS weighted, count(*) AS reporters
    FROM public.community_case_witness_reports
    WHERE community_case_witness_reports.case_id = c.id
  ) r ON true
  WHERE c.id = ANY(COALESCE(p_case_ids, ARRAY[]::uuid[]))
  GROUP BY c.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_community_case_tallies(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_community_case_tallies(uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.get_community_witness_tallies(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_community_witness_tallies(uuid[]) TO authenticated;

-- These two RPCs intentionally return aggregate counts only; no member identities
-- or individual RSVP rows are exposed. Their SECURITY DEFINER use bypasses the
-- private membership/RSVP row policies solely to calculate public totals.
COMMENT ON FUNCTION public.get_area_community_counts() IS
  'Intentional public aggregate-only endpoint: returns community member totals, never member identities.';
COMMENT ON FUNCTION public.get_area_event_counts() IS
  'Intentional public aggregate-only endpoint: returns event RSVP totals, never RSVP identities.';
COMMENT ON VIEW public.area_citizen_influence IS
  'Public influence metrics calculated with security_invoker=true so source-table RLS remains effective.';
