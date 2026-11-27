alter table public.offer_participants add column pieces integer not null default 1;
alter table public.offers add column "claimedPieces" integer not null default 0;
alter table public.conversations add column "offerId" uuid references public.offers(id) on delete cascade;
update public.offer_participants p set pieces=greatest(1,o.quantity/o.capacity) from public.offers o where o.id=p."offerId";
update public.offers o set "claimedPieces"=(select coalesce(sum(p.pieces),0) from public.offer_participants p where p."offerId"=o.id);
alter table public.offer_participants add constraint offer_pieces_positive check(pieces>0);
alter table public.offers add constraint offer_claimed_pieces_range check("claimedPieces" between 0 and quantity);

create or replace function public.offer_membership_counts() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.offers%rowtype; target uuid; member_id uuid; delta integer; people integer; reserved integer; tid uuid;
begin
 target=case when tg_op='DELETE' then old."offerId" else new."offerId" end;
 member_id=case when tg_op='DELETE' then old."userId" else new."userId" end;
 select * into o from public.offers where id=target for update;
 if o.id is null then return old; end if;
 if tg_op='UPDATE' and (new."offerId"<>old."offerId" or new."userId"<>old."userId") then raise exception 'Membership identity cannot change.'; end if;
 if tg_op<>'DELETE' then
  if new.pieces is null or new.pieces<1 then raise exception 'Choose at least one piece.'; end if;
  if (tg_op='INSERT' or new.pieces>old.pieces) and (o.status in ('Closed','Cancelled') or o."expiresAt"<=now()) then raise exception 'This offer is closed or expired.'; end if;
 end if;
 delta=case when tg_op='DELETE' then -old.pieces when tg_op='UPDATE' then new.pieces-old.pieces else new.pieces end;
 people=o.joined+case when tg_op='DELETE' then -1 when tg_op='INSERT' then 1 else 0 end;
 reserved=o."claimedPieces"+delta;
 if reserved>o.quantity or people>o.capacity then raise exception 'Not enough pieces remain in this offer.'; end if;
 update public.offers set joined=people,"claimedPieces"=reserved,status=case when status in ('Open','Full') then case when reserved>=quantity or people>=capacity then 'Full' else 'Open' end else status end where id=target;
 if tg_op='INSERT' then
  insert into public.conversations(kind,"targetId",title) values('offer',target,o.title) on conflict(kind,"targetId") where kind<>'direct' do update set title=excluded.title returning id into tid;
  insert into public.conversation_members("conversationId","userId") select tid,p."userId" from public.offer_participants p where p."offerId"=target on conflict do nothing;
  insert into public.conversation_members("conversationId","userId") values(tid,member_id) on conflict do nothing;
  if member_id<>o."ownerId" then perform public.deliver_notice(o."ownerId",case when reserved=o.quantity then 'Target reached' else 'A shopper joined' end,o.title,'/dashboard/offers/'||target); end if;
 elsif tg_op='DELETE' then
  delete from public.conversation_members cm using public.conversations c where cm."conversationId"=c.id and c.kind='offer' and c."targetId"=target and cm."userId"=member_id;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.offer_membership_counts() from public,anon,authenticated;
grant execute on function public.offer_membership_counts() to service_role;
drop trigger offer_counts on public.offer_participants;
create trigger offer_counts before insert or update or delete on public.offer_participants for each row execute function public.offer_membership_counts();

