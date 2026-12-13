-- Grade- and class-based territory charter applications.
create table if not exists public.area_territory_charter_applications (
 id uuid primary key default gen_random_uuid(),
 applicant_id uuid not null references public.profiles(id) on delete cascade,
 proposed_name text not null check (char_length(btrim(proposed_name)) between 3 and 60),
 description text not null default '' check (char_length(description)<=500),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 territory_id uuid references public.agbero_territories(id) on delete set null,
 reviewed_by uuid references public.profiles(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create unique index if not exists area_one_pending_charter_per_citizen on public.area_territory_charter_applications(applicant_id) where status='pending';
create index if not exists area_charter_applications_queue_idx on public.area_territory_charter_applications(status,created_at asc);
alter table public.area_territory_charter_applications enable row level security;
drop policy if exists "Citizens read own territory charter applications" on public.area_territory_charter_applications;
create policy "Citizens read own territory charter applications" on public.area_territory_charter_applications for select to authenticated using (applicant_id=(select auth.uid()) or public.is_area_admin());
grant select on public.area_territory_charter_applications to authenticated;

create or replace function public.apply_for_territory_charter(p_name text,p_description text default '')
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();v_profile public.profiles;v_grade_index integer:=0;v_min_grade_index integer:=99;v_id uuid;
begin
 if v_user is null then raise exception 'Sign in to apply for a territory charter.'; end if;
 select * into v_profile from public.profiles where id=v_user;
 if v_profile.id is null then raise exception 'Citizen profile not found.'; end if;
 if v_profile.area_class='slums' then v_grade_index:=array_position(array['Street Rookie','Survivor','Street Material','Landlord','Made Man']::text[],v_profile.area_grade);v_min_grade_index:=4;
 elsif v_profile.area_class='lapo' then v_grade_index:=array_position(array['Hustler','Plug','Chairman','Big Boy','Senior Man']::text[],v_profile.area_grade);v_min_grade_index:=3;
 elsif v_profile.area_class='nepo' then v_grade_index:=array_position(array['Baby','Big Man','Oga','Odogwu','Billionaire']::text[],v_profile.area_grade);v_min_grade_index:=2;
 else raise exception 'Your current class is not eligible to apply for a territory charter.'; end if;
 if coalesce(v_grade_index,0)<v_min_grade_index then raise exception 'Your current grade is not high enough. Your class must reach its charter threshold first.'; end if;
 if exists(select 1 from public.agbero_territories where owner_id=v_user and active=true) then raise exception 'You already hold an active territory.'; end if;
 insert into public.area_territory_charter_applications(applicant_id,proposed_name,description) values(v_user,left(btrim(p_name),60),left(btrim(coalesce(p_description,'')),500)) returning id into v_id;
 return v_id;
exception when unique_violation then raise exception 'You already have a pending territory charter application.';
end;$function$;
revoke all on function public.apply_for_territory_charter(text,text) from public,anon;
grant execute on function public.apply_for_territory_charter(text,text) to authenticated;

create or replace function public.admin_review_territory_charter(p_application_id uuid,p_approve boolean,p_stamp_duty_ac bigint default 0)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_app public.area_territory_charter_applications;v_territory_id uuid;
begin
 if not public.is_area_admin() then raise exception 'Owner access required.'; end if;
 if p_stamp_duty_ac is null or p_stamp_duty_ac<0 or p_stamp_duty_ac>1000000000 then raise exception 'Invalid initial stamp duty.'; end if;
 select * into v_app from public.area_territory_charter_applications where id=p_application_id and status='pending' for update;
 if v_app.id is null then raise exception 'This application is no longer pending.'; end if;
 if p_approve then
  insert into public.agbero_territories(owner_id,name,description,stamp_duty_ac) values(v_app.applicant_id,v_app.proposed_name,v_app.description,p_stamp_duty_ac) returning id into v_territory_id;
  update public.area_territory_charter_applications set status='approved',territory_id=v_territory_id,reviewed_by=auth.uid(),reviewed_at=now() where id=p_application_id;
 else
  update public.area_territory_charter_applications set status='rejected',reviewed_by=auth.uid(),reviewed_at=now() where id=p_application_id;
 end if;
 return v_territory_id;
end;$function$;
revoke all on function public.admin_review_territory_charter(uuid,boolean,bigint) from public,anon,authenticated;
grant execute on function public.admin_review_territory_charter(uuid,boolean,bigint) to authenticated;
