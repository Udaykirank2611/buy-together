begin;
grant usage on schema extensions to anon,authenticated;
create function public.moderate(action text,payload jsonb) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid=auth.uid(); target uuid=nullif(payload->>'id','')::uuid; g buying_groups%rowtype; d dealerships%rowtype;r reports%rowtype; q dealer_quotes%rowtype; who uuid; total int;title_value text;
begin
 if not public.is_admin() then raise exception 'Administrator access required.';end if;
 if jsonb_typeof(payload)<>'object' or octet_length(payload::text)>30000 then raise exception 'Invalid request.';end if;
 perform rate_limit(actor,'moderation',100,60);
 case action
 when 'suspendUser','restoreUser' then
 if target=actor and action='suspendUser' then raise exception 'You cannot suspend yourself.';end if;
 update profiles set status=case when action='suspendUser' then 'suspended' else 'active' end where id=target;
 if not found then raise exception 'User unavailable.';end if;
 when 'approveOffer','closeOffer' then
 update offers set status=case when action='closeOffer' then 'Closed' when joined=capacity then 'Full' else 'Open' end where id=target returning title into title_value;
 if not found then raise exception 'Offer unavailable.';end if;
 if action='closeOffer' then for who in select "userId" from offer_participants where "offerId"=target loop perform deliver_notice(who,'Offer cancelled',title_value,'/dashboard/my-offers');end loop;end if;
 when 'closeGroup' then
 update buying_groups set status='Closed' where id=target returning title into title_value;
 if not found then raise exception 'Group unavailable.';end if;
 for who in select "userId" from buying_group_members where "groupId"=target loop perform deliver_notice(who,'Group closed',title_value,'/dashboard/my-groups');end loop;
 when 'resolveReport','dismissReport' then
 update reports set status=case when action='resolveReport' then 'resolved' else 'dismissed' end where id=target returning * into r;
 if not found then raise exception 'Report unavailable.';end if;
 perform deliver_notice(r."userId",'Report updated','Your report has been '||r.status||'.','/dashboard/notifications');
 when 'addDealer' then insert into dealerships(name,location) values(payload->>'name',payload->>'location') returning id into target;
 when 'verifyDealer' then
 insert into verification_records("dealerId",evidence,"reviewerId") values(target,payload->>'evidence',actor);
 update dealerships set status='verified' where id=target;
 when 'suspendDealer' then update dealerships set status='suspended' where id=target;if not found then raise exception 'Dealer unavailable.';end if;
 when 'addQuote' then
 select * into g from buying_groups where id=(payload->>'groupId')::uuid for update;
 select * into d from dealerships where id=(payload->>'dealerId')::uuid and status='verified' for share;
 if g.id is null or d.id is null or g.status not in ('Negotiating','Quotes Received') then raise exception 'Choose a verified dealer and a group accepting quotations.';end if;
 q=jsonb_populate_record(null::dealer_quotes,payload);
 if (payload->>'validUntil') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
 q."validUntil"=((payload->>'validUntil')::date+time '23:59:59.999') at time zone 'Asia/Kolkata';
 end if;
 if q."validUntil"<=now() or q."minimumBuyers">g.capacity then raise exception 'Invalid validity or minimum buyer commitment.';end if;
 insert into dealer_quotes("groupId","dealerId","dealerName",location,product,"basePrice",discount,charges,taxes,insurance,"validUntil","minimumBuyers",terms)
 values(g.id,d.id,d.name,d.location,coalesce(nullif(trim(q.product),''),g.title),q."basePrice",q.discount,coalesce(q.charges,0),coalesce(q.taxes,0),coalesce(q.insurance,0),q."validUntil",q."minimumBuyers",q.terms) returning id into target;
 update buying_groups set status='Quotes Received' where id=g.id;
 for who in select "userId" from buying_group_members where "groupId"=g.id loop perform deliver_notice(who,'Dealer quotation received',g.title,'/dashboard/groups/'||g.id);end loop;
 else raise exception 'Unknown moderation action.';
 end case;
 insert into admin_audit_logs("actorId",action,"targetId") values(actor,action,target);
