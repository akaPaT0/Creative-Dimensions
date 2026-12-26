-- Creative Dimensions products: the date each product was added, so New Arrivals
-- and Featured can show newest first. Apply to project ypevaawhxhupjxjgkwdp.
-- Additive and rerunnable. Existing rows get their first photo upload date;
-- new rows get now() by themselves, and editing a product never changes it.
begin;

alter table public.products add column if not exists created_at timestamptz;

update public.products p set created_at = d.added::timestamptz
from (values
  ('FAHA001', '2026-12-26T01:42:20Z'),
  ('FAHP001', '2026-12-26T01:40:55Z'),
  ('FAMA006', '2026-12-26T01:33:53Z'),
  ('FAMA005', '2026-12-26T01:27:08Z'),
  ('FAMA004', '2026-12-26T01:23:09Z'),
  ('FAMA003', '2026-12-26T01:14:32Z'),
  ('FAMA002', '2026-12-26T01:03:21Z'),
  ('FAMA001', '2026-12-26T00:57:02Z'),
  ('CH033', '2026-11-14T03:04:36Z'),
  ('CH032', '2026-11-14T03:04:31Z'),
  ('CH031', '2026-11-14T03:04:26Z'),
  ('CH030', '2026-11-14T03:04:21Z'),
  ('CH029', '2026-11-14T03:04:15Z'),
  ('CH028', '2026-11-14T03:04:10Z'),
  ('CH027', '2026-11-14T03:04:06Z'),
  ('CH026', '2026-11-14T03:03:59Z'),
  ('CH025', '2026-11-14T03:03:54Z'),
  ('CH024', '2026-11-14T03:03:49Z'),
  ('CH023', '2026-11-14T03:03:45Z'),
  ('CH022', '2026-11-14T03:03:39Z'),
  ('CH021', '2026-11-14T03:03:32Z'),
  ('CH020', '2026-11-14T03:03:23Z'),
  ('CH019', '2026-11-14T03:03:18Z'),
  ('CH018', '2026-11-14T03:03:12Z'),
  ('CH017', '2026-11-14T03:03:07Z'),
  ('CH016', '2026-11-14T03:03:02Z'),
  ('CH015', '2026-11-14T03:02:47Z'),
  ('CH014', '2026-11-14T03:02:42Z'),
  ('CH013', '2026-11-14T03:02:37Z'),
  ('CH012', '2026-11-14T03:02:19Z'),
  ('CH011', '2026-11-14T03:02:14Z'),
  ('CH010', '2026-11-14T02:47:47Z'),
  ('CH009', '2026-11-14T02:47:37Z'),
  ('CH008', '2026-11-14T02:41:51Z'),
  ('CH007', '2026-11-14T02:39:40Z'),
  ('CH006', '2026-11-14T02:39:35Z'),
  ('CH005', '2026-11-14T02:39:30Z'),
  ('CH004', '2026-11-14T02:39:24Z'),
  ('CH003', '2026-11-14T02:39:18Z'),
  ('CH002', '2026-11-14T02:39:12Z'),
  ('CH001', '2026-11-14T02:39:06Z'),
  ('HA008', '2026-11-09T00:43:32Z'),
  ('HA007', '2026-11-09T00:43:22Z'),
  ('HA006', '2026-11-09T00:43:12Z'),
  ('HA005', '2026-11-09T00:43:02Z'),
  ('HA004', '2026-11-09T00:42:52Z'),
  ('HA003', '2026-11-09T00:42:38Z'),
  ('HA002', '2026-11-09T00:42:21Z'),
  ('HA001', '2026-11-09T00:41:58Z'),
  ('KEFI001', '2026-03-21T00:30:34Z'),
  ('KEFA001', '2026-03-21T00:27:03Z'),
  ('FASW001', '2026-03-21T00:26:12Z'),
  ('FAMI001', '2026-03-21T00:23:37Z'),
  ('DEOF003', '2026-03-21T00:08:07Z'),
  ('DEOF002', '2026-03-21T00:07:30Z'),
  ('DEOF001', '2026-03-21T00:07:10Z'),
  ('ACTO001', '2026-03-21T00:05:03Z'),
  ('ACLI005', '2026-03-20T23:59:35Z'),
  ('ACLI004', '2026-03-20T23:59:12Z'),
  ('ACLI003', '2026-03-20T23:58:52Z'),
  ('ACLI002', '2026-03-20T23:58:35Z'),
  ('ACLI001', '2026-03-20T23:58:06Z'),
  ('KECA012', '2026-03-19T21:56:40Z'),
  ('KECA010', '2026-03-19T21:53:57Z'),
  ('KECA009', '2026-03-19T21:51:03Z'),
  ('KECA008', '2026-03-19T21:46:39Z'),
  ('KECA007', '2026-03-19T21:44:40Z'),
  ('KECA006', '2026-03-19T21:28:02Z'),
  ('KECA005', '2026-03-19T21:27:38Z'),
  ('KECA004', '2026-03-19T21:27:12Z'),
  ('KECA003', '2026-03-19T21:26:02Z'),
  ('KECA002', '2026-03-19T21:21:41Z'),
  ('KECA001', '2026-03-19T21:17:20Z'),
  ('KECU002', '2026-03-19T21:15:48Z'),
  ('KECU001', '2026-03-19T21:14:25Z')
) as d(sku, added)
where p."SKU" = d.sku and p.created_at is null;

-- Anything added after this list was made.
update public.products set created_at = now() where created_at is null;

alter table public.products alter column created_at set default now();

comment on column public.products.created_at is
  'When the product was added. Sorts New Arrivals and Featured (newest first). Never change it on edits.';

notify pgrst, 'reload schema';
commit;
