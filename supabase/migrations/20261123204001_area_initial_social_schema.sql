create schema if not exists private;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
 display_name text not null default 'AREA Citizen' check (char_length(display_name) between 1 and 40),
 bio text not null default '' check (char_length(bio) <= 160),
 area_class text not null default 'slums' check (area_class in ('slums','lapo','nepo')),
 ac_balance bigint not null default 0 check (ac_balance >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.posts (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references public.profiles(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table public.replies (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 author_id uuid not null references public.profiles(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 300),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create index posts_created_at_idx on public.posts(created_at desc);
create index posts_author_id_idx on public.posts(author_id);
create index replies_post_created_idx on public.replies(post_id, created_at asc);

create function private.handle_new_area_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare requested_username text;
begin
 requested_username := lower(coalesce(new.raw_user_meta_data ->> 'username',''));
 if requested_username !~ '^[a-z0-9_]{3,24}$' then
  requested_username := 'citizen_' || substr(replace(new.id::text,'-',''),1,10);
 end if;
 insert into public.profiles(id,username,display_name)
 values(new.id,requested_username,coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'),40),''),'AREA Citizen'))
 on conflict (id) do nothing;
 return new;
end;
$$;

revoke all on function private.handle_new_area_user() from public, anon, authenticated;
create trigger on_auth_user_created_area after insert on auth.users
for each row execute function private.handle_new_area_user();

create function private.area_set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end; $$;

create trigger profiles_updated_at before update on public.profiles for each row execute function private.area_set_updated_at();
create trigger posts_updated_at before update on public.posts for each row execute function private.area_set_updated_at();
create trigger replies_updated_at before update on public.replies for each row execute function private.area_set_updated_at();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.replies enable row level security;

create policy "Profiles readable by everyone" on public.profiles for select to anon, authenticated using (true);
create policy "Citizens update own profile" on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Posts readable by everyone" on public.posts for select to anon, authenticated using (true);
create policy "Citizens create own posts" on public.posts for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Authors update own posts" on public.posts for update to authenticated
using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id);
create policy "Authors delete own posts" on public.posts for delete to authenticated using ((select auth.uid()) = author_id);

create policy "Replies readable by everyone" on public.replies for select to anon, authenticated using (true);
create policy "Citizens create own replies" on public.replies for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Authors update own replies" on public.replies for update to authenticated
using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id);
create policy "Authors delete own replies" on public.replies for delete to authenticated using ((select auth.uid()) = author_id);

revoke all on public.profiles, public.posts, public.replies from anon, authenticated;
grant select on public.profiles, public.posts, public.replies to anon, authenticated;
grant update(username, display_name, bio) on public.profiles to authenticated;
grant insert, update, delete on public.posts, public.replies to authenticated;
