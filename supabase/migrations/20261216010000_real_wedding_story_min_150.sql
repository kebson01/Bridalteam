-- Real Weddings submissions: back to a 150-character minimum for a story,
-- matching STORY_MIN in lib/real-wedding-submissions.ts. Undoes
-- 20261216000000_real_wedding_story_min_500.sql.

alter table public.real_wedding_submissions
  drop constraint if exists real_wedding_submissions_story_check;
alter table public.real_wedding_submissions
  add constraint real_wedding_submissions_story_check
  check (char_length(story) between 150 and 8000);
