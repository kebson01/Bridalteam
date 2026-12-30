-- What /admin/analytics needs to give advice: vendor-page visits and everyone
-- else apart, by where they came from, for this period and the one before it.
-- Counts only.
create or replace function public.growth_signals(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
with
d as (select greatest(1, least(coalesce(p_days, 30), 365)) as n),
ev as (
  select e.name, e.visit_id, e.source, e.duration_ms, e.created_at, public.analytics_norm_path(e.path) as p
    from public.page_events e, d
   where e.visit_id is not null and e.created_at >= now() - make_interval(days => d.n * 2)
),
v as (
  select visit_id, min(created_at) as t,
         count(*) filter (where name = 'page_view') as pv,
         coalesce(sum(duration_ms), 0) / 1000.0 as secs,
         bool_or(name = 'signup_success') as signed_up,
         coalesce(bool_or(p = '/auth/signup' and name = 'page_view'), false) as saw_signup,
         coalesce(bool_or(p ~ '^/(claim|for-vendors|vendor|biz|unsubscribe)(/|$)'), false) as vendor,
         (array_agg(p order by created_at) filter (where name = 'page_view'))[1] as entry,
         (array_agg(source order by created_at) filter (where source is not null))[1] as src
    from ev group by visit_id
  having count(*) filter (where name = 'page_view') > 0
),
c as (
  select v.*,
         case when v.t >= now() - make_interval(days => d.n) then 'now' else 'before' end as period,
         case when src ~* 'facebook|^fb' then 'Facebook'
              when src ~* 'instagram' then 'Instagram'
              when src ~* 'pinterest' then 'Pinterest'
              when src ~* 'chatgpt|perplexity|claude|gemini' then 'AI chat apps'
              when src ~* 'android\.gm|mail|resend|outreach' then 'Email'
              when src ~* 'google|bing|duckduckgo|yahoo' then 'Google and other search'
              when src is null then 'Unknown'
              else 'Other sites' end as channel
    from v, d
)
select jsonb_build_object(
  'days', (select n from d),
  'counting_since', (select min(created_at) from public.page_events where visit_id is not null),
  'audiences', (select coalesce(jsonb_agg(r), '[]'::jsonb) from (
     select jsonb_build_object('period', period, 'who', case when vendor then 'vendors' else 'couples' end,
              'visits', count(*), 'saw_signup', count(*) filter (where saw_signup),
              'signups', count(*) filter (where signed_up),
              'one_page', round(avg((pv = 1)::int), 3), 'secs', round(avg(secs))) as r
       from c group by period, vendor) x),
  'channels', (select coalesce(jsonb_agg(r order by (r->>'visits')::int desc), '[]'::jsonb) from (
     select jsonb_build_object('channel', channel, 'visits', count(*), 'signups', count(*) filter (where signed_up),
              'one_page', round(avg((pv = 1)::int), 3), 'secs', round(avg(secs))) as r
       from c where period = 'now' group by channel) x),
  'articles', (select jsonb_build_object('visits', count(*), 'one_page', round(coalesce(avg((pv = 1)::int), 0), 3),
              'secs', round(coalesce(avg(secs), 0)), 'signups', count(*) filter (where signed_up))
       from c where period = 'now' and entry ~ '^/(blog|guides)/')
)
$function$;
revoke all on function public.growth_signals(integer) from public, anon, authenticated;
grant execute on function public.growth_signals(integer) to service_role;
