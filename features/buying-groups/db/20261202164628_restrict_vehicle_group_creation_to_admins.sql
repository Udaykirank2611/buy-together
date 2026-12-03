-- Vehicle groups are curated by marketplace administrators. Membership remains open to buyers.
create function public.guard_vehicle_group_category()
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

  if new.category in ('Cars', 'Bikes and Scooters') and not coalesce(public.is_admin(), false) then
    raise exception 'Only administrators can create car or bike buying groups.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_vehicle_group_category() from public, anon, authenticated;
create trigger guard_vehicle_group_category
before insert or update of category on public.buying_groups
for each row execute function public.guard_vehicle_group_category();