alter function public.market_action(text,jsonb) rename to market_action_before_piece_sharing;
revoke all on function public.market_action_before_piece_sharing(text,jsonb) from public,anon,authenticated;
create or replace function public.market_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid(); target uuid; victim uuid; o public.offers%rowtype; requested integer; unit_price numeric; quantity_value integer; result jsonb; tid uuid; dmkey text;
begin
 if actor is null or not public.is_active() then raise exception 'An active account is required.'; end if;
 if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>30000 then raise exception 'Invalid request.'; end if;
 if action='create_offer' and payload?'pricePerPiece' then
  if coalesce(payload->>'quantity','') !~ '^[0-9]+$' or coalesce(payload->>'ownerPieces','') !~ '^[0-9]+$' then raise exception 'Enter whole numbers of pieces.'; end if;
  quantity_value=(payload->>'quantity')::integer; requested=(payload->>'ownerPieces')::integer;
  if quantity_value not between 2 and 1000 or requested not between 1 and quantity_value then raise exception 'Choose 2–1,000 total pieces and a valid quantity for yourself.'; end if;
  if coalesce(payload->>'pricePerPiece','') !~ '^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'Enter a valid price per piece.'; end if;
  unit_price=(payload->>'pricePerPiece')::numeric;
  if unit_price<=0 or unit_price>1000000000000 or unit_price>(payload->>'originalPrice')::numeric then raise exception 'Price per piece must be positive and within the original price.'; end if;
  result=public.market_action_before_piece_sharing(action,(payload-'pricePerPiece'-'ownerPieces')||jsonb_build_object('totalPrice',unit_price*quantity_value,'capacity',quantity_value,'minParticipants',1));
  target=(result#>>'{}')::uuid;
  update public.offer_participants set pieces=requested where "offerId"=target and "userId"=actor;
  return result;
 elsif (action in ('join','leave') and payload->>'kind'='offer') or action='remove_offer_member' then
  target=nullif(payload->>'id','')::uuid;
  select * into o from public.offers where id=target for update;
  if o.id is null then raise exception 'Offer unavailable.'; end if;
  if action='join' then
   if coalesce(payload->>'pieces','') !~ '^[0-9]+$' then raise exception 'Enter how many pieces you need.'; end if;
   requested=(payload->>'pieces')::integer;
   if requested<1 or requested>o.quantity then raise exception 'Choose a valid number of pieces.'; end if;
   if exists(select 1 from public.offer_participants where "offerId"=target and "userId"=actor) then return 'null'::jsonb; end if;
   if exists(select 1 from public.user_blocks where ("userId","targetId") in ((actor,o."ownerId"),(o."ownerId",actor))) then raise exception 'This offer is unavailable to you.'; end if;
   insert into public.offer_participants("offerId","userId",pieces) values(target,actor,requested);
   insert into public.activity_logs("userId",body) values(actor,'Joined '||o.title);
  else
   victim=actor;
   if action='remove_offer_member' then
    if o."ownerId" is distinct from actor then raise exception 'Only the offer owner can remove a buyer.' using errcode='42501'; end if;
    victim=nullif(payload->>'userId','')::uuid;
    if victim is null then raise exception 'Choose a buyer.'; end if;
   end if;
   if victim=o."ownerId" then raise exception 'The organizer must stay with the offer.'; end if;
   delete from public.offer_participants where "offerId"=target and "userId"=victim;
   if found then
    insert into public.activity_logs("userId",body) values(actor,case when action='leave' then 'Left ' else 'Removed a buyer from ' end||o.title);
    if action='remove_offer_member' then perform public.deliver_notice(victim,'Offer participation ended',o.title,'/dashboard/offers/'||target); end if;
   end if;
  end if;
  return 'null'::jsonb;
 elsif action='open_offer_chat' then
  target=nullif(payload->>'id','')::uuid;
  select * into o from public.offers where id=target for update;
  if o.id is null or o."ownerId"=actor or not exists(select 1 from public.profiles where id=o."ownerId" and status='active') or exists(select 1 from public.user_blocks where ("userId","targetId") in ((actor,o."ownerId"),(o."ownerId",actor))) then raise exception 'Conversation unavailable.'; end if;
  dmkey='offer:'||target||':'||least(actor::text,o."ownerId"::text)||':'||greatest(actor::text,o."ownerId"::text);
  insert into public.conversations(kind,"targetId","offerId","directKey",title) values('direct',o."ownerId",target,dmkey,o.title) on conflict("directKey") where kind='direct' do update set title=excluded.title returning id into tid;
  insert into public.conversation_members("conversationId","userId") values(tid,actor),(tid,o."ownerId") on conflict do nothing;
  return to_jsonb(tid);
 end if;
 return public.market_action_before_piece_sharing(action,payload);
end $$;
revoke all on function public.market_action(text,jsonb) from public,anon;
grant execute on function public.market_action(text,jsonb) to authenticated,service_role;
revoke all on function public.market_action_unmoderated(text,jsonb) from public,anon,authenticated;
