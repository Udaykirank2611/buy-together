-- Remember who left or was removed, so both sides can still rate each other.
create table split_private.past_members (
  offer_id uuid not null references public.offers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pieces integer not null default 0,
  removed boolean not null default false,
  left_at timestamptz not null default now(),
  primary key (offer_id, user_id)
);
create index past_members_user on split_private.past_members(user_id);
alter table split_private.past_members enable row level security;
revoke all on split_private.past_members from public, anon, authenticated;

create function split_private.remember_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Skip cascades from a deleted offer or account, and the owner's own reservation.
  if exists (select 1 from public.offers o where o.id = old."offerId" and o."ownerId" <> old."userId")
    and exists (select 1 from public.profiles p where p.id = old."userId") then
    insert into split_private.past_members(offer_id, user_id, pieces, removed)
      values (old."offerId", old."userId", old.pieces, auth.uid() is distinct from old."userId")
      on conflict (offer_id, user_id) do update
        set pieces = excluded.pieces, removed = excluded.removed, left_at = now();
  end if;
  return old;
end $$;
revoke all on function split_private.remember_member() from public, anon, authenticated;
create trigger remember_offer_member after delete on public.offer_participants
  for each row execute function split_private.remember_member();

-- Ratings no longer wait for completion, and include people who left.
alter function split_private.dispatch(text, jsonb) rename to dispatch_before_interest;
revoke all on function split_private.dispatch_before_interest(text, jsonb) from public, anon, authenticated, service_role;

create function split_private.dispatch(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  o public.offers%rowtype;
  partner uuid;
  buyer uuid;
begin
  if action is distinct from 'rate_split' then
    return split_private.dispatch_before_interest(action, payload);
  end if;
  if actor is null or public.is_active() is not true then
    raise exception 'An active account is required.';
  end if;
  select * into o from public.offers where id = (payload->>'id')::uuid for update;
  if not found or o."deletedAt" is not null then raise exception 'Offer unavailable.'; end if;
  if jsonb_typeof(payload->'stars') is distinct from 'number' or payload->>'stars' !~ '^[1-5]$' then
    raise exception 'Select a rating from 1 to 5.';
  end if;
  partner := (payload->>'partnerId')::uuid;
  if partner is null or partner = actor or o."ownerId" not in (actor, partner) then
    raise exception 'You can only rate the person you split this offer with.';
  end if;
  buyer := case when actor = o."ownerId" then partner else actor end;
  if not exists (select 1 from public.offer_participants p where p."offerId" = o.id and p."userId" = buyer)
    and not exists (select 1 from split_private.past_members g where g.offer_id = o.id and g.user_id = buyer) then
    raise exception 'You can only rate the person you split this offer with.';
  end if;
  perform public.rate_limit(actor, 'rate_split', 60, 3600);
  insert into split_private.ratings(offer_id, author, recipient, stars)
    values (o.id, actor, partner, (payload->>'stars')::smallint)
    on conflict do nothing;
  if not found then raise exception 'You already rated this person for this split.'; end if;
  return 'null'::jsonb;
end $$;
revoke all on function split_private.dispatch(text, jsonb) from public, anon;
grant execute on function split_private.dispatch(text, jsonb) to authenticated, service_role;

-- History also lists offers the viewer left, and shows the owner who left.
create or replace function split_private.history()
returns jsonb language sql stable security definer set search_path = '' as $$
  with viewer as (select auth.uid() as id where public.is_active()),
  mine as (
    select o.id from viewer v join public.offers o on o."ownerId" = v.id
    union
    select m."offerId" from viewer v join public.offer_participants m on m."userId" = v.id
    union
    select g.offer_id from viewer v join split_private.past_members g on g.user_id = v.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'title', o.title, 'store', o.store, 'city', o.city,
    'image', case when o."imageReview" in ('processing','rejected') then '' else o.image end,
    'createdAt', o."createdAt", 'expiresAt', o."expiresAt", 'status', o.status,
    'completedAt', o."completedAt", 'totalPrice', o."totalPrice", 'quantity', o.quantity,
    'pieces', coalesce(reservation.pieces, 0),
    'left', o."ownerId" <> v.id and reservation."userId" is null,
    'role', case when o."ownerId" = v.id then 'posted' else 'joined' end,
    'canComplete', o."ownerId" = v.id and o.status in ('Open','Full')
      and o."imageReview" not in ('processing','rejected') and others.present > 0,
    'partners', coalesce(others.partners, '[]'::jsonb)
  ) order by coalesce(o."completedAt", o."createdAt") desc, o.id), '[]'::jsonb)
  from viewer v
  cross join mine
  join public.offers o on o.id = mine.id and o."deletedAt" is null
  left join public.offer_participants reservation on reservation."offerId" = o.id and reservation."userId" = v.id
  cross join lateral (
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'avatar', p.avatar, 'stars', r.stars,
      'pieces', x.pieces, 'left', x.gone
    ) order by x.gone, p.name, p.id) partners,
    count(*) filter (where not x.gone) present
    from (
      select m."userId" id, m.pieces, false gone
      from public.offer_participants m where m."offerId" = o.id
      union all
      select g.user_id, g.pieces, true
      from split_private.past_members g
      where g.offer_id = o.id and not exists (
        select 1 from public.offer_participants m where m."offerId" = o.id and m."userId" = g.user_id)
    ) x
    join public.profiles p on p.id = x.id
    left join split_private.ratings r on r.offer_id = o.id and r.author = v.id and r.recipient = p.id
    where p.id <> v.id and (o."ownerId" = v.id or p.id = o."ownerId")
  ) others
