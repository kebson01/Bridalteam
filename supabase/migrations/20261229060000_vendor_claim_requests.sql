-- Claim requests: "this is my business" from someone we can't email a link to.
--
-- Most live listings have no contact address, so the "Claim it" box could only
-- say "email us". Now the owner gives a work email. When its domain is the
-- listing's own website, the site emails a claim link there by itself; anything
-- less certain waits in /admin/claims (lib/claim-request.ts decides which).
--
-- Service role only: RLS is on with no policies, like vendor_claims.

create table if not exists public.vendor_claim_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email = lower(email) and char_length(email) <= 254),
  note text check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in (
    'pending',    -- waiting for an admin
    'link_sent',  -- domain matched; the site emailed a claim link by itself
    'approved',   -- an admin approved it and a claim link was emailed
    'declined',
    'claimed',    -- the link was used
    'reversed'    -- an admin undid the claim
  )),
  -- Why it needs a person (lib/work-email.ts ReviewReason), or null when the domain matched.
  review_reason text,
  auto boolean not null default false,
  requested_by uuid references auth.users (id) on delete set null,
  claimed_by uuid references auth.users (id) on delete set null,
  -- The listing's public details when asked, so undoing a claim can put them
  -- back and an admin never verifies against details the claimer has edited.
  listing_before jsonb,
  reviewed_at timestamptz,
  reviewed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.vendor_claim_requests is
  'Requests to claim an unowned listing with a work email. Service role only. See lib/claim-request.ts.';

create index if not exists vendor_claim_requests_status_idx on public.vendor_claim_requests (status, created_at desc);
create index if not exists vendor_claim_requests_org_idx on public.vendor_claim_requests (org_id, created_at desc);
-- A double click, or asking again while waiting, is still one request.
create unique index if not exists vendor_claim_requests_one_pending
  on public.vendor_claim_requests (org_id, email) where status = 'pending';

alter table public.vendor_claim_requests enable row level security;
revoke all on public.vendor_claim_requests from public, anon, authenticated;
grant select, insert, update, delete on public.vendor_claim_requests to service_role;
