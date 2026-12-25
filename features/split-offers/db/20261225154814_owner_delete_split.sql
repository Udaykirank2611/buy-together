-- Removing a post must not cascade into private chats, messages, or ratings.
begin;

alter table public.offers add column "deletedAt" timestamptz,
  add constraint removed_splits_stay_cancelled check (
    "deletedAt" is null or ("completedAt" is null and status = 'Cancelled')
  );
create policy hide_removed_splits on public.offers as restrictive for select
  using ("deletedAt" is null);

-- Preserve the original dispatcher and all of its moderation and membership checks.
alter function split_private.dispatch(text, jsonb) rename to dispatch_before_owner_delete;
revoke all on function split_private.dispatch_before_owner_delete(text, jsonb)
  from public, anon, authenticated, service_role;

create function split_private.dispatch(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  listing public.offers%rowtype;
  buyer uuid;
begin
  if actor is null or not public.is_active() then
    raise exception 'An active account is required.';
  end if;
  if action in ('delete_split', 'open_offer_chat', 'remove_offer_member')
    or (action in ('join','leave','save','open_thread') and payload->>'kind' = 'offer') then
    -- A concurrent completion, reservation or deletion must finish first.
    select * into listing from public.offers where id = (payload->>'id')::uuid for update;
    if not found or listing."deletedAt" is not null then
      raise exception 'Offer unavailable.';
    end if;
    if action = 'delete_split' then
      if listing."ownerId" is distinct from actor then
        raise exception 'Only the person who posted this split can delete it.';
      end if;
      if listing."completedAt" is not null then
        raise exception 'Completed purchases and ratings stay in your history.';
      end if;
      update public.offers set status = 'Cancelled', "deletedAt" = now() where id = listing.id;
      for buyer in select p."userId" from public.offer_participants p
        where p."offerId" = listing.id and p."userId" <> actor loop
        perform public.deliver_notice(buyer, 'Split offer removed',
          listing.title || ' was removed by the organizer. Your reservation is cancelled.',
          '/dashboard/my-offers');
      end loop;
      insert into public.activity_logs("userId", body) values (actor, 'Deleted ' || listing.title);
      return 'null'::jsonb;
    end if;
  end if;
  return split_private.dispatch_before_owner_delete(action, payload);
end;
$$;
revoke all on function split_private.dispatch(text, jsonb) from public, anon;
grant execute on function split_private.dispatch(text, jsonb) to authenticated, service_role;

-- The original history query runs with definer privileges. Filter its result
-- through the caller's visible offers, keeping the original sort order.
create or replace function public.my_split_history()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(h.entry order by h.position), '[]'::jsonb)
  from jsonb_array_elements(split_private.history()) with ordinality as h(entry, position)
  join public.offers o on o.id = (h.entry->>'id')::uuid
  where o."deletedAt" is null
$$;
commit;
