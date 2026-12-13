#!/usr/bin/env bash
# Run with pg_virtualenv env CD_DISPOSABLE_PG=1 bash scripts/review-photos-postgres.sh
set -euo pipefail
test "${CD_DISPOSABLE_PG:-}" = 1 && test "${PGHOST:-}" = localhost
cd "$(dirname "$0")/.."
export PGDATABASE=cd_review_photos_fixture
createdb "$PGDATABASE"
query() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }

query <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]
);
alter table storage.buckets enable row level security;
grant select, insert, update, delete on storage.buckets to anon, authenticated, service_role;
create policy fixture_existing_broad_bucket_policy on storage.buckets for all to public
  using (true) with check (true);
create table storage.objects (bucket_id text, name text);
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
alter table storage.objects enable row level security;
create policy fixture_existing_broad_policy on storage.objects for all to public
  using (true) with check (true);
insert into storage.objects values ('cd-review-photos', 'private-fixture'), ('unrelated-assets', 'fixture');
SQL

query -f supabase-reviews-schema.sql
query -c "insert into public.cd_reviews (name,rating,comment) values ('Text only', 5, 'Synthetic old review')"
query -f supabase-review-photos.sql
query -f supabase-review-photos.sql

query <<'SQL'
do $$
begin
  assert (select photo_count = 0 from public.cd_reviews where name = 'Text only'), 'Legacy review has no photos';
  assert (select not public and allowed_mime_types = array['image/webp']
    from storage.buckets where id = 'cd-review-photos'), 'Review bucket is private and WebP only';
  assert not has_table_privilege('anon', 'public.cd_review_photo_cleanup', 'select'), 'Anon queue access';
  assert not has_table_privilege('authenticated', 'public.cd_review_photo_cleanup', 'delete'), 'Browser queue access';
end $$;

set role anon;
do $$
begin
  assert (select count(*) = 1 from storage.objects), 'Only unrelated Storage is visible to anon';
end $$;
set role authenticated;
do $$
begin
  assert (select count(*) = 1 from storage.objects), 'Only unrelated Storage is visible to authenticated';
  assert not exists (select id from storage.buckets where id = 'cd-review-photos'), 'Browser cannot see the review bucket';
  update storage.buckets set public = true where id = 'cd-review-photos';
  assert not found, 'Browser cannot make the private bucket public';
  begin
    insert into storage.objects values ('cd-review-photos', 'blocked');
    raise exception 'Browser write unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

set role service_role;
do $$
declare
  review_key uuid := gen_random_uuid();
  rejected_key uuid := gen_random_uuid();
  expired_key uuid := gen_random_uuid();
begin
  insert into public.cd_review_photo_cleanup values
    (review_key, now() + interval '1 hour'),
    (rejected_key, now() + interval '1 hour'),
    (expired_key, now() - interval '1 second');
  insert into public.cd_reviews (id,name,rating,comment,photo_count) values
    (review_key, 'Sample', 5, 'Synthetic approved review', 3),
    (rejected_key, 'Sample', 4, 'Synthetic rejected review', 1);
  assert (select count(*) = 1 from public.cd_review_photo_cleanup), 'Successful inserts cleared reservations';
  assert (select count(*) = 0 from public.cd_reviews where id in (review_key, rejected_key) and status = 'approved'),
    'Photo reviews start pending';
  update public.cd_reviews set status = 'approved' where id = review_key;
  update public.cd_reviews set status = 'hidden' where id = review_key;
  assert (select photo_count = 3 from public.cd_reviews where id = review_key), 'Approved hide is reversible';
  update public.cd_reviews set status = 'hidden' where id = rejected_key;
  assert (select photo_count = 0 from public.cd_reviews where id = rejected_key), 'Rejection detached photos';
  delete from public.cd_reviews where id = review_key;
  assert (select count(*) = 3 from public.cd_review_photo_cleanup where available_at <= now()),
    'Delete, rejection and abandoned upload each remain queued';
end $$;
SQL

echo 'Review photo migration, moderation, retry queue and Storage RLS checks passed.'
