-- Edge-only counters keyed by HMAC. Phone numbers, codes and IPs are never stored here.
create table if not exists public.auth_attempt_windows (
  key_hash text primary key,
  started_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);
alter table public.auth_attempt_windows enable row level security;
revoke all on public.auth_attempt_windows from public, anon, authenticated;

create or replace function public.allow_auth_attempt(p_key text, p_seconds integer, p_limit integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare total integer;
begin
  if p_key !~ '^[a-f0-9]{64}$' or p_seconds not between 1 and 86400 or p_limit not between 1 and 1000 then
    raise exception 'Invalid rate limit input';
  end if;
  insert into public.auth_attempt_windows as w (key_hash, started_at, attempts)
    values (p_key, clock_timestamp(), 1)
    on conflict (key_hash) do update set
      attempts = case when w.started_at <= clock_timestamp() - make_interval(secs => p_seconds) then 1 else least(w.attempts + 1, 1001) end,
      started_at = case when w.started_at <= clock_timestamp() - make_interval(secs => p_seconds) then clock_timestamp() else w.started_at end
    returning attempts into total;
  if random() < 0.01 then
    delete from public.auth_attempt_windows where started_at < clock_timestamp() - interval '2 days';
  end if;
  return total <= p_limit;
end;
$$;
revoke all on function public.allow_auth_attempt(text,integer,integer) from public, anon, authenticated;
grant execute on function public.allow_auth_attempt(text,integer,integer) to service_role;

-- Selecting owned objects across buckets allows an interrupted deletion to be retried.
create or replace function public.account_owned_objects(p_user uuid)
returns table (bucket text, path text)
language sql stable security definer set search_path = ''
as $$ select bucket_id::text, name::text from storage.objects where owner_id=p_user::text order by bucket_id,name limit 100 $$;
revoke all on function public.account_owned_objects(uuid) from public, anon, authenticated;
grant execute on function public.account_owned_objects(uuid) to service_role;
