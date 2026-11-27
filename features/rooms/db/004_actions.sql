begin;
-- Reuse the approved price when sending saved-listing notifications.
create function room_internal.saved_notice(l public.room_listings,heading text) returns void language sql set search_path='' as $$
 select public.deliver_notice(s.user_id,heading,l.last_public_data#>>'{basic,title}','/dashboard/rooms?tab=saved') from public.room_saved_listings s left join public.room_preferences p on p.user_id=s.user_id
 where s.listing_id=l.id and s.user_id<>l.owner_id and coalesce(p.preferences->>'alerts','true')='true' and not room_internal.blocked(s.user_id,l.owner_id)
$$;
create function public.room_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); target uuid:=nullif(payload->>'id','')::uuid; l public.room_listings; i public.room_interests; decision text;
 thread uuid; new_status text; places int; pref jsonb:=payload->'preferences'; k text;
begin
 if not public.is_active() then raise exception 'An active account is required.'; end if;
 if octet_length(payload::text)>70000 then raise exception 'Request is too large.'; end if;
 if action not in('preferences','save_listing','respond','status','delete','save','view','interest','report') then raise exception 'Unknown room action.'; end if;
 perform public.rate_limit(u,'rooms:'||action,case action when 'interest' then 15 when 'report' then 8 when 'save_listing' then 25 else 120 end,3600);
 if action in ('save_listing','interest','preferences') then perform public.assert_safe_market_payload(payload); end if;
 if action='preferences' then
  if jsonb_typeof(pref) is distinct from 'object' or octet_length(pref::text)>4000 or
   (pref-array['city','localities','budgetPaise','moveIn','duration','roomType','occupation','roommate','food','smoking','alcohol','pets','cleanliness','household','workFromHome','nightShift','cooking','guests','share','alerts'])<>'{}' then raise exception 'Check your accommodation preferences.'; end if;
  if nullif(pref->>'budgetPaise','')::bigint not between 0 and 100000000000 or nullif(pref->>'duration','')::int not between 1 and 120
  or (pref ? 'share' and jsonb_typeof(pref->'share')<>'boolean') or (pref ? 'alerts' and jsonb_typeof(pref->'alerts')<>'boolean') then raise exception 'Check your budget, stay and privacy choices.'; end if;
  perform nullif(pref->>'moveIn','')::date;
  insert into public.room_preferences values(u,pref) on conflict(user_id) do update set preferences=excluded.preferences; return 'true';
 elsif action='save_listing' then return to_jsonb(room_internal.save_listing(u,target,payload->'data',payload->>'intent'));
 elsif action='respond' then
  select * into l from public.room_listings where id=(select listing_id from public.room_interests where id=target) for update;
  select * into i from public.room_interests where id=target for update;
  if i.id is null or u not in(l.owner_id,i.requester_id) then raise exception 'Request unavailable.'; end if;
  decision:=payload->>'decision';
  if decision='accepted' and l.owner_id=u and i.status='pending' and room_internal.available(l) and not room_internal.blocked(u,i.requester_id) and exists(select 1 from public.profiles where id=i.requester_id and status='active') then
   insert into public.conversations(kind,"targetId",title) values('room',i.id,l.data#>>'{basic,title}') returning id into thread;
   insert into public.conversation_members("conversationId","userId") values(thread,u),(thread,i.requester_id);
   update public.room_interests set status='accepted',conversation_id=thread,updated_at=now() where id=i.id;
   perform public.deliver_notice(i.requester_id,'Room interest accepted',l.data#>>'{basic,title}','/dashboard/messages?conversation='||thread);
   return to_jsonb(thread);
  elsif decision='declined' and u=l.owner_id and i.status='pending' then
   perform public.deliver_notice(i.requester_id,'Room interest declined',l.last_public_data#>>'{basic,title}','/dashboard/rooms?tab=interested');
  elsif decision='withdrawn' and (i.status='accepted' or (i.status='pending' and u=i.requester_id)) then null;
  else raise exception 'This request cannot be changed.'; end if;
  update public.room_interests set status=decision,updated_at=now() where id=target; return 'true';
 end if;
 select * into l from public.room_listings where id=target for update;
 if l.id is null then raise exception 'Listing unavailable.'; end if;
 if action in('status','delete') then
  if l.owner_id<>u then raise exception 'Only the poster can manage this listing.'; end if;
  if action='delete' then delete from public.room_listings where id=l.id; return 'true'; end if;
  new_status:=payload->>'status'; places:=coalesce((payload->>'vacancies')::int,l.vacancies);
  if places not between 0 and 100 or new_status is null or new_status not in('paused','filled','archived','published',l.status) then raise exception 'Invalid listing update.'; end if;
  if new_status='published' and l.status<>'published' then
   perform room_internal.save_listing(u,l.id,jsonb_set(l.data,'{basic,vacancies}',to_jsonb(places)),'publish');return 'true';
  end if;
  if places=0 or new_status='filled' then places:=0; new_status:='filled'; end if;
  update public.room_listings set status=new_status,vacancies=places,data=jsonb_set(data,'{basic,vacancies}',to_jsonb(places)),updated_at=now() where id=l.id;
  if new_status='filled' and l.status<>'filled' then perform room_internal.saved_notice(l,'A saved room has been filled'); end if;
  if new_status in('filled','archived') then update public.room_interests set status='expired',updated_at=now() where listing_id=l.id and status='pending'; end if;
  return 'true';
 elsif action='save' and payload->>'saved'='false' then delete from public.room_saved_listings where listing_id=l.id and user_id=u;return 'true';
 end if;
 if not room_internal.available(l) or room_internal.blocked(u,l.owner_id) then raise exception 'Listing unavailable.'; end if;
 if action='view' then
  if u<>l.owner_id then insert into public.room_listing_views(user_id,listing_id) values(u,l.id) on conflict(user_id,listing_id,viewed_on) do update set last_seen=now();end if;
 elsif action='save' and payload->>'saved'='true' then insert into public.room_saved_listings values(u,l.id) on conflict do nothing;
 elsif action='interest' then
  if u=l.owner_id or nullif(trim(payload->>'duration'),'')::int not between 1 and 120 or (payload->>'moveIn')::date<current_date or exists(select 1 from public.room_interests where requester_id=u and listing_id=l.id and status in('accepted','pending')) then raise exception 'Check your move-in details or existing interest request.'; end if;
  insert into public.room_interests(listing_id,requester_id,move_in,duration,occupation,introduction,message) values(l.id,u,(payload->>'moveIn')::date,payload->>'duration',payload->>'occupation',coalesce(payload->>'introduction',''),coalesce(payload->>'message','')) returning id into target;
  perform public.deliver_notice(l.owner_id,'New room interest',l.data#>>'{basic,title}','/dashboard/rooms?tab=received');
  return to_jsonb(target);
 elsif action='report' and payload->>'category' in ('Fake listing','Incorrect pricing','Suspicious payment request','Harassment','Misleading property information','Unauthorized property listing','Inappropriate content','Other') then
  insert into public.reports("userId",kind,"targetId",reason) values(u,'room',l.id,concat_ws(' — ',payload->>'category',nullif(trim(payload->>'description'),'')));
 else raise exception 'Invalid room action.'; end if;
 return 'true';
end $$;
revoke all on all functions in schema room_internal from public,anon,authenticated;
revoke all on function public.room_action(text,jsonb) from public,anon;
grant execute on function public.room_action(text,jsonb) to authenticated;
commit;
