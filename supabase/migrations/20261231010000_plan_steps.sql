-- Which steps of the plan on /admin/analytics are finished, and what was
-- learned. The steps themselves are in lib/growth-plan.ts. Server only: RLS is
-- on with no policies, and the browser roles have no grants.
create table if not exists public.plan_steps (
  step_id text primary key check (char_length(step_id) <= 60),
  done_at timestamptz,
  note text check (char_length(note) <= 1000),
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.plan_steps enable row level security;
revoke all on table public.plan_steps from public, anon, authenticated;
grant select, insert, update on table public.plan_steps to service_role;
