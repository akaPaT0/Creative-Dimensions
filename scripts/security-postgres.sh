#!/usr/bin/env bash
# Run only through pg_virtualenv. Creates a synthetic database inside that cluster.
set -euo pipefail
test "${CD_DISPOSABLE_PG:-}" = 1 && test "${PGHOST:-}" = localhost || {
  echo 'Run with pg_virtualenv env CD_DISPOSABLE_PG=1 bash scripts/security-postgres.sh' >&2
  exit 1
}
cd "$(dirname "$0")/.."
export PGDATABASE=cd_security_fixture
createdb "$PGDATABASE"
query() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }

query <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now(), last_sign_in_at timestamptz);
insert into auth.users (id, email) values
('00000000-0000-0000-0000-000000000001','shop@example.invalid'),
('00000000-0000-0000-0000-000000000002','canvas@example.invalid'),
('00000000-0000-0000-0000-000000000003','repeat@example.invalid');
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text, public bool, file_size_limit integer);
insert into storage.buckets values ('cc_assets','cc_assets',false,null),('product_images','product_images',true,null);
create table storage.objects (bucket_id text, name text);
insert into storage.objects values ('cc_assets','canvas-test'),('cd-customer-files','private-test');
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
-- Model the hosted Canvas bucket grants and retain a deliberately broad policy
-- so the shop policies must protect their own paths even with permissive rules.
create policy canvas_hosted_fixture on storage.objects for all to public
using (bucket_id = 'cc_assets') with check (bucket_id = 'cc_assets');
create policy broad_browser_fixture on storage.objects for all to authenticated using (true) with check (true);
SQL

for file in supabase-orders-schema.sql supabase-commerce-schema.sql supabase-security-rate-limits.sql supabase-security-checkout.sql supabase-security-storage.sql supabase-security-analytics.sql; do
  query -f "$file" >/dev/null
done

query -c 'grant select, insert, update, delete on public.orders to service_role; grant select on public.orders to authenticated'

# The deployment at 8a12afc allocates numbers with the old RPC and inserts an
# explicit JSON column list. Its writes must coexist with the additive schema.
query <<'SQL'
begin;
set local role service_role;
with numbers as (select public.cd_next_document_numbers() as value)
insert into public.orders (
  id, order_number, user_id, status, created_at, shipping_usd, subtotal_usd,
  discount_usd, total_usd, promo_code, invoice, tracking_history, address, items
)
select 'legacy-rollback-order', value->>'orderNumber', '00000000-0000-0000-0000-000000000001',
  'pending', now(), 5, 10, 0, 15, null,
  jsonb_build_object('invoiceNumber',value->>'invoiceNumber'), '[]', '{}', '[]' from numbers;
do $$
begin
  if not exists (
    select 1 from public.orders where id='legacy-rollback-order'
      and cd_idempotency_key is null and cd_request_digest is null
      and invoice->>'invoiceNumber' is not null and total_usd=15
  ) then raise exception 'Rollback deployment could not read its order'; end if;
end;
$$;
update public.orders set status='confirmed' where id='legacy-rollback-order';
insert into storage.objects (bucket_id,name) values
  ('product_images','avatars/legacy/photo.webp'),
  ('product_images','custom-requests/legacy.png'),
  ('product_images','order-previews/legacy.webp');
delete from storage.objects where bucket_id='product_images' and name='avatars/legacy/photo.webp';
rollback;
SQL

temp="$(mktemp -d)"
trap 'rm -f "$temp"/*.txt; rmdir "$temp"' EXIT
digest="$(printf '%064d' 0)"
for i in $(seq 1 12); do
  query -c "set role service_role; select public.cd_consume_rate_limit('fixture','$digest',5,60)" >"$temp/rate-$i.txt" &
done
wait
test "$(cat "$temp"/rate-*.txt | sed -n '/^0$/p' | wc -l)" -eq 5
test "$(cat "$temp"/rate-*.txt | sed -n '/^[1-9][0-9]*$/p' | wc -l)" -eq 7
query -c "update public.cd_rate_limits set expires_at = now() - interval '1 second'"
test "$(query -c "set role service_role; select public.cd_consume_rate_limit('fixture','$digest',5,60)")" = 0

