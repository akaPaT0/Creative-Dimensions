begin;
-- Private, service-role-only. Existing catalog and Canvas policies are untouched.
insert into storage.buckets (id, name, public, file_size_limit)
values ('cd-customer-files','cd-customer-files',false,4194304)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- Restrictive policies also protect the bucket against shared permissive policies.
drop policy if exists cd_customer_files_private on storage.objects;
create policy cd_customer_files_private on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'cd-customer-files')
with check (bucket_id <> 'cd-customer-files');

-- Keep browser writes out of the prefixes that are managed by the shop server.
drop policy if exists cd_managed_legacy_insert on storage.objects;
create policy cd_managed_legacy_insert on storage.objects as restrictive for insert to anon, authenticated
with check (bucket_id <> 'product_images' or split_part(name,'/',1) not in ('avatars','custom-requests','order-previews'));
drop policy if exists cd_managed_legacy_update on storage.objects;
create policy cd_managed_legacy_update on storage.objects as restrictive for update to anon, authenticated
using (bucket_id <> 'product_images' or split_part(name,'/',1) not in ('avatars','custom-requests','order-previews'))
with check (bucket_id <> 'product_images' or split_part(name,'/',1) not in ('avatars','custom-requests','order-previews'));
drop policy if exists cd_managed_legacy_delete on storage.objects;
create policy cd_managed_legacy_delete on storage.objects as restrictive for delete to anon, authenticated
using (bucket_id <> 'product_images' or split_part(name,'/',1) not in ('avatars','custom-requests','order-previews'));
commit;
