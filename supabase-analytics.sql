begin;

-- First-party shop analytics. Server-only: RLS is on with no policies and the
-- browser roles have no grants, so only the shop's service-role code reads or
-- writes these tables. Rows older than 12 months are removed by
-- cd_analytics_purge(), which the collection endpoint calls now and then.

create table if not exists public.cd_analytics_visitors (
  id uuid primary key,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  first_source text,
  first_medium text,
  first_referrer text,
  first_landing text,
  first_share_code text,
  user_id uuid,
  platform text not null default 'web',
  country text,
  city text,
  device text,
  os text,
  browser text,
  session_count int not null default 0,
  order_count int not null default 0
);

create table if not exists public.cd_analytics_sessions (
  id uuid primary key,
  visitor_id uuid not null references public.cd_analytics_visitors(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  source text not null,
  medium text,
  ai_source text,
  referrer text,
  landing_path text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  share_code text,
  in_app text,
  platform text not null default 'web',
  country text,
  city text,
  device text,
  os text,
  browser text,
  user_id uuid,
  page_count int not null default 0,
  event_count int not null default 0,
  bot_suspect boolean not null default false,
  ordered boolean not null default false,
  order_ids text[] not null default '{}'
);

create table if not exists public.cd_analytics_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  session_id uuid not null references public.cd_analytics_sessions(id) on delete cascade,
  visitor_id uuid not null,
  type text not null,
  path text,
  product_slug text,
  category text,
  props jsonb not null default '{}',
  platform text not null default 'web'
);

create table if not exists public.cd_analytics_bot_hits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  bot_name text not null,
  bot_kind text not null,
  operator text,
  path text not null,
  query text,
  user_agent text,
  country text,
  referer text
);

create table if not exists public.cd_analytics_shares (
  code text primary key check (code ~ '^[a-z0-9]{8}$'),
  created_at timestamptz not null default now(),
  path text not null,
  product_slug text,
  channel text,
  sharer_visitor_id uuid,
  sharer_user_id uuid,
  opens int not null default 0
);

create index if not exists cd_analytics_events_session_idx on public.cd_analytics_events (session_id);
create index if not exists cd_analytics_events_at_idx on public.cd_analytics_events (at);
create index if not exists cd_analytics_events_type_at_idx on public.cd_analytics_events (type, at);
create index if not exists cd_analytics_events_product_at_idx on public.cd_analytics_events (product_slug, at);
create index if not exists cd_analytics_sessions_started_idx on public.cd_analytics_sessions (started_at);
create index if not exists cd_analytics_sessions_visitor_idx on public.cd_analytics_sessions (visitor_id);
create index if not exists cd_analytics_sessions_source_idx on public.cd_analytics_sessions (source, started_at);
create index if not exists cd_analytics_sessions_share_idx on public.cd_analytics_sessions (share_code);
create index if not exists cd_analytics_visitors_last_seen_idx on public.cd_analytics_visitors (last_seen);
create index if not exists cd_analytics_bot_hits_at_idx on public.cd_analytics_bot_hits (at);
create index if not exists cd_analytics_bot_hits_kind_at_idx on public.cd_analytics_bot_hits (bot_kind, at);
create index if not exists cd_analytics_shares_created_idx on public.cd_analytics_shares (created_at);

alter table public.cd_analytics_visitors enable row level security;
alter table public.cd_analytics_sessions enable row level security;
alter table public.cd_analytics_events enable row level security;
alter table public.cd_analytics_bot_hits enable row level security;
alter table public.cd_analytics_shares enable row level security;

revoke all on table public.cd_analytics_visitors, public.cd_analytics_sessions, public.cd_analytics_events,
  public.cd_analytics_bot_hits, public.cd_analytics_shares from public, anon, authenticated;
revoke all on sequence public.cd_analytics_events_id_seq, public.cd_analytics_bot_hits_id_seq
  from public, anon, authenticated;
grant select, insert, update, delete on table public.cd_analytics_visitors, public.cd_analytics_sessions,
  public.cd_analytics_events, public.cd_analytics_bot_hits, public.cd_analytics_shares to service_role;
grant usage, select on sequence public.cd_analytics_events_id_seq, public.cd_analytics_bot_hits_id_seq to service_role;

