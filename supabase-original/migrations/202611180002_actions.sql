begin;
create function public.deliver_notice(who uuid,heading text,detail text,route text) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications("userId",title,body,link) select who,heading,detail,route where not exists(select 1 from user_preferences where "userId"=who and preferences->'notifications'='false'::jsonb)
$$;
create function public.rate_limit(who uuid,op text,max_hits integer,seconds integer) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare b bigint=floor(extract(epoch from clock_timestamp())/seconds); n int;
begin
 insert into action_limits(actor,action,bucket,hits) values(who,op,b,1) on conflict(actor,action) do update set hits=case when action_limits.bucket=b then action_limits.hits+1 else 1 end,bucket=b returning hits into n;
 if n>max_hits then raise exception 'Too many requests. Try again shortly.';end if;
end $$;

-- Counts and capacity are maintained under a row lock, including account-deletion cascades.
create function public.membership_counts() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare k text=case when tg_table_name='offer_participants' then 'offer' else 'group' end; target uuid; actor uuid; n integer; total integer; st text; expiry timestamptz; owner_id uuid;title_value text;delta integer;
begin
 if tg_op='INSERT' then actor=new."userId"; target=(to_jsonb(new)->>(k||'Id'))::uuid;delta=1;else actor=old."userId";target=(to_jsonb(old)->>(k||'Id'))::uuid;delta=-1;end if;
 if k='offer' then select joined,capacity,status,"expiresAt","ownerId",title into n,total,st,expiry,owner_id,title_value from offers where id=target for update;
 else select joined,capacity,status,"ownerId",title into n,total,st,owner_id,title_value from buying_groups where id=target for update;end if;
 if tg_op='INSERT' and (n>=total or st in ('Closed','Cancelled','Full') or expiry<=now()) then raise exception 'This listing is closed, full or expired.';end if;
 if k='offer' then update offers set joined=joined+delta,status=case when status in ('Open','Full') then case when joined+delta>=capacity then 'Full' else 'Open' end else status end where id=target;
 else update buying_groups set joined=joined+delta,status=case when status in ('Recruiting','Ready for Quotations') then case when joined+delta>=capacity then 'Ready for Quotations' else 'Recruiting' end else status end where id=target;end if;
 if tg_op='INSERT' then
 insert into conversation_members("conversationId","userId") select id,actor from conversations where kind=k and "targetId"=target on conflict do nothing;
 if n+1=total and actor<>owner_id then perform deliver_notice(owner_id,'Target reached',title_value,'/dashboard/'||case when k='offer' then 'offers/' else 'groups/' end||target);end if;
 return new;
 end if;
 delete from conversation_members cm using conversations c where cm."conversationId"=c.id and c.kind=k and c."targetId"=target and cm."userId"=actor;
 return old;
end $$;
create trigger offer_counts before insert or delete on public.offer_participants for each row execute function public.membership_counts();
create trigger group_counts before insert or delete on public.buying_group_members for each row execute function public.membership_counts();

create function public.clean_thread() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_table_name='profiles' then delete from conversations where kind='direct' and old.id::text=any(string_to_array("directKey",':'));
 else delete from conversations where kind=case when tg_table_name='offers' then 'offer' else 'group' end and "targetId"=old.id;end if;
 return old;
end $$;
create trigger remove_offer_thread before delete on public.offers for each row execute function public.clean_thread();
create trigger remove_group_thread before delete on public.buying_groups for each row execute function public.clean_thread();
create trigger remove_direct_thread before delete on public.profiles for each row execute function public.clean_thread();

create function public.market_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 actor uuid=auth.uid(); target uuid; k text; tid uuid; member_id uuid; found_status text; listing_title text; owner_id uuid; dmkey text;
 src_off offers%rowtype; src_grp buying_groups%rowtype; q dealer_quotes%rowtype; d text; counts int; thread_title text;
