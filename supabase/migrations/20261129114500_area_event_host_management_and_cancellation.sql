alter table public.area_events add column if not exists cancelled_at timestamptz null;

create or replace function public.update_area_event(
 p_event_id uuid,p_title text,p_description text,p_event_type text,p_starts_at timestamptz,
 p_ends_at timestamptz default null,p_location_label text default ''
) returns boolean
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_event public.area_events%rowtype;
begin
 if v_user is null then raise exception 'Sign in to manage your event.'; end if;
 select * into v_event from public.area_events where id=p_event_id for update;
 if not found then raise exception 'Event not found.'; end if;
 if v_event.created_by<>v_user then raise exception 'Only the event host can edit this event.'; end if;
 if v_event.cancelled_at is not null then raise exception 'Cancelled events cannot be edited.'; end if;
 if v_event.starts_at<=now() then raise exception 'An event cannot be edited after it has started.'; end if;
 if char_length(btrim(coalesce(p_title,''))) not between 4 and 80 then raise exception 'Event title must be 4–80 characters.'; end if;
 if char_length(coalesce(p_description,''))>1200 then raise exception 'Description must be 1,200 characters or fewer.'; end if;
 if coalesce(p_event_type,'') not in ('community','watch_party','meetup','online','campus','other') then raise exception 'Choose a valid event type.'; end if;
 if p_starts_at is null or p_starts_at<=now() then raise exception 'Choose a future start time.'; end if;
 if p_ends_at is not null and p_ends_at<=p_starts_at then raise exception 'End time must be after start time.'; end if;
 if char_length(coalesce(p_location_label,''))>160 then raise exception 'Location or meeting link label is too long.'; end if;
 update public.area_events set title=btrim(p_title),description=btrim(coalesce(p_description,'')),event_type=p_event_type,starts_at=p_starts_at,ends_at=p_ends_at,location_label=btrim(coalesce(p_location_label,'')) where id=p_event_id;
 return true;
end;
$function$;

create or replace function public.cancel_area_event(p_event_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_event public.area_events%rowtype;
begin
 if v_user is null then raise exception 'Sign in to manage your event.'; end if;
 select * into v_event from public.area_events where id=p_event_id for update;
 if not found then raise exception 'Event not found.'; end if;
 if v_event.created_by<>v_user then raise exception 'Only the event host can cancel this event.'; end if;
 if v_event.cancelled_at is not null then raise exception 'This event is already cancelled.'; end if;
 if v_event.starts_at<=now() then raise exception 'An event cannot be cancelled after it has started.'; end if;
 update public.area_events set cancelled_at=now() where id=p_event_id;
 return true;
end;
$function$;
revoke all on function public.update_area_event(uuid,text,text,text,timestamptz,timestamptz,text) from public,anon;
grant execute on function public.update_area_event(uuid,text,text,text,timestamptz,timestamptz,text) to authenticated;
revoke all on function public.cancel_area_event(uuid) from public,anon;
grant execute on function public.cancel_area_event(uuid) to authenticated;
