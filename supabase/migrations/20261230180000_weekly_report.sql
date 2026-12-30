-- Week-by-week numbers for /admin/analytics: what people do on the homepage,
-- how many couples set up a wedding, invite people and come back, and which
-- sources send people who pick a date.
--
-- "Came back" reads auth.sessions, which only a security definer function may
-- do. It returns counts, never who. Read-only; service role only.
create or replace function public.weekly_report(p_weeks integer default 8, p_tz text default 'America/New_York')
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
with
params as (
  select greatest(1, least(coalesce(p_weeks, 8), 26)) as n,
         -- The homepage counts went live then (lib/home-stats.ts).
         timestamptz '2026-12-30T17:00:00Z' as live
),
weeks as (
  select (date_trunc('week', now() at time zone p_tz) - make_interval(weeks => g))::date as week
    from params, generate_series(0, params.n - 1) g
),
since as (select (min(week)::timestamp at time zone p_tz) as at from weeks),
ev as (
  select e.name, e.visit_id, e.path, e.source, e.created_at,
         date_trunc('week', e.created_at at time zone p_tz)::date as week
    from public.page_events e, since where e.created_at >= since.at and e.visit_id is not null
),
home as (
  select week,
         count(distinct visit_id) filter (where name = 'page_view' and path = '/' and created_at >= live) as home_visits,
         count(distinct visit_id) filter (where name = 'date_picked' and created_at >= live) as picked,
         count(distinct visit_id) filter (where name = 'timeline_save' and created_at >= live) as saved,
         count(distinct visit_id) filter (where name = 'guest_cost' and created_at >= live) as guest_cost,
         count(distinct visit_id) filter (where name = 'page_view') as visits
    from ev, params group by week
),
couples as (
  select w.id, date_trunc('week', w.created_at at time zone p_tz)::date as week,
         greatest(
           u.last_sign_in_at,
           (select max(s.refreshed_at) at time zone 'UTC' from auth.sessions s where s.user_id = w.owner_user_id)
         ) >= w.created_at + interval '1 day' as came_back,
         exists (select 1 from public.wedding_invites i where i.wedding_id = w.id) as invited
    from public.weddings w
    join public.organizations o on o.id = w.org_id and o.type = 'couple'
    left join auth.users u on u.id = w.owner_user_id, since
   where w.created_at >= since.at
),
couple_weeks as (
  select week, count(*) as couples, count(*) filter (where came_back) as came_back, count(*) filter (where invited) as couples_inviting
    from couples group by week
),
sent as (
  select date_trunc('week', created_at at time zone p_tz)::date as week, count(*) as n
    from public.wedding_invites, since where created_at >= since.at group by 1
),
joined as (
  select date_trunc('week', accepted_at at time zone p_tz)::date as week, count(*) as n
    from public.wedding_invites, since where accepted_at >= since.at group by 1
),
visit_source as (
  select visit_id,
         coalesce((array_agg(source order by created_at) filter (where source is not null))[1], '(direct)') as source,
         bool_or(name = 'date_picked') as picked,
         bool_or(name = 'signup_success') as signed_up
    from ev, params where created_at >= live group by visit_id
  having count(*) filter (where name = 'page_view') > 0
)
select jsonb_build_object(
  'weeks', (select jsonb_agg(jsonb_build_object(
      'week', w.week,
      'visits', coalesce(h.visits, 0),
      'home_visits', coalesce(h.home_visits, 0),
      'picked', coalesce(h.picked, 0),
      'saved', coalesce(h.saved, 0),
      'guest_cost', coalesce(h.guest_cost, 0),
      'couples', coalesce(c.couples, 0),
      'couples_inviting', coalesce(c.couples_inviting, 0),
      'came_back', coalesce(c.came_back, 0),
      'invites_sent', coalesce(s.n, 0),
      'invites_joined', coalesce(j.n, 0)) order by w.week desc)
    from weeks w
    left join home h using (week)
    left join couple_weeks c using (week)
    left join sent s using (week)
    left join joined j using (week)),
  'sources', (select coalesce(jsonb_agg(r order by (r->>'visits')::int desc), '[]'::jsonb) from (
      select jsonb_build_object('source', source, 'visits', count(*),
               'picked', count(*) filter (where picked),
               'signups', count(*) filter (where signed_up)) as r
        from visit_source group by source order by count(*) desc limit 10) x),
  'joined_roles', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'count', n) order by n desc), '[]'::jsonb) from (
      select role, count(*) as n from public.wedding_invites, since where accepted_at >= since.at group by role) y)
)
$function$;

revoke all on function public.weekly_report(integer, text) from public, anon, authenticated;
grant execute on function public.weekly_report(integer, text) to service_role;
