-- Real Weddings submissions: a story now needs at least 500 characters, up
-- from 150, matching STORY_MIN in lib/real-wedding-submissions.ts. No
-- submission existed below 500 when this was applied.

alter table public.real_wedding_submissions
  drop constraint if exists real_wedding_submissions_story_check;
alter table public.real_wedding_submissions
  add constraint real_wedding_submissions_story_check
  check (char_length(story) between 500 and 8000);
