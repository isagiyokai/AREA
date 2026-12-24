-- A bearer invite may reveal only the public identity of the community it opens.
-- Tokens are 192-bit random values; this preview never returns the token or its hash,
-- member data, posts, rules, or other private community content.
create or replace function public.preview_area_community_invite(p_invite_token text)
returns table(
  community_name text,
  community_slug text,
  community_description text,
  founder_username text,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_invite_token is null
     or char_length(p_invite_token) <> 48
     or p_invite_token !~ '^[a-f0-9]{48}$' then
    return;
  end if;

  return query
  select
    c.name,
    c.slug,
    coalesce(c.description, ''),
    p.username,
    i.expires_at
  from public.area_community_invites i
  join public.area_communities c on c.id = i.community_id
  left join public.profiles p on p.id = c.created_by
  where i.token_hash = encode(
      extensions.digest(convert_to(p_invite_token, 'UTF8'), 'sha256'),
      'hex'
    )
    and i.revoked_at is null
    and i.expires_at > now()
    and i.uses_count < i.max_uses
  limit 1;
end;
$function$;

revoke all on function public.preview_area_community_invite(text) from public, anon, authenticated;
grant execute on function public.preview_area_community_invite(text) to anon, authenticated;
