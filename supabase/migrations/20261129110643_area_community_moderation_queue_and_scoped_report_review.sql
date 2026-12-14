-- Community moderators can review only post/reply reports within their own community.
create or replace function public.get_area_community_moderation_queue(p_community_id uuid)
returns table(
 report_id uuid,target_type text,target_id uuid,reason text,details text,status text,severity text,
 created_at timestamptz,reporter_username text,target_username text,target_content text,target_post_id uuid
)
language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to view community moderation.'; end if;
 if not exists(
  select 1 from public.area_community_members cm
  where cm.community_id=p_community_id and cm.user_id=v_user and cm.role in ('owner','moderator')
 ) then raise exception 'Only this community’s owner or moderators can review its reports.'; end if;
 return query
 select r.id,r.target_type,r.target_id,r.reason,r.details,r.status,r.severity,r.created_at,
        reporter.username,
        coalesce(post_author.username,reply_author.username),
        coalesce(post_target.content,reply_target.content),
        coalesce(post_target.id,reply_target.post_id)
 from public.content_reports r
 join public.profiles reporter on reporter.id=r.reporter_id
 left join public.posts post_target on r.target_type='post' and post_target.id=r.target_id
 left join public.replies reply_target on r.target_type='reply' and reply_target.id=r.target_id
 left join public.posts scoped_post on scoped_post.id=coalesce(post_target.id,reply_target.post_id)
 left join public.profiles post_author on post_author.id=post_target.author_id
 left join public.profiles reply_author on reply_author.id=reply_target.author_id
 where scoped_post.community_id=p_community_id
   and r.status in ('open','under_review')
 order by r.created_at desc
 limit 100;
end;
$function$;

create or replace function public.moderate_area_community_report(p_community_id uuid,p_report_id uuid,p_status text)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_target_type text;v_target_id uuid;v_post_id uuid;
begin
 if v_user is null then raise exception 'Sign in to moderate community reports.'; end if;
 if p_status not in ('under_review','resolved','dismissed') then raise exception 'Choose a valid report outcome.'; end if;
 if not exists(
  select 1 from public.area_community_members cm
  where cm.community_id=p_community_id and cm.user_id=v_user and cm.role in ('owner','moderator')
 ) then raise exception 'Only this community’s owner or moderators can review its reports.'; end if;
 select r.target_type,r.target_id into v_target_type,v_target_id
 from public.content_reports r where r.id=p_report_id for update;
 if v_target_type is null then raise exception 'Report not found.'; end if;
 if v_target_type='post' then
  select p.id into v_post_id from public.posts p where p.id=v_target_id and p.community_id=p_community_id;
 elsif v_target_type='reply' then
  select rp.post_id into v_post_id from public.replies rp join public.posts p on p.id=rp.post_id
  where rp.id=v_target_id and p.community_id=p_community_id;
 else
  raise exception 'Community moderators can only review reports about posts and replies in this community.';
 end if;
 if v_post_id is null then raise exception 'This report does not belong to this community.'; end if;
 update public.content_reports
 set status=p_status,reviewed_at=now(),reviewed_by=v_user
 where id=p_report_id and status in ('open','under_review');
 if not found then raise exception 'This report has already been reviewed.'; end if;
 return true;
end;
$function$;

revoke all on function public.get_area_community_moderation_queue(uuid) from public,anon;
grant execute on function public.get_area_community_moderation_queue(uuid) to authenticated;
revoke all on function public.moderate_area_community_report(uuid,uuid,text) from public,anon;
grant execute on function public.moderate_area_community_report(uuid,uuid,text) to authenticated;
