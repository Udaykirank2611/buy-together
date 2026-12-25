-- A full reservation or an administrator closing an offer is not a completed purchase.
-- Apply once, atomically, after the existing offer membership and moderation functions.
begin;
alter table public.offers add column "completedAt" timestamptz,
  add constraint completed_splits_stay_closed check ("completedAt" is null or status = 'Closed');

create schema split_private;
revoke all on schema split_private from public, anon, authenticated;
grant usage on schema split_private to anon, authenticated, service_role;

create table split_private.ratings (
  offer_id uuid not null references public.offers(id) on delete cascade,
  author uuid not null references public.profiles(id) on delete cascade,
  recipient uuid not null references public.profiles(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (offer_id, author, recipient),
  check (author <> recipient)
);
create index split_rating_recipient on split_private.ratings(recipient) include (stars);
create index split_rating_author on split_private.ratings(author);
alter table split_private.ratings enable row level security;
revoke all on split_private.ratings from public, anon, authenticated;

-- Keep the exact existing dispatcher (including image, membership and vehicle checks).
-- It can now only be reached through the completion-aware dispatcher.
alter function public.market_action(text, jsonb) set schema split_private;
revoke all on function split_private.market_action(text, jsonb) from public, anon, authenticated, service_role;

create function split_private.dispatch(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  o public.offers%rowtype;
  partner uuid;
  buyer uuid;
begin
  if actor is null or not public.is_active() then
    raise exception 'An active account is required.';
  end if;
  if action in ('complete_split', 'rate_split', 'remove_offer_member')
    or (action = 'leave' and payload->>'kind' = 'offer') then
    -- Serialize against the existing join/leave functions on the same offer.
    select * into o from public.offers where id = (payload->>'id')::uuid for update;
    if not found then raise exception 'Offer unavailable.'; end if;
    if action = 'rate_split' then
      if o."completedAt" is null then raise exception 'Complete this split before rating.'; end if;
      if jsonb_typeof(payload->'stars') is distinct from 'number' or payload->>'stars' !~ '^[1-5]$' then
        raise exception 'Select a rating from 1 to 5.';
      end if;
      partner := (payload->>'partnerId')::uuid;
      if partner is null or partner = actor or o."ownerId" not in (actor, partner)
        or not exists (select 1 from public.offer_participants p where p."offerId" = o.id
          and p."userId" = case when actor = o."ownerId" then partner else actor end) then
        raise exception 'You can only rate the person you split this offer with.';
      end if;
      insert into split_private.ratings(offer_id, author, recipient, stars)
        values(o.id, actor, partner, (payload->>'stars')::smallint)
        on conflict do nothing;
      if not found then raise exception 'You already rated this person for this split.'; end if;
      return 'null'::jsonb;
    end if;
    if o."completedAt" is not null then raise exception 'This split is already completed.'; end if;
    if action = 'complete_split' then
      if o."ownerId" is distinct from actor then
        raise exception 'Only the person who posted this split can complete it.';
      end if;
      if o.status not in ('Open','Full') or o."imageReview" in ('processing','rejected') then
        raise exception 'Only an open or full split can be completed.';
      end if;
      if not exists (select 1 from public.offer_participants p
                     where p."offerId" = o.id and p."userId" <> actor) then
        raise exception 'A buyer must join before you can complete this split.';
      end if;
      update public.offers set status = 'Closed', "completedAt" = now() where id = o.id;
      update public.profiles set completed = completed + 1
        where id = actor or id in (select p."userId" from public.offer_participants p where p."offerId" = o.id);
      insert into public.activity_logs("userId", body)
        select p."userId", 'Completed ' || o.title from public.offer_participants p where p."offerId" = o.id;
      for buyer in select p."userId" from public.offer_participants p
                   where p."offerId" = o.id and p."userId" <> actor loop
        perform public.deliver_notice(buyer, 'Split completed · Rate your partner', o.title,
          '/dashboard/my-offers?offer=' || o.id);
      end loop;
      return 'null'::jsonb;
    end if;
  end if;
  return split_private.market_action(action, payload);
end;
$$;

create function public.market_action(action text, payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select split_private.dispatch(action, payload)
$$;

-- The viewer sees only their own participation and ratings they submitted.
-- For a buyer, the only partner returned is the organizer, even on larger splits.
create function split_private.history()
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (select auth.uid() as id where public.is_active()),
  mine as (
    select o.id from viewer v join public.offers o on o."ownerId" = v.id
    union
    select m."offerId" from viewer v join public.offer_participants m on m."userId" = v.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'title', o.title, 'store', o.store, 'city', o.city,
    'image', case when o."imageReview" in ('processing','rejected') then '' else o.image end,
    'createdAt', o."createdAt", 'expiresAt', o."expiresAt", 'status', o.status,
    'completedAt', o."completedAt", 'totalPrice', o."totalPrice", 'quantity', o.quantity,
    'pieces', coalesce(reservation.pieces, 0),
    'role', case when o."ownerId" = v.id then 'posted' else 'joined' end,
    'canComplete', o."ownerId" = v.id and o.status in ('Open','Full')
      and o."imageReview" not in ('processing','rejected') and others.partners is not null,
    'partners', coalesce(others.partners, '[]'::jsonb)
  ) order by coalesce(o."completedAt", o."createdAt") desc, o.id), '[]'::jsonb)
  from viewer v
  cross join mine
  join public.offers o on o.id = mine.id
  left join public.offer_participants reservation on reservation."offerId" = o.id and reservation."userId" = v.id
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'avatar', p.avatar, 'stars', r.stars
    ) order by p.name, p.id) partners
    from public.offer_participants m
    join public.profiles p on p.id = m."userId"
    left join split_private.ratings r on r.offer_id = o.id and r.author = v.id and r.recipient = p.id
    where m."offerId" = o.id and p.id <> v.id and (o."ownerId" = v.id or p.id = o."ownerId")
  ) others
$$;

create function public.my_split_history()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select split_private.history()
$$;

-- Public listing cards need only a count and a mean, never names or review rows.
create function split_private.summaries(member_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.recipient, jsonb_build_object(
    'average', s.average, 'count', s.n
  )), '{}'::jsonb)
  from (
    select recipient, round(avg(stars), 1) average, count(*) n
    from split_private.ratings
    where recipient = any(member_ids[1:500])
    group by recipient
  ) s
$$;

create function public.split_rating_summaries(member_ids uuid[])
returns jsonb language sql stable security invoker set search_path = '' as $$
  select split_private.summaries(member_ids)
$$;

revoke all on function split_private.dispatch(text, jsonb), public.market_action(text, jsonb),
  split_private.history(), public.my_split_history(),
  split_private.summaries(uuid[]), public.split_rating_summaries(uuid[]) from public, anon, authenticated;
grant execute on function split_private.dispatch(text, jsonb), public.market_action(text, jsonb),
  split_private.history(), public.my_split_history() to authenticated, service_role;
grant execute on function split_private.summaries(uuid[]), public.split_rating_summaries(uuid[])
  to anon, authenticated, service_role;
commit;
