begin;
alter table public.orders add column if not exists cd_idempotency_key uuid;
alter table public.orders add column if not exists cd_request_digest text;
create unique index if not exists cd_orders_idempotency on public.orders (user_id, cd_idempotency_key)
  where cd_idempotency_key is not null;

create or replace function public.cd_place_order(p_user_id uuid, p_key uuid, p_digest text, p_order jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  item public.orders;
  numbers jsonb;
  placed_at timestamptz;
  recent_count integer;
  day_count integer;
  retry_delay integer := 0;
begin
  if p_user_id is null or p_key is null or p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid checkout identity';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('cd-checkout:' || p_user_id::text, 0));

  select * into item from public.orders where user_id = p_user_id and cd_idempotency_key = p_key;
  if found then
    if item.cd_request_digest is distinct from p_digest then return jsonb_build_object('status', 'conflict'); end if;
    return jsonb_build_object('status', 'replay', 'order', to_jsonb(item) - 'cd_request_digest' - 'cd_idempotency_key');
  end if;

  placed_at := clock_timestamp();
  select count(*) filter (where created_at > placed_at - interval '10 minutes'), count(*)
  into recent_count, day_count from public.orders
  where user_id = p_user_id and created_at > placed_at - interval '24 hours';

  if day_count >= 10 then
    select ceil(extract(epoch from created_at + interval '24 hours' - placed_at))::integer
      into retry_delay from public.orders
      where user_id = p_user_id order by created_at desc offset 9 limit 1;
  end if;
  if recent_count >= 3 then
    select greatest(retry_delay, ceil(extract(epoch from created_at + interval '10 minutes' - placed_at))::integer)
      into retry_delay from public.orders
      where user_id = p_user_id order by created_at desc offset 2 limit 1;
  end if;
  if retry_delay > 0 then
    return jsonb_build_object('status', 'limited', 'retryAfter', retry_delay);
  end if;

  numbers := public.cd_next_document_numbers();
  item := jsonb_populate_record(null::public.orders, p_order);
  item.user_id := p_user_id;
  item.order_number := numbers->>'orderNumber';
  item.created_at := placed_at;
  item.invoice := item.invoice || jsonb_build_object('invoiceNumber', numbers->>'invoiceNumber', 'issuedAt', placed_at);
  item.tracking_history := jsonb_set(item.tracking_history, '{0,at}', to_jsonb(placed_at));
  item.cd_idempotency_key := p_key;
  item.cd_request_digest := p_digest;

  insert into public.orders (
    id, order_number, user_id, status, created_at, shipping_usd, subtotal_usd,
    discount_usd, total_usd, promo_code, invoice, tracking_history, address,
    items, cd_idempotency_key, cd_request_digest
  ) values (
    item.id, item.order_number, item.user_id, item.status, item.created_at, item.shipping_usd,
    item.subtotal_usd, item.discount_usd, item.total_usd, item.promo_code, item.invoice,
    item.tracking_history, item.address, item.items, item.cd_idempotency_key, item.cd_request_digest
  );
  return jsonb_build_object('status', 'created', 'order', to_jsonb(item) - 'cd_request_digest' - 'cd_idempotency_key');
end;
$$;
revoke all on function public.cd_place_order(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.cd_place_order(uuid, uuid, text, jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
