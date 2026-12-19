-- Do not enqueue a push Edge Function call unless the recipient opted in on this device.
create or replace function private.dispatch_area_web_push_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare v_secret text;
begin
  if not exists(select 1 from private.area_push_subscriptions s where s.user_id=new.recipient_id) then
    return new;
  end if;
  select c.webhook_secret into v_secret
  from private.area_push_config c where c.id = true;
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://bxztezwmxjsxxmxqiaxn.supabase.co/functions/v1/area-web-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type','application/json','x-area-push-hook',v_secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  raise warning 'AREA push dispatch enqueue failed: %', SQLERRM;
  return new;
end;
$function$;
revoke all on function private.dispatch_area_web_push_notification() from public, anon, authenticated;

alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications add constraint notifications_notification_type_check
check (notification_type = any (array[
  'argument_invitation','argument_response','argument_escalation','escalation_response',
  'post_reply','quote_post','mention_post','mention_reply','direct_message',
  'community_case_opened','community_case_resolved','starter_introduction',
  'chronicle_outcome','grade_promotion','new_post'
]::text[]));

create or replace function private.notify_followers_of_public_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.community_id is not null or new.community_hidden_at is not null then
    return new;
  end if;
  insert into public.notifications(recipient_id,actor_id,notification_type,message,post_id)
  select
    f.follower_id,
    new.author_id,
    'new_post',
    'Someone you follow shared a new post.',
    new.id
  from public.follows f
  where f.followed_id = new.author_id
    and f.follower_id <> new.author_id
    and coalesce((
      select np.social_enabled
      from public.area_notification_preferences np
      where np.user_id = f.follower_id
    ), true)
    and not exists (
      select 1 from public.user_blocks b
      where (b.user_id = f.follower_id and b.blocked_user_id = new.author_id)
         or (b.user_id = new.author_id and b.blocked_user_id = f.follower_id)
    );
  return new;
end;
$function$;
revoke all on function private.notify_followers_of_public_post() from public, anon, authenticated;

drop trigger if exists area_notify_followers_of_public_post on public.posts;
create trigger area_notify_followers_of_public_post
after insert on public.posts
for each row execute function private.notify_followers_of_public_post();
