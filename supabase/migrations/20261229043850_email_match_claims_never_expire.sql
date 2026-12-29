-- Email-match claims never expire.
--
-- Already applied to production on 2026-12-29 (this file records it). Claiming
-- by email needs a confirmed address equal to the one on file, so a deadline
-- added nothing and locked real owners out. expires_at still applies to claim
-- LINKS (claim_vendor_listing / get_claim_preview), where the URL itself is the
-- credential.

create or replace function public.claimable_listings_for_me()
returns table (
  org_id uuid,
  business_name text,
  category text,
  city text,
  region text,
  website text
)
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  select vp.org_id, vp.business_name, vp.category, vp.city, vp.region, vp.website
    from public.vendor_claims vc
    join public.vendor_profiles vp on vp.org_id = vc.org_id
   where vc.claimed_at is null
     and vc.contact_email is not null
     and lower(btrim(vc.contact_email)) = (
           select lower(btrim(u.email))
             from auth.users u
            where u.id = auth.uid()
              -- The whole security model in one line; see the header.
              and u.email_confirmed_at is not null
         )
     -- Someone who already has a workspace cannot claim one (see
     -- claim_vendor_listing). Offering it would be a dead end.
     and not exists (select 1 from public.org_members m where m.user_id = auth.uid());
$$;

create or replace function public.claim_listing_by_email(p_org_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_claim public.vendor_claims;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select lower(btrim(u.email)) into v_email
    from auth.users u
   where u.id = v_uid and u.email_confirmed_at is not null;

  if v_email is null then
    raise exception 'Confirm your email address first' using errcode = '42501';
  end if;

  -- Locked for the same reason claim_vendor_listing locks: two clicks a second
  -- apart would both pass the not-yet-claimed check and race to insert.
  select * into v_claim
    from public.vendor_claims
   where org_id = p_org_id
   for update;

  if v_claim.id is null then
    raise exception 'That listing is not available to claim' using errcode = '22023';
  end if;

  if v_claim.claimed_at is not null then
    -- Idempotent for whoever already claimed it.
    if v_claim.claimed_by = v_uid then
      return v_claim.org_id;
    end if;
    raise exception 'That listing has already been claimed' using errcode = '22023';
  end if;

  -- Deliberately re-checked here rather than trusted from the listing step:
  -- the caller passes an org id, so this function must prove the match itself.
  if v_claim.contact_email is null
     or lower(btrim(v_claim.contact_email)) <> v_email then
    raise exception 'That listing is not available to claim' using errcode = '22023';
  end if;

  if exists (select 1 from public.org_members where user_id = v_uid) then
    raise exception 'This account already has a workspace. Sign up with a separate email for your business.'
      using errcode = '22023';
  end if;

  insert into public.org_members (org_id, user_id, role) values (v_claim.org_id, v_uid, 'owner');

  update public.vendor_claims
     set claimed_at = now(), claimed_by = v_uid
   where id = v_claim.id;

  return v_claim.org_id;
end;
$$;
