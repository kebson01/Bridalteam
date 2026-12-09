-- Wedding invite links become single-use.
--
-- accept_wedding_invite() joined whoever held the token, for as long as it was
-- unexpired, even after the invitee had accepted. A forwarded or screenshotted
-- link (a group chat, a shared inbox) let anyone join the wedding with edit
-- rights, guest list and addresses included, until it expired 30 days later.
--
-- Now the first person to accept owns the invite. Re-opening the link keeps
-- working for them (and for anyone already on the wedding), so a re-click
-- from the email isn't an error. Anyone else is refused.
--
-- The signed-in email is deliberately NOT required to match the invited
-- address: couples are encouraged to text links themselves (onboarding
-- doesn't email them), and invitees often sign up with a different address.

alter table public.wedding_invites
  add column if not exists accepted_by uuid references auth.users(id) on delete set null;

comment on column public.wedding_invites.accepted_by is
  'The account that redeemed this invite. Set once by accept_wedding_invite(); the link works for no one else afterwards.';

create or replace function public.accept_wedding_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.wedding_invites;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- Locked so two accounts opening the same link at once can't both win.
  select * into v_inv
    from public.wedding_invites
   where token = p_token
   for update;

  if v_inv.id is null then
    raise exception 'That invite link isn''t valid' using errcode = 'no_data_found';
  end if;

  -- Already on this wedding (re-clicking the link, or joined another way):
  -- send them in rather than showing an error.
  if exists (select 1 from public.wedding_members
              where wedding_id = v_inv.wedding_id and user_id = v_uid) then
    if v_inv.accepted_at is null then
      update public.wedding_invites
         set accepted_at = now(), accepted_by = v_uid
       where id = v_inv.id;
    end if;
    return v_inv.wedding_id;
  end if;

  if v_inv.accepted_at is not null then
    raise exception 'That invite has already been used' using errcode = 'P0001';
  end if;

  if v_inv.expires_at < now() then
    raise exception 'That invite has expired' using errcode = 'no_data_found';
  end if;

  insert into public.wedding_members (wedding_id, user_id, role, can_edit)
  values (v_inv.wedding_id, v_uid, v_inv.role, true)
  on conflict (wedding_id, user_id) do nothing;

  update public.wedding_invites
     set accepted_at = now(), accepted_by = v_uid
   where id = v_inv.id;

  return v_inv.wedding_id;
end;
$$;

revoke execute on function public.accept_wedding_invite(uuid) from public, anon;
grant execute on function public.accept_wedding_invite(uuid) to authenticated;