end $$;
revoke all on function public.moderate(text,jsonb) from public,anon;
grant execute on function public.moderate(text,jsonb) to authenticated;

create function public.notify_expiring_offers() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare rec record; sent int=0;
begin
 for rec in select m."userId",o.id,o.title from offers o join offer_participants m on m."offerId"=o.id where o.status in ('Open','Full') and o."expiresAt" between now() and now()+interval '24 hours' loop
 insert into notice_deliveries values(rec."userId",rec.id,'expiry') on conflict do nothing;
 if found then perform deliver_notice(rec."userId",'Offer expiring soon',rec.title,'/dashboard/offers/'||rec.id);sent=sent+1;end if;
 end loop;
 return sent;
end $$;
revoke all on function public.notify_expiring_offers() from public,anon,authenticated;
grant execute on function public.notify_expiring_offers() to service_role;

-- Optional PostGIS geography indexes on Supabase installations with PostGIS.
do $$begin
 if exists(select 1 from pg_available_extensions where name='postgis') then
 execute 'create extension if not exists postgis with schema extensions';
 if exists(select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='postgis' and n.nspname='extensions') then
 execute 'create index offers_geo on public.offers using gist ((extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326)::extensions.geography)) where lat is not null';
 execute 'create index groups_geo on public.buying_groups using gist ((extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326)::extensions.geography)) where lat is not null';
 end if;
 end if;
end $$;
create function public.nearby_listings(search_city text,origin_lat double precision,origin_lng double precision,radius_km double precision) returns table(kind text,id uuid,km double precision)
language plpgsql stable security invoker set search_path=public,extensions,pg_temp as $$
declare source_sql text='(select ''offer''::text k,id,city,lat,lng from public.offers union all select ''group''::text,id,city,lat,lng from public.buying_groups) p';
begin
 if (origin_lat is null)<>(origin_lng is null) or abs(origin_lat)>90 or abs(origin_lng)>180 or radius_km<0 then raise exception 'Invalid search coordinates or radius.';end if;
 if origin_lat is null or radius_km is null then return query execute 'select p.k,p.id,null::float8 from '||source_sql||' where p.city=$1' using search_city;
 elsif to_regprocedure('extensions.st_makepoint(double precision,double precision)') is not null then
 return query execute 'select p.k,p.id,case when p.lat is null then null else st_distance(st_setsrid(st_makepoint(p.lng,p.lat),4326)::geography,st_setsrid(st_makepoint($2,$1),4326)::geography)/1000 end from '||source_sql||' where (p.lat is null and p.city=$4) or st_dwithin(st_setsrid(st_makepoint(p.lng,p.lat),4326)::geography,st_setsrid(st_makepoint($2,$1),4326)::geography,$3*1000)' using origin_lat,origin_lng,radius_km,search_city;
 else
 return query execute 'select k,h.id,h.km from (select p.k,p.id,p.city,case when p.lat is null then null else 6371.0088*acos(least(1::float8,greatest(-1::float8,sin(radians($1))*sin(radians(p.lat))+cos(radians($1))*cos(radians(p.lat))*cos(radians(p.lng-$2))))) end as km from '||source_sql||') h where h.km<=$3 or (h.km is null and h.city=$4)' using origin_lat,origin_lng,radius_km,search_city;
 end if;
end $$;
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table public.messages,public.notifications,public.conversation_members,public.offers,public.buying_groups,public.dealer_quotes;
 end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']),
 ('listing-images','listing-images',true,5242880,array['image/jpeg','image/png','image/webp']),
 ('attachments','attachments',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
create policy buytogether_upload on storage.objects for insert to authenticated with check(bucket_id in ('avatars','listing-images','attachments') and public.is_active() and (storage.foldername(name))[1]=auth.uid()::text);
create policy buytogether_private_files on storage.objects for select to authenticated using(
 bucket_id='attachments' and public.is_active() and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.messages m where m.attachment=name and public.is_member('thread',m."conversationId")))
);
commit;