-- One browser batch in one round trip. The route has already validated and
-- capped everything in p:
-- { vid, sid, platform, user_id?, country?, city?,
--   session: { source, medium, ai_source, referrer, landing_path, utm_source, utm_medium,
--              utm_campaign, share_code, in_app, device, os, browser, bot_suspect },
--   events: [{ type, at, path, product_slug, category, props }] }
-- First-touch visitor and session fields are written only when the row is created.
create or replace function public.cd_analytics_collect(p jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  v_vid uuid := (p->>'vid')::uuid;
  v_sid uuid := (p->>'sid')::uuid;
  v_platform text := coalesce(p->>'platform', 'web');
  v_user uuid := nullif(p->>'user_id', '')::uuid;
  s jsonb := coalesce(p->'session', '{}'::jsonb);
  e jsonb := coalesce(p->'events', '[]'::jsonb);
  v_owner uuid;
  v_new boolean := false;
begin
  insert into public.cd_analytics_visitors as v
    (id, first_source, first_medium, first_referrer, first_landing, first_share_code,
     user_id, platform, country, city, device, os, browser)
  values
    (v_vid, coalesce(s->>'source', 'direct'), s->>'medium', s->>'referrer', s->>'landing_path', s->>'share_code',
     v_user, v_platform, p->>'country', p->>'city', s->>'device', s->>'os', s->>'browser')
  on conflict (id) do update set
    last_seen = now(),
    -- A placeholder written by an order that arrived first gets the real first touch.
    first_source = case when v.first_medium = 'unknown' then excluded.first_source else v.first_source end,
    first_medium = case when v.first_medium = 'unknown' then excluded.first_medium else v.first_medium end,
    first_referrer = case when v.first_medium = 'unknown' then excluded.first_referrer else v.first_referrer end,
    first_landing = case when v.first_medium = 'unknown' then excluded.first_landing else v.first_landing end,
    first_share_code = case when v.first_medium = 'unknown' then excluded.first_share_code else v.first_share_code end,
    user_id = coalesce(excluded.user_id, v.user_id),
    country = coalesce(excluded.country, v.country),
    city = coalesce(excluded.city, v.city),
    device = coalesce(excluded.device, v.device),
    os = coalesce(excluded.os, v.os),
    browser = coalesce(excluded.browser, v.browser);

  insert into public.cd_analytics_sessions as ss
    (id, visitor_id, source, medium, ai_source, referrer, landing_path, utm_source, utm_medium, utm_campaign,
     share_code, in_app, platform, country, city, device, os, browser, user_id, bot_suspect)
  values
    (v_sid, v_vid, coalesce(s->>'source', 'direct'), s->>'medium', s->>'ai_source', s->>'referrer', s->>'landing_path',
     s->>'utm_source', s->>'utm_medium', s->>'utm_campaign', s->>'share_code', s->>'in_app', v_platform,
     p->>'country', p->>'city', s->>'device', s->>'os', s->>'browser', v_user, coalesce((s->>'bot_suspect')::boolean, false))
  -- Only a placeholder session from cd_analytics_record_order is filled in later.
  on conflict (id) do update set
    source = excluded.source, medium = excluded.medium, ai_source = excluded.ai_source,
    referrer = excluded.referrer, landing_path = excluded.landing_path, utm_source = excluded.utm_source,
    utm_medium = excluded.utm_medium, utm_campaign = excluded.utm_campaign, share_code = excluded.share_code,
    in_app = excluded.in_app, device = excluded.device, os = excluded.os, browser = excluded.browser
  where ss.medium = 'unknown' and ss.visitor_id = excluded.visitor_id
  returning (xmax = 0) into v_new;

  if coalesce(v_new, false) then
    update public.cd_analytics_visitors set session_count = session_count + 1 where id = v_vid;
  else
    -- A session id belongs to the visitor that created it.
    select visitor_id into v_owner from public.cd_analytics_sessions where id = v_sid;
    if v_owner is distinct from v_vid then return; end if;
  end if;

  update public.cd_analytics_sessions set
    last_at = now(),
    page_count = page_count + (select count(*) from jsonb_array_elements(e) x where x->>'type' = 'page_view'),
    event_count = event_count + jsonb_array_length(e),
    user_id = coalesce(v_user, user_id),
    bot_suspect = bot_suspect or coalesce((s->>'bot_suspect')::boolean, false)
  where id = v_sid;

  insert into public.cd_analytics_events (at, session_id, visitor_id, type, path, product_slug, category, props, platform)
  select coalesce((x->>'at')::timestamptz, now()), v_sid, v_vid, x->>'type', x->>'path', x->>'product_slug',
    x->>'category', coalesce(x->'props', '{}'::jsonb), v_platform
  from jsonb_array_elements(e) x;

  insert into public.cd_analytics_shares (code, path, product_slug, channel, sharer_visitor_id, sharer_user_id)
  select x->'props'->>'code', coalesce(x->'props'->>'path', x->>'path', '/'), x->>'product_slug',
    x->'props'->>'channel', v_vid, v_user
  from jsonb_array_elements(e) x
  where x->>'type' = 'share_created' and (x->'props'->>'code') ~ '^[a-z0-9]{8}$'
  on conflict (code) do nothing;

  update public.cd_analytics_shares sh set opens = sh.opens + o.n
  from (
    select x->'props'->>'code' as code, count(*)::int as n
    from jsonb_array_elements(e) x
    where x->>'type' = 'share_open'
    group by 1
  ) o
  where sh.code = o.code;
end;
$$;

-- Server-side order record from /api/orders. Creates a minimal visitor and
-- session when the browser's batch has not arrived (or the app sent the ids).
-- p: { vid, sid, platform, user_id?, country?, city?, order_id, path?, props }
create or replace function public.cd_analytics_record_order(p jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  v_vid uuid := (p->>'vid')::uuid;
  v_sid uuid := (p->>'sid')::uuid;
  v_platform text := coalesce(p->>'platform', 'web');
  v_user uuid := nullif(p->>'user_id', '')::uuid;
  v_order text := p->>'order_id';
  v_owner uuid;
  v_new_session boolean := false;
  v_seen boolean;
begin
  -- Placeholders (medium 'unknown') until the visitor's own tracker batch fills them in.
  insert into public.cd_analytics_visitors as v (id, first_source, first_medium, user_id, platform, country, city)
  values (v_vid, 'other', 'unknown', v_user, v_platform, p->>'country', p->>'city')
  on conflict (id) do update set last_seen = now(), user_id = coalesce(excluded.user_id, v.user_id);

  insert into public.cd_analytics_sessions (id, visitor_id, source, medium, platform, country, city, user_id)
  values (v_sid, v_vid, 'other', 'unknown', v_platform, p->>'country', p->>'city', v_user)
  on conflict (id) do nothing
  returning true into v_new_session;
  if coalesce(v_new_session, false) then
    update public.cd_analytics_visitors set session_count = session_count + 1 where id = v_vid;
  end if;

  -- Credit the visitor that owns the session.
  select visitor_id, v_order = any(order_ids) into v_owner, v_seen from public.cd_analytics_sessions where id = v_sid;
  if v_seen then return; end if;

  update public.cd_analytics_sessions set
    ordered = true,
    order_ids = array_append(order_ids, v_order),
    last_at = now(),
    event_count = event_count + 1,
    user_id = coalesce(v_user, user_id)
  where id = v_sid;
  update public.cd_analytics_visitors set order_count = order_count + 1, last_seen = now() where id = v_owner;

  insert into public.cd_analytics_events (session_id, visitor_id, type, path, props, platform)
  values (v_sid, v_owner, 'order_placed', coalesce(p->>'path', '/checkout'), coalesce(p->'props', '{}'::jsonb), v_platform);
end;
$$;

-- Keep analytics for 12 months.
create or replace function public.cd_analytics_purge()
returns void language sql security invoker set search_path = ''
as $$
  delete from public.cd_analytics_events where at < now() - interval '12 months';
  delete from public.cd_analytics_sessions where last_at < now() - interval '12 months';
  delete from public.cd_analytics_visitors where last_seen < now() - interval '12 months';
  delete from public.cd_analytics_bot_hits where at < now() - interval '12 months';
  delete from public.cd_analytics_shares where created_at < now() - interval '12 months';
$$;

revoke all on function public.cd_analytics_collect(jsonb), public.cd_analytics_record_order(jsonb),
  public.cd_analytics_purge() from public, anon, authenticated;
grant execute on function public.cd_analytics_collect(jsonb), public.cd_analytics_record_order(jsonb),
  public.cd_analytics_purge() to service_role;

notify pgrst, 'reload schema';
commit;

-- Rollback:
-- drop function if exists public.cd_analytics_collect(jsonb), public.cd_analytics_record_order(jsonb), public.cd_analytics_purge();
-- drop table if exists public.cd_analytics_events, public.cd_analytics_sessions, public.cd_analytics_visitors,
--   public.cd_analytics_bot_hits, public.cd_analytics_shares;
