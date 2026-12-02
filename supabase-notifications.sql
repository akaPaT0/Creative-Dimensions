begin;

create table if not exists public.cd_notify_broadcasts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('promo', 'event')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 240),
  url text,
  image_url text,
  audience jsonb not null check (coalesce(audience->>'platform', '') in ('all', 'app', 'web')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  device_count integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0
);

create table if not exists public.cd_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('order', 'back_in_stock', 'price_drop', 'review_reply', 'promo', 'event')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 240),
  url text,
  image_url text,
  data jsonb not null default '{}',
  broadcast_id uuid references public.cd_notify_broadcasts(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table if not exists public.cd_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  platform text not null check (platform in ('web', 'android')),
  token text not null unique,
  keys jsonb,
  promos boolean not null default true,
  app_version text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz,
  check ((platform = 'web' and keys is not null) or (platform = 'android' and keys is null))
);

-- Made-to-order listings are available by default, including existing products.
alter table public.products add column if not exists available boolean not null default true;

create index if not exists cd_notifications_user_created on public.cd_notifications (user_id, created_at desc);
create index if not exists cd_notifications_unread on public.cd_notifications (user_id) where read_at is null;
create index if not exists cd_notifications_created on public.cd_notifications (created_at);
create unique index if not exists cd_notifications_broadcast_user
  on public.cd_notifications (broadcast_id, user_id) where broadcast_id is not null;
create index if not exists cd_notify_broadcasts_created on public.cd_notify_broadcasts (created_at desc);
create index if not exists cd_push_devices_user on public.cd_push_devices (user_id);
create index if not exists cd_push_devices_promos on public.cd_push_devices (platform, id)
  where promos and disabled_at is null;
create index if not exists cd_notify_likes_product on public.user_likes (product_id, user_id);

alter table public.cd_notifications enable row level security;
alter table public.cd_notify_broadcasts enable row level security;
alter table public.cd_push_devices enable row level security;
revoke all on public.cd_notifications, public.cd_notify_broadcasts, public.cd_push_devices
  from public, anon, authenticated;
grant select, insert, update, delete on public.cd_notifications, public.cd_notify_broadcasts, public.cd_push_devices
  to service_role;

create or replace function public.cd_notify_register_device(
  p_user uuid, p_platform text, p_token text, p_keys jsonb, p_promos boolean, p_app_version text
) returns void language sql security invoker set search_path = ''
as $$
  insert into public.cd_push_devices as device (user_id, platform, token, keys, promos, app_version)
  values (p_user, p_platform, p_token, p_keys, coalesce(p_promos, true), p_app_version)
  on conflict (token) do update set
    user_id = excluded.user_id, platform = excluded.platform, keys = excluded.keys,
    promos = coalesce(p_promos, device.promos), app_version = coalesce(p_app_version, device.app_version),
    last_seen_at = clock_timestamp(), disabled_at = null;
$$;

create or replace function public.cd_notify_insert_likers(
  p_product text, p_kind text, p_title text, p_body text, p_url text, p_image text, p_data jsonb
) returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  recipients jsonb;
begin
  if p_kind is null or p_kind not in ('back_in_stock', 'price_drop') then
    raise exception 'Invalid product notification kind';
  end if;
  -- Claim the rolling window transactionally using the shop's existing limiter.
  -- The claim rolls back with the insert if the database write fails.
  if public.cd_consume_rate_limit('notify-product-' || p_kind, encode(sha256(convert_to(p_product, 'UTF8')), 'hex'), 1, 86400) <> 0 then
    return '[]'::jsonb;
  end if;
  with inserted as (
    insert into public.cd_notifications (user_id, kind, title, body, url, image_url, data)
    select user_id, p_kind, p_title, p_body, p_url, p_image, p_data
    from public.user_likes where product_id = p_product
    returning id, user_id
  )
  select coalesce(jsonb_agg(to_jsonb(inserted)), '[]'::jsonb) into recipients from inserted;
  return recipients;
end;
$$;

create or replace function public.cd_notify_matching_devices(p_audience jsonb)
returns setof public.cd_push_devices language sql stable security invoker set search_path = ''
as $$
  select d.* from public.cd_push_devices d
  where d.disabled_at is null and d.promos
    and (p_audience->>'platform' = 'all'
      or p_audience->>'platform' = case d.platform when 'android' then 'app' else 'web' end)
    and (p_audience->>'liked_product_id' is null or exists (
      select 1 from public.user_likes l where l.product_id = p_audience->>'liked_product_id' and l.user_id = d.user_id
    ));
$$;

create or replace function public.cd_notify_insert_broadcast_page(p_id uuid, p_after uuid)
returns uuid language sql security invoker set search_path = ''
as $$
  with broadcast as (select * from public.cd_notify_broadcasts where id = p_id),
  recipients as (
    select l.user_id from public.user_likes l cross join broadcast b
      where b.audience->>'platform' = 'all'
        and (b.audience->>'liked_product_id' is null or l.product_id = b.audience->>'liked_product_id')
    union
    select d.user_id from public.cd_push_devices d cross join broadcast b
      where d.user_id is not null
        and (b.audience->>'platform' = 'all'
          or b.audience->>'platform' = case d.platform when 'android' then 'app' else 'web' end)
        and (b.audience->>'liked_product_id' is null or exists (
          select 1 from public.user_likes l where l.product_id = b.audience->>'liked_product_id' and l.user_id = d.user_id
        ))
    union
    select shop.user_id from (
      select id as user_id from public.profiles
      union select user_id from public.orders
      union select user_id from public.user_wishlist
      union select user_id from public.user_addresses
    ) shop cross join broadcast b
      where b.audience->>'platform' = 'all' and b.audience->>'liked_product_id' is null
  ),
  page as (
    select user_id from recipients
    where user_id is not null and (p_after is null or user_id > p_after)
    order by user_id limit 500
  ),
  inserted as (
    insert into public.cd_notifications (user_id, kind, title, body, url, image_url, broadcast_id)
    select page.user_id, b.kind, b.title, b.body, b.url, b.image_url, b.id
    from page cross join broadcast b
    on conflict (broadcast_id, user_id) where broadcast_id is not null do nothing
  )
  select user_id from page order by user_id desc limit 1;
$$;

create or replace function public.cd_notifications_purge()
returns bigint language sql security invoker set search_path = ''
as $$
  with removed as (
    delete from public.cd_notifications where created_at < now() - interval '6 months' returning 1
  )
  select count(*) from removed;
$$;

revoke all on function public.cd_notify_register_device(uuid, text, text, jsonb, boolean, text),
  public.cd_notify_insert_likers(text, text, text, text, text, text, jsonb),
  public.cd_notify_matching_devices(jsonb), public.cd_notify_insert_broadcast_page(uuid, uuid),
  public.cd_notifications_purge() from public, anon, authenticated;
grant execute on function public.cd_notify_register_device(uuid, text, text, jsonb, boolean, text),
  public.cd_notify_insert_likers(text, text, text, text, text, text, jsonb),
  public.cd_notify_matching_devices(jsonb), public.cd_notify_insert_broadcast_page(uuid, uuid),
  public.cd_notifications_purge() to service_role;

notify pgrst, 'reload schema';
commit;

-- Rollback: roll back application code first. Export notification data if needed.
-- In a transaction drop the five functions above, then cd_notifications,
-- cd_push_devices and cd_notify_broadcasts. Drop cd_notify_likes_product.
-- Drop products.available only if its availability flags may be discarded.
-- Keep the prerequisite shop auth, orders and rate-limit schema in place.
