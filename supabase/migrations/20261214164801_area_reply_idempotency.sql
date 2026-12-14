alter table public.replies add column if not exists client_request_id uuid;
create unique index if not exists replies_author_client_request_uidx on public.replies(author_id,client_request_id) where client_request_id is not null;
grant insert (client_request_id) on public.replies to authenticated;
grant select (client_request_id) on public.replies to authenticated;
create or replace function public.create_area_reply(p_post_id uuid,p_content text,p_request_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $function$
declare v_user uuid := auth.uid(); v_reply_id uuid; v_existing_post_id uuid; v_existing_content text;
begin
if v_user is null then raise exception 'Sign in to reply.'; end if;
if p_post_id is null then raise exception 'Choose a conversation to reply to.'; end if;
if p_request_id is null then raise exception 'A reply request ID is required.'; end if;
if p_content is null or length(btrim(p_content)) < 1 or length(p_content) > 300 then raise exception 'Reply must contain 1 to 300 characters.'; end if;
insert into public.replies(post_id,author_id,content,client_request_id) values(p_post_id,v_user,btrim(p_content),p_request_id)
on conflict (author_id,client_request_id) where client_request_id is not null do nothing returning id into v_reply_id;
if v_reply_id is not null then return v_reply_id; end if;
select r.id,r.post_id,r.content into v_reply_id,v_existing_post_id,v_existing_content from public.replies r where r.author_id=v_user and r.client_request_id=p_request_id;
if v_reply_id is null then raise exception 'Reply could not be confirmed. Please retry.'; end if;
if v_existing_post_id<>p_post_id or v_existing_content<>btrim(p_content) then raise exception 'This reply request ID was already used for different content.'; end if;
return v_reply_id;
end; $function$;
revoke all on function public.create_area_reply(uuid,text,uuid) from public,anon;
grant execute on function public.create_area_reply(uuid,text,uuid) to authenticated;
