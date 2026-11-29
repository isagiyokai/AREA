-- Community-scoped content hiding, restoration and moderation audit history.
alter table public.posts add column if not exists community_hidden_at timestamptz, add column if not exists community_hidden_by uuid references public.profiles(id) on delete set null, add column if not exists community_hidden_reason text;
alter table public.replies add column if not exists community_hidden_at timestamptz, add column if not exists community_hidden_by uuid references public.profiles(id) on delete set null, add column if not exists community_hidden_reason text;
alter table public.posts add constraint posts_community_hidden_reason_length check(community_hidden_reason is null or char_length(community_hidden_reason)<=500);
alter table public.replies add constraint replies_community_hidden_reason_length check(community_hidden_reason is null or char_length(community_hidden_reason)<=500);
create table public.area_community_content_actions(id uuid primary key default gen_random_uuid(),community_id uuid not null references public.area_communities(id) on delete cascade,target_type text not null check(target_type in ('post','reply')),target_id uuid not null,action text not null check(action in ('hidden','restored')),reason text not null check(char_length(reason) between 3 and 500),acted_by uuid not null references public.profiles(id) on delete restrict,created_at timestamptz not null default now());
create index area_community_content_actions_history on public.area_community_content_actions(community_id,created_at desc);
alter table public.area_community_content_actions enable row level security;
revoke all on table public.area_community_content_actions from public,anon,authenticated;
drop policy if exists "Posts readable by community access rules" on public.posts;
create policy "Posts readable by community access rules" on public.posts for select to anon,authenticated using (
 (community_id is null or exists(select 1 from public.area_communities c where c.id=posts.community_id and (c.access_mode<>'invite_only' or exists(select 1 from public.area_community_members cm where cm.community_id=c.id and cm.user_id=(select auth.uid())))))
 and (community_hidden_at is null or author_id=(select auth.uid()) or exists(select 1 from public.area_community_members cm where cm.community_id=posts.community_id and cm.user_id=(select auth.uid()) and cm.role in ('owner','moderator')))
);
drop policy if exists "Replies readable by community access rules" on public.replies;
create policy "Replies readable by community access rules" on public.replies for select to anon,authenticated using (
 exists(select 1 from public.posts p where p.id=replies.post_id)
 and (community_hidden_at is null or author_id=(select auth.uid()) or exists(select 1 from public.posts p join public.area_community_members cm on cm.community_id=p.community_id where p.id=replies.post_id and cm.user_id=(select auth.uid()) and cm.role in ('owner','moderator')))
);
create or replace function public.moderate_area_community_report_action(p_community_id uuid,p_report_id uuid,p_action text,p_reason text default '')
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();v_role text;v_type text;v_target uuid;v_post_id uuid;v_reason text:=btrim(coalesce(p_reason,''));v_hidden_at timestamptz;
begin
 if v_user is null then raise exception 'Sign in to moderate community content.'; end if;
 if p_action not in ('hide','under_review','resolve','dismiss') then raise exception 'Choose a valid moderation action.'; end if;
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
 else update public.content_reports set status='dismissed',reviewed_at=now(),reviewed_by=v_user where id=p_report_id;
 end if; return true;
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
create or replace function public.restore_area_community_content(p_community_id uuid,p_target_type text,p_target_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path=''
as $f$
declare v_user uuid:=auth.uid();v_role text;v_post_id uuid;v_hidden_at timestamptz;v_reason text:=btrim(coalesce(p_reason,''));
begin
 if v_user is null then raise exception 'Sign in to restore community content.'; end if;
 if p_target_type not in ('post','reply') then raise exception 'Choose a post or reply.'; end if;
 if char_length(v_reason) not between 3 and 500 then raise exception 'Give a restoration reason between 3 and 500 characters.'; end if;
 perform 1 from public.area_communities c where c.id=p_community_id for update;
 if not found then raise exception 'Community not found.'; end if;
 select cm.role into v_role from public.area_community_members cm where cm.community_id=p_community_id and cm.user_id=v_user;
 if v_role is null or v_role not in ('owner','moderator') then raise exception 'Only this community’s owner or moderators can restore its content.'; end if;
 if p_target_type='post' then select p.id,p.community_hidden_at into v_post_id,v_hidden_at from public.posts p where p.id=p_target_id and p.community_id=p_community_id for update;
 if v_post_id is null then raise exception 'Post not found in this community.'; end if;
 if v_hidden_at is null then raise exception 'This post is not hidden.'; end if;
 update public.posts set community_hidden_at=null,community_hidden_by=null,community_hidden_reason=null where id=p_target_id;
 else select p.id,r.community_hidden_at into v_post_id,v_hidden_at from public.replies r join public.posts p on p.id=r.post_id where r.id=p_target_id and p.community_id=p_community_id for update of r;
 if v_post_id is null then raise exception 'Reply not found in this community.'; end if;
 if v_hidden_at is null then raise exception 'This reply is not hidden.'; end if;
 update public.replies set community_hidden_at=null,community_hidden_by=null,community_hidden_reason=null where id=p_target_id; end if;
 insert into public.area_community_content_actions(community_id,target_type,target_id,action,reason,acted_by) values(p_community_id,p_target_type,p_target_id,'restored',v_reason,v_user); return true;
end;$f$;
revoke all on function public.moderate_area_community_report_action(uuid,uuid,text,text) from public,anon; grant execute on function public.moderate_area_community_report_action(uuid,uuid,text,text) to authenticated;
revoke all on function public.get_area_community_hidden_content(uuid) from public,anon; grant execute on function public.get_area_community_hidden_content(uuid) to authenticated;
revoke all on function public.restore_area_community_content(uuid,text,uuid,text) from public,anon; grant execute on function public.restore_area_community_content(uuid,text,uuid,text) to authenticated;
