create or replace function public.get_area_admin_overview()
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare v_result jsonb;
begin
 if not public.is_area_admin() then raise exception 'Not authorized.'; end if;
 select jsonb_build_object(
  'citizens',(select count(*) from public.profiles),
  'posts',(select count(*) from public.posts),
  'replies',(select count(*) from public.replies),
  'messages',(select count(*) from public.direct_messages),
  'open_reports',(select count(*) from public.content_reports where status in('open','under_review')),
  'recent_citizens',coalesce((select jsonb_agg(x) from(select p.id,p.username,p.display_name,p.area_class,p.created_at from public.profiles p order by p.created_at desc limit 8)x),'[]'::jsonb),
  'recent_posts',coalesce((select jsonb_agg(x) from(select po.id,po.content,po.created_at,pr.username,pr.display_name from public.posts po join public.profiles pr on pr.id=po.author_id order by po.created_at desc limit 8)x),'[]'::jsonb),
  'reports',coalesce((select jsonb_agg(x) from(
   select r.id,r.target_type,r.target_id,r.reason,r.details,r.status,r.severity,r.created_at,reporter.username reporter_username,target.username target_username,reply.post_id target_post_id
   from public.content_reports r join public.profiles reporter on reporter.id=r.reporter_id
   left join public.profiles target on r.target_type='profile' and target.id=r.target_id
   left join public.replies reply on r.target_type='reply' and reply.id=r.target_id
   where r.status in('open','under_review') order by r.created_at desc limit 20
  )x),'[]'::jsonb),
  'behaviour',jsonb_build_object(
   'active_citizens_7d',(select count(distinct actor_id) from(
    select author_id actor_id from public.posts where created_at>=now()-interval '7 days'
    union select author_id actor_id from public.replies where created_at>=now()-interval '7 days'
   ) activity),
   'posts_7d',(select count(*) from public.posts where created_at>=now()-interval '7 days'),
   'replies_7d',(select count(*) from public.replies where created_at>=now()-interval '7 days'),
   'matured_signup_cohort',(select count(*) from public.profiles where created_at<=now()-interval '7 days'),
   'activated_7d_count',(select count(*) from public.profiles p where p.created_at<=now()-interval '7 days' and (
    exists(select 1 from public.posts po where po.author_id=p.id and po.created_at>=p.created_at and po.created_at<p.created_at+interval '7 days')
    or exists(select 1 from public.replies r where r.author_id=p.id and r.created_at>=p.created_at and r.created_at<p.created_at+interval '7 days'))),
   'retained_days_2_7_count',(select count(*) from public.profiles p where p.created_at<=now()-interval '7 days' and (
    exists(select 1 from public.posts po where po.author_id=p.id and po.created_at>=p.created_at+interval '1 day' and po.created_at<p.created_at+interval '7 days')
    or exists(select 1 from public.replies r where r.author_id=p.id and r.created_at>=p.created_at+interval '1 day' and r.created_at<p.created_at+interval '7 days'))),
   'threads_30d',(select count(*) from public.posts where created_at>=now()-interval '30 days'),
   'multi_participant_threads_30d',(select count(*) from public.posts p where p.created_at>=now()-interval '30 days' and exists(
    select 1 from public.replies r where r.post_id=p.id and r.created_at>=p.created_at and r.author_id<>p.author_id)),
   'replies_on_30d_threads',(select count(*) from public.replies r join public.posts p on p.id=r.post_id where p.created_at>=now()-interval '30 days'),
   'organic_attribution','not_measured'
  )
 ) into v_result;
 return v_result;
end;
$function$

revoke all on function public.get_area_admin_overview() from public, anon;
grant execute on function public.get_area_admin_overview() to authenticated;
