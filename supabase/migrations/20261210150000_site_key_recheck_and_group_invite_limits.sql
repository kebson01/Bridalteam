-- Two security fixes from the Dec 2026 audit.
--
-- 1. Website keys stop working when their creator loses access.
--
--    _wedding_for_site_key() and _org_for_vendor_site_key() accepted any
--    unrevoked key, and nothing revokes a key when its creator is removed from
--    the wedding or vendor account. A removed co-planner or helper could keep
--    editing the couple's site and adding links to it with a key they made
--    while they had access. _planner_wedding_for_key() already re-checks its
--    creator; these now do the same.
--
--    The check is written inline against created_by rather than by setting
--    request.jwt.claims (as the planner resolver does), so these resolvers
--    don't change auth.uid() for the rest of the caller's transaction.
--    A key with no recorded creator is refused. There were no active keys of
--    either kind when this ran, so nothing in use breaks.
--
-- 2. The community "add members by email" call can't be used for spam or to
--    find out who has an account.
--
--    add_group_members_by_email() was callable by any signed-in group owner
--    through the REST API with any number of addresses, and returned the
--    addresses with no account (not_found). That list told the caller who
--    is and isn't registered, and the app then emailed every address on it
--    from bridalteam.com. Replaced by a server-only function that takes the
--    owner explicitly, caps a call at 10 addresses, and allows at most 25
--    invite emails per owner per rolling 24 hours (the rest are dropped and
--    reported as a count).

-- ── 1. Key resolvers ────────────────────────────────────────────────────────

create or replace function public._wedding_for_site_key(p_key text)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_id uuid; v_wid uuid; v_uid uuid;
begin
  select id, wedding_id, created_by into v_id, v_wid, v_uid
    from public.wedding_site_keys
   where token_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')
     and revoked_at is null;
  if v_wid is null or v_uid is null then
    raise exception 'invalid site key' using errcode = '28000';
  end if;

  -- Same rule as can_edit_wedding(), for the key's creator.
  if not exists (
    select 1 from public.weddings wd
     where wd.id = v_wid
       and (
         wd.owner_user_id = v_uid
         or exists (select 1 from public.org_members m where m.org_id = wd.org_id and m.user_id = v_uid)
         or exists (select 1 from public.wedding_members wm
                     where wm.wedding_id = wd.id and wm.user_id = v_uid and wm.can_edit)
       )
  ) then
    raise exception 'the person who created this key can no longer edit the wedding' using errcode = '28000';
  end if;

  update public.wedding_site_keys set last_used_at = now()
   where id = v_id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  return v_wid;
end;
$$;

create or replace function public._org_for_vendor_site_key(p_key text)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_id uuid; v_org uuid; v_uid uuid;
begin
  select id, org_id, created_by into v_id, v_org, v_uid
    from public.vendor_site_keys
   where token_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')
     and revoked_at is null;
  if v_org is null or v_uid is null then
    raise exception 'invalid site key' using errcode = '28000';
  end if;

  if not exists (select 1 from public.org_members m where m.org_id = v_org and m.user_id = v_uid) then
    raise exception 'the person who created this key is no longer on this business account' using errcode = '28000';
  end if;

  update public.vendor_site_keys set last_used_at = now()
   where id = v_id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  return v_org;
end;
$$;

-- ── 2. Group invites ────────────────────────────────────────────────────────

create table if not exists public.group_invite_sends (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null references public.post_groups(id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index if not exists group_invite_sends_owner_time on public.group_invite_sends (owner_id, sent_at desc);
alter table public.group_invite_sends enable row level security;
-- No policies: written and read only by add_group_members_for_owner().
comment on table public.group_invite_sends is
  'One row per community-group invite email, for the per-owner daily cap in add_group_members_for_owner(). Service role only.';

create or replace function public.add_group_members_for_owner(p_owner uuid, gid uuid, emails text[])
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  e text;
  uid uuid;
  added int := 0;
  to_invite text[] := '{}';
  over_limit int := 0;
  sent_today int;
  max_per_call constant int := 10;
  max_per_day constant int := 25;
begin
  if p_owner is null or not exists (select 1 from public.post_groups g where g.id = gid and g.owner_id = p_owner) then
    raise exception 'not_owner';
  end if;
  if coalesce(array_length(emails, 1), 0) > max_per_call then
    raise exception 'too_many' using detail = format('At most %s addresses at a time.', max_per_call);
  end if;

  select count(*) into sent_today
    from public.group_invite_sends
   where owner_id = p_owner and sent_at > now() - interval '24 hours';

  foreach e in array emails loop
    e := lower(btrim(e));
    if e = '' or e = any(to_invite) then continue; end if;
    select id into uid from auth.users where lower(email) = e limit 1;
    if uid is not null then
      insert into public.post_group_members (group_id, user_id) values (gid, uid) on conflict do nothing;
      added := added + 1;
    elsif sent_today < max_per_day then
      to_invite := array_append(to_invite, e);
      insert into public.group_invite_sends (owner_id, group_id) values (p_owner, gid);
      sent_today := sent_today + 1;
    else
      over_limit := over_limit + 1;
    end if;
  end loop;

  -- to_invite is for the server to email; the app never shows it, so the
  -- caller learns counts only, not which addresses have accounts.
  return jsonb_build_object('added', added, 'to_invite', to_jsonb(to_invite), 'over_limit', over_limit);
end;
$$;

revoke execute on function public.add_group_members_for_owner(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.add_group_members_for_owner(uuid, uuid, text[]) to service_role;

-- The old client-callable version is what leaked; nothing should reach it.
revoke execute on function public.add_group_members_by_email(uuid, text[]) from public, anon, authenticated;
