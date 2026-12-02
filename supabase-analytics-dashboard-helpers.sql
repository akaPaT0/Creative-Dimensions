-- OPTIONAL helpers for the admin analytics dashboard (/admin/analytics). NOT APPLIED.
--
-- Apply only AFTER the analytics tables migration (cd_analytics_visitors, _sessions,
-- _events, _bot_hits, _shares) and only if the dashboard gets slow. The dashboard
-- does not call these functions today: it reads date-bounded, capped rows through
-- the service role and totals them in the server route. These functions do the same
-- totals inside Postgres for when traffic grows.
--
-- Read-only, additive and rerunnable. Only the server (service_role) may execute them.
-- Rollback: drop the four functions and the index at the bottom.

begin;

-- Human (non-bot) visitors, sessions and ordered sessions per local day.
create or replace function public.cd_analytics_daily(p_from timestamptz, p_to timestamptz, p_tz text default 'Asia/Beirut')
returns table (day date, visitors bigint, sessions bigint, ordered_sessions bigint)
language sql stable security invoker set search_path = ''
as $$
  select (s.started_at at time zone p_tz)::date as day,
    count(distinct s.visitor_id), count(*), count(*) filter (where s.ordered)
  from public.cd_analytics_sessions s
  where s.started_at >= p_from and s.started_at < p_to and not s.bot_suspect
  group by 1 order by 1;
$$;

-- Sessions, visitors and ordered sessions per source / medium / AI source / in-app browser.
create or replace function public.cd_analytics_sources(p_from timestamptz, p_to timestamptz)
returns table (source text, medium text, ai_source text, in_app text, sessions bigint, visitors bigint, ordered_sessions bigint)
language sql stable security invoker set search_path = ''
as $$
  select s.source, s.medium, s.ai_source, s.in_app,
    count(*), count(distinct s.visitor_id), count(*) filter (where s.ordered)
  from public.cd_analytics_sessions s
  where s.started_at >= p_from and s.started_at < p_to and not s.bot_suspect
  group by 1, 2, 3, 4 order by 5 desc;
$$;

-- Crawler hits per local day and bot kind.
create or replace function public.cd_analytics_bot_daily(p_from timestamptz, p_to timestamptz, p_tz text default 'Asia/Beirut')
returns table (day date, bot_kind text, hits bigint)
language sql stable security invoker set search_path = ''
as $$
  select (b.at at time zone p_tz)::date, b.bot_kind, count(*)
  from public.cd_analytics_bot_hits b
  where b.at >= p_from and b.at < p_to
  group by 1, 2 order by 1, 2;
$$;

-- Sessions that reached each shopping step (product_view → add_to_cart → checkout_start → order_placed).
create or replace function public.cd_analytics_funnel(p_from timestamptz, p_to timestamptz)
returns table (step text, sessions bigint)
language sql stable security invoker set search_path = ''
as $$
  select e.type, count(distinct e.session_id)
  from public.cd_analytics_events e
  join public.cd_analytics_sessions s on s.id = e.session_id and not s.bot_suspect
  where e.at >= p_from and e.at < p_to
    and e.type in ('product_view', 'add_to_cart', 'checkout_start', 'order_placed')
  group by 1;
$$;

-- "Pages taken by AI training bots" and "link previews per page" group bot hits by path.
create index if not exists cd_analytics_bot_hits_kind_path_at_idx
  on public.cd_analytics_bot_hits (bot_kind, path, at);

revoke all on function
  public.cd_analytics_daily(timestamptz, timestamptz, text),
  public.cd_analytics_sources(timestamptz, timestamptz),
  public.cd_analytics_bot_daily(timestamptz, timestamptz, text),
  public.cd_analytics_funnel(timestamptz, timestamptz)
from public, anon, authenticated;
grant execute on function
  public.cd_analytics_daily(timestamptz, timestamptz, text),
  public.cd_analytics_sources(timestamptz, timestamptz),
  public.cd_analytics_bot_daily(timestamptz, timestamptz, text),
  public.cd_analytics_funnel(timestamptz, timestamptz)
to service_role;

notify pgrst, 'reload schema';
commit;
