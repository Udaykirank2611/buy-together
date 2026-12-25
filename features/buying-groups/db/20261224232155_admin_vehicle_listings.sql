-- Apply through Lovable to protect both market_action creation paths, including older clients.
-- This replaces the group-only trigger and also works when it has never been installed.
begin;

create or replace function public.guard_vehicle_listing_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.category is not distinct from old.category then
      return new;
    end if;
  end if;

  if new.category in ('Cars', 'Bikes and Scooters', 'Bikes')
    and public.is_admin() is not true then
    raise exception 'Only administrators can post car, bike or scooter listings.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_vehicle_listing_category() from public, anon, authenticated;

-- A buyer joining, leaving or expressing interest only changes counts/status.
drop trigger if exists guard_vehicle_group_category on public.buying_groups;
create trigger guard_vehicle_group_category
before insert or update of category on public.buying_groups
for each row execute function public.guard_vehicle_listing_category();

drop trigger if exists guard_vehicle_offer_category on public.offers;
create trigger guard_vehicle_offer_category
before insert or update of category on public.offers
for each row execute function public.guard_vehicle_listing_category();

commit;
