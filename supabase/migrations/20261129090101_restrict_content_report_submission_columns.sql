-- Keep moderation-owned fields under the moderation workflow.
-- Citizens may submit report content, but cannot choose review status,
-- severity, reviewer identity, or review timestamps.
begin;

revoke insert on table public.content_reports from authenticated;

grant insert (reporter_id, target_type, target_id, reason, details)
on table public.content_reports to authenticated;

commit;
