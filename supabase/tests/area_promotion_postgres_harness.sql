create table public.profiles (
  id uuid primary key
);

create table public.posts (
  id uuid primary key,
  author_id uuid not null,
  content text not null default '',
  created_at timestamptz not null default now()
);

create table public.replies (
  id uuid primary key,
  post_id uuid not null,
  author_id uuid not null,
  content text not null default '',
  created_at timestamptz not null default now()
);

create table public.post_reactions (
  post_id uuid not null,
  user_id uuid not null,
  reaction_type text not null,
  created_at timestamptz not null default now()
);

create table public.community_cases (
  target_user_id uuid not null,
  status text not null default 'open',
  penance_until timestamptz
);

create table public.follows (
  follower_id uuid not null,
  followed_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id)
);

create table public.argument_challenges (
  id uuid primary key,
  post_id uuid,
  challenger_id uuid not null,
  challenged_id uuid not null,
  created_at timestamptz not null default now()
);

create table public.debtless_survivor_awards (
  citizen_id uuid not null,
  earned_at timestamptz not null default now()
);

create table public.citizen_comeback_awards (
  citizen_id uuid not null,
  case_id uuid,
  earned_at timestamptz not null default now()
);

create table public.promotion_calls (
  user_id uuid not null,
  called_at timestamptz not null default now()
);

create or replace function public.area_evaluate_grade_promotion(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $function$
begin
  insert into public.promotion_calls(user_id) values (p_user_id);
end;
$function$;

create or replace function public.area_promotion_event_dispatch()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  return new;
end;
$function$;

create trigger area_promotion_after_post
after insert or update of content on public.posts
for each row execute function public.area_promotion_event_dispatch();

create trigger area_promotion_after_reply
after insert or update of content on public.replies
for each row execute function public.area_promotion_event_dispatch();

create trigger area_promotion_after_educated_reaction
after insert or update of reaction_type on public.post_reactions
for each row execute function public.area_promotion_event_dispatch();

create trigger area_promotion_after_case_update
after insert or update of status, penance_until or delete on public.community_cases
for each row execute function public.area_promotion_event_dispatch();
