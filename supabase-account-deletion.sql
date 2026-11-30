begin;

-- Keep a deleted customer's orders as unlinked business records. The account,
-- profile, addresses, likes and wishlist still cascade with the login.
alter table public.orders alter column user_id drop not null;
alter table public.orders drop constraint if exists orders_user_id_fkey;
alter table public.orders add constraint orders_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- Unlinked orders are not customers.
create or replace function public.cd_shop_customers()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with customers as (
    select user_id, max(created_at) as last_order from public.orders
    where user_id is not null group by user_id
  )
  select jsonb_build_object(
    'total', count(*),
    'last_week', count(*) filter (where last_order > now() - interval '7 days'),
    'recent', coalesce((select jsonb_agg(user_id) from (
      select user_id from customers order by last_order desc, user_id limit 25
    ) ranked), '[]'::jsonb)
  ) from customers;
$$;

revoke all on function public.cd_shop_customers() from public, anon, authenticated;
grant execute on function public.cd_shop_customers() to service_role;
notify pgrst, 'reload schema';
commit;

-- Rollback (only while no order has a null user_id):
-- alter table public.orders drop constraint orders_user_id_fkey;
-- alter table public.orders add constraint orders_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
-- alter table public.orders alter column user_id set not null;
