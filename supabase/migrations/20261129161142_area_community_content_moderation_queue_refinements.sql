create or replace function public.moderate_area_community_report_action(p_community_id uuid,p_report_id uuid,p_action text,p_reason text default '')
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();v_role text;v_type text;v_target uuid;v_post_id uuid;v_reason text:=btrim(coalesce(p_reason,''));v_hidden_at timestamptz;
begin
 if v_user is null then raise exception 'Sign in to moderate community content.'; end if;
 if p_action is null or p_action not in ('hide','under_review','resolve','dismiss') then raise exception 'Choose a valid moderation action.'; end if;
 if p_action='hide' and char_length(v_reason) not between 3 and 500 then raise exception 'Give a reason between 3 and 500 characters before hiding content.'; end if;
 perform 1 from public.area_communities c where c.id=p_community_id for update;
 if not found then raise exception 'Community not found.'; end if;
 select cm.role into v_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user;
 if v_role is null or v_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can moderate its content.'; end if;
 select r.target_type,r.target_id into v_type,v_target from public.content_reports r where r.id=p_report_id and r.status in ('open','under_review') for update;
 if v_type is null then raise exception 'This report is no longer open.'; end if;
 if v_type='post' then select p.id,p.community_hidden_at into v_post_id,v_hidden_at from public.posts p where p.id=v_target and p.community_id=p_community_id for update;
 elsif v_type='reply' then select p.id,rp.community_hidden_at into v_post_id,v_hidden_at from public.replies rp join public.posts p on p.id=rp.post_id where rp.id=v_target and p.community_id=p_community_id for update of rp;
 else raise exception 'Only posts and replies can be moderated inside a community.'; end if;
 if v_post_id is null then raise exception 'This report does not belong to this community.'; end if;
 if p_action='hide' then
  if v_hidden_at is not null then raise exception 'This content is already hidden in the community.'; end if;
  if v_type='post' then update public.posts set community_hidden_at=now(),community_hidden_by=v_user,community_hidden_reason=v_reason where id=v_target; else update public.replies set community_hidden_at=now(),community_hidden_by=v_user,community_hidden_reason=v_reason where id=v_target; end if;
  insert into public.area_community_content_actions(community_id,target_type,target_id,action,reason,acted_by) values(p_community_id,v_type,v_target,'hidden',v_reason,v_user);
  update public.content_reports set status='resolved',reviewed_at=now(),reviewed_by=v_user where id=p_report_id;
 elsif p_action='under_review' then update public.content_reports set status='under_review',reviewed_at=now(),reviewed_by=v_user where id=p_report_id;
 elsif p_action='resolve' then update public.content_reports set status='resolved',reviewed_at=now(),reviewed_by=v_user where id=p_report_id;
 else update public.content_reports set status='dismissed',reviewed_at=now(),reviewed_by=v_user where id=p_report_id; end if; return true;
end;$f$;
create or replace function public.get_area_community_hidden_content(p_community_id uuid)
returns table(action_id uuid,target_type text,target_id uuid,content text,author_id uuid,author_username text,hidden_at timestamptz,reason text,hidden_by_username text)
language plpgsql stable security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sign in to view hidden community content.'; end if;
 if not exists(select 1 from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user and cm.role in ('owner','moderator')) then raise exception 'Only this community’s owner or moderators can view hidden content.'; end if;
 return query select distinct on (a.target_type,a.target_id) a.id,a.target_type,a.target_id,coalesce(p.content,r.content),coalesce(p.author_id,r.author_id),author.username,a.created_at,a.reason,moderator.username
 from public.area_community_content_actions a left join public.posts p on a.target_type='post' and p.id=a.target_id left join public.replies r on a.target_type='reply' and r.id=a.target_id left join public.profiles author on author.id=coalesce(p.author_id,r.author_id) left join public.profiles moderator on moderator.id=a.acted_by
 where a.community_id=p_community_id and a.action='hidden' and ((a.target_type='post' and p.community_hidden_at is not null) or (a.target_type='reply' and r.community_hidden_at is not null))
 order by a.target_type,a.target_id,a.created_at desc limit 100;
end;$f$;
