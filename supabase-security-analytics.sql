begin;

-- Return project identity fields only for verified shop customers. Only the
-- server-side shop admin routes may call these functions.
create or replace function public.cd_shop_customer_directory(p_ids uuid[])
returns table (id uuid, email text, full_name text, username text, created_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text,
    coalesce(nullif(trim(concat_ws(' ', u.raw_user_meta_data->>'first_name', u.raw_user_meta_data->>'last_name')), ''),
      nullif(u.raw_user_meta_data->>'name',''), split_part(u.email, '@', 1), 'Customer'),
    coalesce(u.raw_user_meta_data->>'username',''), u.created_at, u.last_sign_in_at
  from auth.users u
  where u.id = any(p_ids) and exists (select 1 from public.orders o where o.user_id = u.id);
$$;

create or replace function public.cd_shop_customers()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with customers as (
    select user_id, max(created_at) as last_order from public.orders group by user_id
  )
  select jsonb_build_object(
    'total', count(*),
    'last_week', count(*) filter (where last_order > now() - interval '7 days'),
    'recent', coalesce((select jsonb_agg(user_id) from (
      select user_id from customers order by last_order desc, user_id limit 25
    ) ranked), '[]'::jsonb)
  ) from customers;
$$;

revoke all on function public.cd_shop_customer_directory(uuid[]), public.cd_shop_customers() from public, anon, authenticated;
grant execute on function public.cd_shop_customer_directory(uuid[]), public.cd_shop_customers() to service_role;
notify pgrst, 'reload schema';
commit;