$$;

-- The history above is already limited to the viewer's own offers and hides removed ones.
create or replace function public.my_split_history()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select split_private.history()
$$;

-- Owners may edit an expired offer, for example to extend its expiry date.
create or replace function split_private.dispatch_before_devices(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  original public.offers%rowtype;
  edited public.offers%rowtype;
  old_pieces integer;
  reserved integer;
  buyer uuid;
  allowed text[] := array['id','expectedUpdatedAt','title','brand','category','description','store',
    'city','area','meetingArea','lat','lng','offerType','originalPrice','totalPrice','expiresAt',
    'quantity','capacity','minParticipants','ownerPieces'];
begin
  if action is distinct from 'edit_offer' then
    return split_private.dispatch_before_edit(action,payload);
  end if;
  if actor is null or public.is_active() is not true then raise exception 'An active account is required.'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>30000
    or payload - allowed <> '{}'::jsonb then raise exception 'Invalid offer fields.'; end if;
  select * into original from public.offers where id=(payload->>'id')::uuid for update;
  if not found or original."ownerId" is distinct from actor or original."deletedAt" is not null then
    raise exception 'Only the person who posted this split can edit it.' using errcode='42501';
  end if;
  if original.status not in ('Open','Full') or original."completedAt" is not null
    or original."imageReview" in ('processing','rejected') then
    raise exception 'Only published split offers that are not completed can be edited.';
  end if;
  if payload ? 'expectedUpdatedAt' and original."updatedAt" is distinct from (payload->>'expectedUpdatedAt')::timestamptz then
    raise exception 'The offer changed. Reopen it before editing.';
  end if;
  perform public.assert_safe_market_payload(payload);
  select pieces into old_pieces from public.offer_participants where "offerId"=original.id and "userId"=actor;
  if old_pieces is null then raise exception 'Your reservation is unavailable.'; end if;
  reserved := coalesce((payload->>'ownerPieces')::integer,old_pieces);
  edited := jsonb_populate_record(original,payload - 'id' - 'expectedUpdatedAt' - 'ownerPieces');
  edited.title := btrim(edited.title);
  edited.store := btrim(edited.store);
  edited.city := btrim(edited.city);
  if edited."expiresAt" is null or not isfinite(edited."expiresAt") or edited."expiresAt"<=now()
    then raise exception 'Choose a future expiry.'; end if;
  if length(edited.brand)>100 or length(edited.area)>200 or length(edited."meetingArea")>200
    or length(edited."offerType")>100 or btrim(coalesce(edited."offerType",''))='' then
    raise exception 'Check your brand, location and offer type.';
  end if;
  if edited."totalPrice"<=0 or edited."originalPrice"<=0 or edited."totalPrice">edited."originalPrice"*edited.quantity
    then raise exception 'Check the original and split prices.'; end if;
  if reserved<1 or reserved>edited.quantity or edited."minParticipants"<>original."minParticipants"
    or (edited.quantity<>original.quantity and (edited.quantity not between 2 and 1000 or edited.capacity<>edited.quantity))
    or (edited.quantity=original.quantity and edited.capacity<>original.capacity) then
    raise exception 'Check the total and reserved pieces.';
  end if;
  if (reserved<>old_pieces or edited.quantity<>original.quantity) and exists(
    select 1 from public.offer_participants where "offerId"=original.id and "userId"<>actor)
    then raise exception 'Piece counts are locked after another buyer joins.'; end if;
  if original is not distinct from edited and old_pieces=reserved then return to_jsonb(original.id); end if;
  perform public.rate_limit(actor,'edit_offer',30,3600);

  -- Shrinking the owner's share first keeps claimedPieces <= quantity at all times.
  if reserved<old_pieces then
    update public.offer_participants set pieces=reserved where "offerId"=original.id and "userId"=actor;
  end if;
  update public.offers set title=edited.title, brand=edited.brand, category=edited.category,
    description=edited.description, store=edited.store, city=edited.city, area=edited.area,
    "meetingArea"=edited."meetingArea", lat=edited.lat, lng=edited.lng,
    "offerType"=edited."offerType","originalPrice"=edited."originalPrice","totalPrice"=edited."totalPrice",
    "expiresAt"=edited."expiresAt",quantity=edited.quantity,capacity=edited.capacity,
    status=case when "claimedPieces">=edited.quantity or joined>=edited.capacity then 'Full' else 'Open' end
    where id=original.id;
  if reserved>old_pieces then
    update public.offer_participants set pieces=reserved where "offerId"=original.id and "userId"=actor;
  end if;
  if original.title<>edited.title then
    update public.conversations set title=edited.title where kind='offer' and "targetId"=original.id;
  end if;
  for buyer in select p."userId" from public.offer_participants p
    where p."offerId"=original.id and p."userId"<>actor loop
    perform public.deliver_notice(buyer,'Split offer updated',
      edited.title || ' was edited by the owner. Review the latest details.','/dashboard/offers/'||original.id);
  end loop;
  insert into public.activity_logs("userId",body) values(actor,'Edited '||edited.title);
  return to_jsonb(original.id);
end $$;