-- Text moderation paused: keep functions, make the checks no-ops.
create or replace function public.assert_safe_market_payload(value jsonb) returns void
language plpgsql as $$
begin
  -- Paused: text moderation disabled. Original recursive check via safe_market_text() is kept in earlier migration.
  return;
end $$;

create or replace function public.enforce_safe_profile_text() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Paused: text moderation disabled.
  return new;
end $$;