place() {
  local customer="$1" key="$2" order="$3" fingerprint="${4:-$digest}"
  query -c "set role service_role; select public.cd_place_order('$customer','$key','$fingerprint','{\"id\":\"$order\",\"status\":\"pending\",\"invoice\":{},\"shipping_usd\":0,\"subtotal_usd\":0,\"discount_usd\":0,\"total_usd\":0,\"address\":{},\"items\":[],\"tracking_history\":[{\"at\":null}]}')->>'status';"
}
shop=00000000-0000-0000-0000-000000000001
repeat=00000000-0000-0000-0000-000000000003
key=10000000-0000-0000-0000-000000000001
for i in $(seq 1 8); do place "$repeat" "$key" "replay-$i" >"$temp/replay-$i.txt" & done
wait
test "$(cat "$temp"/replay-*.txt | sed -n '/^created$/p' | wc -l)" -eq 1
test "$(cat "$temp"/replay-*.txt | sed -n '/^replay$/p' | wc -l)" -eq 7
test "$(place "$repeat" "$key" conflict "$(printf '%064d' 1)")" = conflict
for i in $(seq 1 8); do place "$shop" "10000000-0000-0000-0000-00000000000$i" "order-$i" >"$temp/quota-$i.txt" & done
wait
test "$(cat "$temp"/quota-*.txt | sed -n '/^created$/p' | wc -l)" -eq 3
test "$(cat "$temp"/quota-*.txt | sed -n '/^limited$/p' | wc -l)" -eq 5
test "$(query -c 'select count(distinct order_number) from public.orders')" -eq 4

query <<'SQL'
do $$
begin
  if has_function_privilege('anon','public.cd_consume_rate_limit(text,text,integer,integer)','execute')
     or has_function_privilege('authenticated','public.cd_place_order(uuid,uuid,text,jsonb)','execute')
     or has_function_privilege('authenticated','public.cd_shop_customer_directory(uuid[])','execute') then
    raise exception 'Unexpected browser execute permission';
  end if;
end;
$$;
SQL
test "$(query -c "set role authenticated; set request.jwt.claim.sub = '$repeat'; select count(*) from public.orders")" -eq 1
test "$(query -c "set role authenticated; select string_agg(bucket_id, ',') from storage.objects")" = cc_assets
test "$(query -c "set role service_role; select email from public.cd_shop_customer_directory(array['$shop'::uuid,'00000000-0000-0000-0000-000000000002'::uuid])")" = shop@example.invalid
if query -c "set role authenticated; insert into storage.objects values ('cd-customer-files','denied')" 2>/dev/null; then
  echo 'Private bucket insert unexpectedly allowed' >&2
  exit 1
fi
if query -c "set role authenticated; insert into storage.objects values ('product_images','avatars/customer/new.png')" 2>/dev/null; then
  echo 'Browser-created avatar unexpectedly allowed' >&2
  exit 1
fi
# The shop migration preserves Canvas policy behavior. Exercise the separate
# proposed Canvas restriction without applying it to the production migration.
test "$(query -c "set role anon; select count(*) from storage.objects where bucket_id='cc_assets'")" -eq 1
query <<'SQL'
create policy canvas_proposed_service_only on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'cc_assets') with check (bucket_id <> 'cc_assets');
SQL
test "$(query -c "set role anon; select count(*) from storage.objects where bucket_id='cc_assets'")" -eq 0
test "$(query -c "set role authenticated; select count(*) from storage.objects where bucket_id='cc_assets'")" -eq 0
test "$(query -c "set role service_role; select count(*) from storage.objects where bucket_id='cc_assets'")" -eq 1
if query -c "set role authenticated; insert into storage.objects values ('cc_assets','denied')" 2>/dev/null; then
  echo 'Direct browser access to the isolated Canvas bucket unexpectedly allowed' >&2
  exit 1
fi

query -f supabase-security-rollback.sql >/dev/null
test "$(query -c "select count(*) from pg_policies where schemaname='storage' and policyname='canvas_proposed_service_only'")" -eq 1
test "$(query -c 'select count(*) from public.orders')" -eq 4
test "$(query -c "select count(*) from storage.objects where bucket_id='cd-customer-files'")" -eq 1
echo 'PostgreSQL passed: concurrent rate limits, expiry, idempotency, order quotas, database permissions, account isolation and data-preserving rollback.'