begin
 if actor is null or not public.is_active() then raise exception 'An active account is required.';end if;
 if jsonb_typeof(payload)<>'object' or octet_length(payload::text)>30000 then raise exception 'Invalid request.';end if;
 k=payload->>'kind'; target=nullif(payload->>'id','')::uuid;
 if action in ('join','leave','save') and (k is null or k not in ('group','offer')) then raise exception 'Invalid listing type.';end if;
 if action in ('create_offer','create_group') then
 perform rate_limit(actor,'publish',20,3600);
 -- Only allow fields explicitly listed below. Ownership, counters and status are assigned here.
 if action='create_offer' then
 src_off=jsonb_populate_record(null::offers,payload);
 if src_off."expiresAt"<=now() then raise exception 'Choose a future expiry.';end if;
 insert into offers("ownerId",title,brand,category,image,description,store,city,area,"meetingArea",lat,lng,capacity,"minParticipants","originalPrice","totalPrice",quantity,"offerType","expiresAt")
 values(actor,src_off.title,coalesce(src_off.brand,''),src_off.category,coalesce(src_off.image,''),coalesce(src_off.description,''),src_off.store,src_off.city,coalesce(src_off.area,''),coalesce(src_off."meetingArea",''),src_off.lat,src_off.lng,src_off.capacity,coalesce(src_off."minParticipants",2),src_off."originalPrice",src_off."totalPrice",src_off.quantity,coalesce(src_off."offerType",'Bundle Offer'),src_off."expiresAt") returning id into target;
 insert into offer_participants("offerId","userId") values(target,actor); k='offer';listing_title=src_off.title;
 else
 src_grp=jsonb_populate_record(null::buying_groups,payload);
 insert into buying_groups("ownerId",title,brand,category,image,description,city,area,lat,lng,capacity,variant,fuel,transmission,spec,color,condition,flexible,radius,budget,"targetDiscount","windowDays")
 values(actor,src_grp.title,coalesce(src_grp.brand,''),src_grp.category,coalesce(src_grp.image,''),coalesce(src_grp.description,''),src_grp.city,coalesce(src_grp.area,''),src_grp.lat,src_grp.lng,src_grp.capacity,coalesce(src_grp.variant,''),coalesce(src_grp.fuel,''),coalesce(src_grp.transmission,''),coalesce(src_grp.spec,''),coalesce(src_grp.color,''),coalesce(src_grp.condition,'New'),coalesce(src_grp.flexible,true),coalesce(src_grp.radius,25),src_grp.budget,src_grp."targetDiscount",src_grp."windowDays") returning id into target;
 insert into buying_group_members("groupId","userId") values(target,actor);k='group';listing_title=src_grp.title;
 end if;
 insert into activity_logs("userId",body) values(actor,'Published '||listing_title);
 for member_id in select p.id from profiles p join user_preferences pref on pref."userId"=p.id where p.id<>actor and p.status='active' and p.city=payload->>'city' and (payload->>'category')=any(pref.interests) loop
 perform deliver_notice(member_id,case when k='offer' then 'New compatible offer' else 'New group match' end,listing_title,'/dashboard/'||case when k='offer' then 'offers/' else 'groups/' end||target);
 end loop;
 return to_jsonb(target);
 elsif action in ('join','leave','save') then
 if k='offer' then select "ownerId",title,status into owner_id,listing_title,found_status from offers where id=target for update;
 else select "ownerId",title,status into owner_id,listing_title,found_status from buying_groups where id=target for update;end if;
 if owner_id is null then raise exception 'Listing unavailable.';end if;
 if action='join' then
 if public.is_member(k,target) then raise exception 'You already joined.';end if;
 if k='offer' then insert into offer_participants("offerId","userId") values(target,actor);else insert into buying_group_members("groupId","userId") values(target,actor);end if;
 insert into activity_logs("userId",body) values(actor,'Joined '||listing_title);
 elsif action='leave' then
 if owner_id=actor then raise exception 'The organizer must stay with the listing.';end if;
 if not public.is_member(k,target) then raise exception 'You are not a member.';end if;
 if k='offer' then delete from offer_participants where "offerId"=target and "userId"=actor;else delete from buying_group_members where "groupId"=target and "userId"=actor;end if;
 insert into activity_logs("userId",body) values(actor,'Left '||listing_title);
 else
 if k='offer' then delete from saved_offers where "offerId"=target and "userId"=actor;if not found then insert into saved_offers values(actor,target);end if;
 else delete from saved_groups where "groupId"=target and "userId"=actor;if not found then insert into saved_groups values(actor,target);end if;end if;
 end if;
 elsif action='profile' then
 update profiles set name=coalesce(payload->>'name',name),city=coalesce(payload->>'city',city),avatar=coalesce(payload->>'avatar',avatar) where id=actor;
 update user_preferences set state=coalesce(payload->>'state',state),interests=case when payload?'interests' then array(select jsonb_array_elements_text(payload->'interests')) else interests end,preferences=preferences||coalesce(payload->'preferences','{}'::jsonb) where "userId"=actor;
 elsif action='preferences' then update user_preferences set preferences=preferences||payload where "userId"=actor;
 elsif action='notice_read' then update notifications set read=true where "userId"=actor and (target is null or id=target);
 elsif action='report' then
 perform rate_limit(actor,'report',12,3600);
 if k not in ('user','profile','offer','group','message','dealer','fraud','dispute','feedback') then raise exception 'Invalid report type.';end if;
 insert into reports("userId",kind,"targetId",reason) values(actor,k,target,payload->>'reason');
 elsif action='block' then insert into user_blocks values(actor,target) on conflict do nothing;
 elsif action='unblock' then delete from user_blocks where "userId"=actor and "targetId"=target;
 elsif action='open_thread' then
 if k='direct' then
 if target=actor or not exists(select 1 from profiles where id=target and status='active') or exists(select 1 from user_blocks where ("userId","targetId") in ((actor,target),(target,actor))) then raise exception 'Conversation unavailable.';end if;
 dmkey=least(actor::text,target::text)||':'||greatest(actor::text,target::text);
 insert into conversations(kind,"targetId","directKey",title) values('direct',target,dmkey,'Direct conversation') on conflict("directKey") where kind='direct' do update set title=excluded.title returning id into tid;
 insert into conversation_members("conversationId","userId") values(tid,actor),(tid,target) on conflict do nothing;
 else
 if k not in ('offer','group') then raise exception 'Invalid conversation.';end if;
 if k='group' then select title into thread_title from buying_groups where id=target for update;
 else select title into thread_title from offers where id=target for update;end if;
 if not public.is_member(k,target) then raise exception 'Join to access this discussion.';end if;
 insert into conversations(kind,"targetId",title) values(k,target,thread_title) on conflict(kind,"targetId") where kind<>'direct' do update set title=excluded.title returning id into tid;
 if k='group' then insert into conversation_members("conversationId","userId") select tid,"userId" from buying_group_members where "groupId"=target on conflict do nothing;
 else insert into conversation_members("conversationId","userId") select tid,"userId" from offer_participants where "offerId"=target on conflict do nothing;end if;
 end if;
 return to_jsonb(tid);
 elsif action in ('message','thread_read') then
 if not public.is_member('thread',target) then raise exception 'Conversation unavailable.';end if;
 if action='message' then
 perform rate_limit(actor,'message',30,60);
 if exists(select 1 from conversation_members m join user_blocks b on (b."userId",b."targetId") in ((m."userId",actor),(actor,m."userId")) where m."conversationId"=target) then raise exception 'Messaging is restricted in this conversation.';end if;
 d=coalesce(payload->>'attachment','');
 if d<>'' and (split_part(d,'/',1)<>actor::text or not exists(select 1 from storage.objects where bucket_id='attachments' and name=d)) then raise exception 'Attachment unavailable.';end if;
 insert into messages("conversationId","senderId",body,attachment) values(target,actor,trim(coalesce(payload->>'body','')),d);
 for member_id in select "userId" from conversation_members where "conversationId"=target and "userId"<>actor loop perform deliver_notice(member_id,'New message',left(coalesce(nullif(payload->>'body',''),'New attachment'),120),'/dashboard/messages?conversation='||target);end loop;
 end if;
 update conversation_members set "lastRead"=now() where "userId"=actor and "conversationId"=target;
 elsif action='interest' then
 select * into q from dealer_quotes where id=target;
 if q.id is null or not public.is_member('group',q."groupId") or q."validUntil"<now() or not exists(select 1 from dealerships where id=q."dealerId" and status='verified') then raise exception 'Join the group to express interest in a current quotation.';end if;
 delete from quote_interests where "quoteId"=target and "userId"=actor;
 if not found then insert into quote_interests values(target,actor);end if;
 elsif action='request_quotes' then
 select * into src_grp from buying_groups where id=target for update;
 if src_grp.id is null or (actor<>src_grp."ownerId" and not public.is_admin()) or src_grp.joined<src_grp.capacity or src_grp.status<>'Ready for Quotations' then raise exception 'Only a ready group organizer or moderator can request quotations.';end if;
 update buying_groups set status='Negotiating' where id=target;
 for member_id in select "userId" from buying_group_members where "groupId"=target loop perform deliver_notice(member_id,'Quotations requested',src_grp.title,'/dashboard/groups/'||target);end loop;
 else raise exception 'Unknown action.';end if;
 return 'null'::jsonb;
end $$;
revoke all on function public.market_action(text,jsonb) from public,anon;
grant execute on function public.market_action(text,jsonb) to authenticated;
revoke all on function public.bootstrap_profile(),public.updated_at(),public.deliver_notice(uuid,text,text,text),public.rate_limit(uuid,text,integer,integer),public.membership_counts(),public.clean_thread() from public,anon,authenticated;
commit;
