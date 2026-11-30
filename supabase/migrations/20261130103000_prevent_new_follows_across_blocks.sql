create or replace function private.area_prevent_blocked_follow()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if exists (
    select 1
    from public.user_blocks b
    where (b.user_id = new.follower_id and b.blocked_user_id = new.followed_id)
       or (b.user_id = new.followed_id and b.blocked_user_id = new.follower_id)
  ) then
    raise exception 'This connection is unavailable while either citizen has blocked the other.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

revoke all on function private.area_prevent_blocked_follow() from public, anon, authenticated;

drop trigger if exists area_prevent_blocked_follow on public.follows;
create trigger area_prevent_blocked_follow
before insert on public.follows
for each row execute function private.area_prevent_blocked_follow();
