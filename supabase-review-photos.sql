-- Apply after supabase-reviews-schema.sql. Existing reviews default to zero photos.
begin;

alter table public.cd_reviews
  add column if not exists photo_count smallint not null default 0 check (photo_count between 0 and 3);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cd-review-photos', 'cd-review-photos', false, 2000000, array['image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Deny access even when another application has a broad permissive Storage policy.
drop policy if exists cd_review_photos_private on storage.objects;
create policy cd_review_photos_private on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'cd-review-photos')
with check (bucket_id <> 'cd-review-photos');

drop policy if exists cd_review_photo_bucket_private on storage.buckets;
create policy cd_review_photo_bucket_private on storage.buckets as restrictive for all to anon, authenticated
using (id <> 'cd-review-photos')
with check (id <> 'cd-review-photos');

-- A reservation survives a failed or interrupted upload. Saving a pending
-- review cancels it in the same transaction as its insert.
create table if not exists public.cd_review_photo_cleanup (
  review_id uuid primary key,
  available_at timestamptz not null
);
create index if not exists cd_review_photo_cleanup_available_idx
  on public.cd_review_photo_cleanup (available_at);

alter table public.cd_review_photo_cleanup enable row level security;
revoke all on public.cd_review_photo_cleanup from public, anon, authenticated;
grant select, insert, update, delete on public.cd_review_photo_cleanup to service_role;

create or replace function public.cd_queue_review_photo_cleanup()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.photo_count > 0 then
      delete from public.cd_review_photo_cleanup where review_id = new.id and available_at > now();
      if not found then
        raise exception 'Review photos require a live upload reservation';
      end if;
    end if;
    return new;
  end if;

  if old.photo_count > 0 then
    if tg_op = 'DELETE' then
      insert into public.cd_review_photo_cleanup (review_id, available_at)
      values (old.id, now()) on conflict (review_id) do update set available_at = excluded.available_at;
    elsif old.status = 'pending' and new.status = 'hidden' then
      insert into public.cd_review_photo_cleanup (review_id, available_at)
      values (old.id, now()) on conflict (review_id) do update set available_at = excluded.available_at;
      new.photo_count := 0;
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.cd_queue_review_photo_cleanup() from public, anon, authenticated;
grant execute on function public.cd_queue_review_photo_cleanup() to service_role;

drop trigger if exists cd_review_photo_insert on public.cd_reviews;
create trigger cd_review_photo_insert after insert on public.cd_reviews
for each row execute function public.cd_queue_review_photo_cleanup();

drop trigger if exists cd_review_photo_remove on public.cd_reviews;
create trigger cd_review_photo_remove before update of status or delete on public.cd_reviews
for each row execute function public.cd_queue_review_photo_cleanup();

notify pgrst, 'reload schema';
commit;
