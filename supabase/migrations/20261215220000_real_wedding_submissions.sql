-- Real Weddings: couples can send in their own story.
--
-- Until now every story was put up by hand with scripts/real-wedding.mjs. This
-- lets a signed-in couple send theirs from /real-weddings/share. A submission is
-- never public: an admin reads it at /admin/real-weddings, and only accepting it
-- turns it into a real_weddings row (copying the photos into the public
-- real-weddings bucket). Declined submissions stay here with the reason.
--
-- Photos go to a PRIVATE bucket under <user id>/..., so nothing a couple
-- uploads is reachable by URL until an admin has looked at it.

create table if not exists public.real_wedding_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The account's address at the time, so we can reply even if it changes.
  contact_email text not null check (char_length(contact_email) <= 320),
  couple_names text not null check (char_length(couple_names) between 3 and 120),
  wedding_date date not null,
  city text not null check (char_length(city) between 2 and 80),
  venue text check (char_length(venue) <= 120),
  title text check (char_length(title) <= 120),
  -- Plain text, paragraphs separated by blank lines.
  story text not null check (char_length(story) between 150 and 8000),
  photographer text not null check (char_length(photographer) between 2 and 120),
  -- [{ "role": "Venue", "name": "...", "url": "..." }]
  vendors jsonb not null default '[]'::jsonb
    check (jsonb_typeof(vendors) = 'array' and jsonb_array_length(vendors) <= 15),
  video_url text check (
    video_url is null
    or video_url ~ '^https://(www\.)?(youtube\.com/watch\?v=|youtu\.be/|vimeo\.com/)'
  ),
  -- [{ "path": "<user id>/<submission folder>/<file>", "alt": "...", "width": 2000, "height": 1333 }]
  -- The first photo is the cover.
  photos jsonb not null
    check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) between 1 and 12),
  consent_couple boolean not null check (consent_couple),
  consent_photographer boolean not null check (consent_photographer),
  consent_people boolean not null check (consent_people),
  consent_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  review_note text,
  reviewed_at timestamptz,
  reviewed_by text,
  real_wedding_id uuid references public.real_weddings (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.real_wedding_submissions is
  'Stories couples send in from /real-weddings/share. Private; an admin accepts one into real_weddings or declines it.';

create index if not exists real_wedding_submissions_status_idx
  on public.real_wedding_submissions (status, created_at desc);
create index if not exists real_wedding_submissions_user_idx
  on public.real_wedding_submissions (user_id, created_at desc);

alter table public.real_wedding_submissions enable row level security;

-- A couple sees their own submissions (and whether they were accepted).
drop policy if exists "Couples read their own submissions" on public.real_wedding_submissions;
create policy "Couples read their own submissions"
  on public.real_wedding_submissions for select to authenticated
  using (user_id = auth.uid());

-- A couple can only create a pending, unreviewed submission as themselves,
-- with photos in their own folder. The review columns are the admin's.
drop policy if exists "Couples send their own submissions" on public.real_wedding_submissions;
create policy "Couples send their own submissions"
  on public.real_wedding_submissions for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and review_note is null
    and reviewed_at is null
    and reviewed_by is null
    and real_wedding_id is null
    and not exists (
      select 1 from jsonb_array_elements(photos) p
      where coalesce(p ->> 'path', '') not like auth.uid()::text || '/%'
    )
  );

-- No update/delete policies: only the service role (the admin page) changes a submission.

-- Private bucket for submitted photos. 10 MB each, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'real-wedding-submissions', 'real-wedding-submissions', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Files live under <user id>/...; a couple may add to and read back only their own folder.
drop policy if exists "real wedding submission upload" on storage.objects;
create policy "real wedding submission upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'real-wedding-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "real wedding submission read own" on storage.objects;
create policy "real wedding submission read own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'real-wedding-submissions'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
