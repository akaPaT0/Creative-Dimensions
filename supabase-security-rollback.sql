-- Run only after rolling back the application. Keep the order columns and
-- private bucket to preserve data and permit a safe re-release.
begin;
drop function if exists public.cd_place_order(uuid, uuid, text, jsonb);
drop function if exists public.cd_shop_customer_directory(uuid[]);
drop function if exists public.cd_shop_customers();
drop function if exists public.cd_consume_rate_limit(text, text, integer, integer);
-- Keep the private bucket policy while any private files exist.
drop policy if exists cd_managed_legacy_insert on storage.objects;
drop policy if exists cd_managed_legacy_update on storage.objects;
drop policy if exists cd_managed_legacy_delete on storage.objects;
notify pgrst, 'reload schema';
commit;
