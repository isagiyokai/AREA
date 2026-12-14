create or replace function public.notify_post_reply_insert()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_recipient uuid;
  v_actor_name text;
begin
  select p.author_id into v_recipient
  from public.posts p where p.id = new.post_id;

  if v_recipient is not null
     and v_recipient <> new.author_id
     and not exists (
       select 1 from public.user_blocks b
       where (b.user_id = v_recipient and b.blocked_user_id = new.author_id)
          or (b.user_id = new.author_id and b.blocked_user_id = v_recipient)
     )
  then
    select coalesce(pr.display_name, 'A citizen') into v_actor_name
    from public.profiles pr where pr.id = new.author_id;

    insert into public.notifications(recipient_id, actor_id, notification_type, message, post_id)
    values (
      v_recipient, new.author_id, 'post_reply',
      coalesce(v_actor_name, 'A citizen') || ' replied to your post.',
      new.post_id
    );
  end if;
  return new;
end;
$function$;

create or replace function public.notify_quote_post_insert()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_recipient uuid;
  v_actor_name text;
begin
  if new.quoted_post_id is null then
    return new;
  end if;

  select p.author_id into v_recipient
  from public.posts p where p.id = new.quoted_post_id;

  if v_recipient is not null
     and v_recipient <> new.author_id
     and not exists (
       select 1 from public.user_blocks b
       where (b.user_id = v_recipient and b.blocked_user_id = new.author_id)
          or (b.user_id = new.author_id and b.blocked_user_id = v_recipient)
     )
  then
    select coalesce(pr.display_name, 'A citizen') into v_actor_name
    from public.profiles pr where pr.id = new.author_id;

    insert into public.notifications(recipient_id, actor_id, notification_type, message, post_id)
    values (
      v_recipient, new.author_id, 'quote_post',
      coalesce(v_actor_name, 'A citizen') || ' quoted your post.',
      new.id
    );
  end if;
  return new;
end;
$function$;

create or replace function private.area_notify_mentions()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_username text;
  v_actor_username text;
  v_target_id uuid;
  v_post_id uuid;
begin
  if tg_table_name = 'posts' then
    v_post_id := new.id;
  else
    v_post_id := new.post_id;
  end if;

  select p.username into v_actor_username
  from public.profiles p
  where p.id = new.author_id;

  for v_username in
    select distinct lower(m.parts[2])
    from regexp_matches(
      new.content,
      '(^|[^[:alnum:]_.+%-])@([a-z0-9_]{3,24})([^a-z0-9_]|$)',
      'gi'
    ) as m(parts)
  loop
    select p.id into v_target_id
    from public.profiles p
    where p.username = v_username;

    if found
       and v_target_id <> new.author_id
       and not exists (
         select 1 from public.user_blocks b
         where (b.user_id = v_target_id and b.blocked_user_id = new.author_id)
            or (b.user_id = new.author_id and b.blocked_user_id = v_target_id)
       )
    then
      insert into public.notifications(
        recipient_id, actor_id, notification_type, message, post_id
      )
      values (
        v_target_id,
        new.author_id,
        case when tg_table_name = 'posts' then 'mention_post' else 'mention_reply' end,
        left(
          '@' || coalesce(v_actor_username, 'citizen') ||
          case when tg_table_name = 'posts'
            then ' mentioned you in a post'
            else ' mentioned you in a reply'
          end,
          240
        ),
        v_post_id
      );
    end if;
  end loop;
  return new;
end;
$function$;
