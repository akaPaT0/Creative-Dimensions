begin;

create table if not exists public.cd_rate_limits (
  scope text not null,
  subject text not null,
  requests integer not null,
  expires_at timestamptz not null,
  primary key (scope, subject)
);
create index if not exists cd_rate_limits_expiry on public.cd_rate_limits (expires_at);
alter table public.cd_rate_limits enable row level security;
revoke all on public.cd_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.cd_rate_limits to service_role;

create or replace function public.cd_consume_rate_limit(
  p_scope text, p_subject text, p_limit integer, p_seconds integer
) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  existing_expiry timestamptz;
begin
  if p_scope is null or length(p_scope) > 80 or p_subject is null
     or p_subject !~ '^[a-f0-9]{64}$' or p_limit is null or p_limit < 1
     or p_seconds is null or p_seconds not between 1 and 86400 then
    raise exception 'Invalid rate limit';
  end if;

  if random() < 0.02 then
    delete from public.cd_rate_limits
    where (scope, subject) in (
      select scope, subject from public.cd_rate_limits
      where expires_at <= clock_timestamp() order by expires_at
      limit 250 for update skip locked
    );
  end if;

  insert into public.cd_rate_limits as limits (scope, subject, requests, expires_at)
  values (p_scope, p_subject, 1, clock_timestamp() + make_interval(secs => p_seconds))
  on conflict (scope, subject) do update set
    requests = case when limits.expires_at <= clock_timestamp() then 1 else limits.requests + 1 end,
    expires_at = case when limits.expires_at <= clock_timestamp()
      then clock_timestamp() + make_interval(secs => p_seconds) else limits.expires_at end
  where limits.requests < p_limit or limits.expires_at <= clock_timestamp();

  if found then return 0; end if;

  select expires_at into existing_expiry from public.cd_rate_limits
  where scope = p_scope and subject = p_subject;
  return greatest(1, ceil(extract(epoch from existing_expiry - clock_timestamp()))::integer);
end;
$$;
revoke all on function public.cd_consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.cd_consume_rate_limit(text, text, integer, integer) to service_role;
notify pgrst, 'reload schema';
commit;
