begin;
create function public.room_admin_dashboard(page_number int default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required.' using errcode='42501'; end if;
 return jsonb_build_object('counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where room_internal.available(l)),
 'pending',count(*) filter(where status='pending_review'),'filled',count(*) filter(where status='filled'),'expired',count(*) filter(where status='expired' or (status='published' and expires_at<=now())),
 'reported',(select count(distinct "targetId") from public.reports where kind='room' and status='pending'),
 'interests',(select count(*) from public.room_interests),'accepted',(select count(*) from public.room_interests where status='accepted')) from public.room_listings l),
 'cities',coalesce((select jsonb_object_agg(label,n) from(select coalesce(nullif(data#>>'{location,city}',''),'Unspecified') label,count(*) n from public.room_listings group by 1)t),'{}'),
 'categories',coalesce((select jsonb_object_agg(label,n) from(select data#>>'{basic,type}' label,count(*) n from public.room_listings group by 1)t),'{}'),
 'rents',coalesce((select jsonb_object_agg(label,n) from(select concat_ws(', ',data#>>'{location,locality}',data#>>'{location,city}') label,round(avg(rent_paise)) n from public.room_listings l where room_internal.available(l) and data#>>'{basic,type}' in('have_room','replacement') group by 1)t),'{}'),
 'settings',(select jsonb_build_object('categories',categories,'amenities',amenities,'expiryDays',expiry_days) from public.room_settings),
 'listings',coalesce((select jsonb_agg(r) from (select room_internal.project(l) r from public.room_listings l order by (status='pending_review') desc,updated_at desc,id limit 25 offset greatest(0,page_number)::bigint*25)t),'[]'),
 'reports',coalesce((select jsonb_agg(r) from (select id,"targetId",reason,status from public.reports where kind='room' order by (status='pending') desc,"createdAt" desc limit 100)r),'[]'),
 'audit',coalesce((select jsonb_agg(r) from (select id,action,"createdAt" from public.admin_audit_logs where action like 'Room %' order by "createdAt" desc limit 100)r),'[]'));
end $$;
create function public.room_moderate(action text,payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare target uuid:=nullif(payload->>'id','')::uuid; l public.room_listings; note text:=left(trim(coalesce(payload->>'note','')),600); setting public.room_settings; who uuid;
begin
 if not public.is_admin() then raise exception 'Administrator access required.' using errcode='42501'; end if;
 if action='settings' then
  setting.expiry_days:=(payload->>'expiryDays')::int; setting.categories:=array(select distinct trim(x) from jsonb_array_elements_text(payload->'categories') x where length(trim(x)) between 1 and 80 order by 1);
  setting.amenities:=array(select distinct trim(x) from jsonb_array_elements_text(payload->'amenities') x where length(trim(x)) between 1 and 80 order by 1);
  if cardinality(setting.categories) not between 1 and 100 or cardinality(setting.amenities) not between 1 and 100 then raise exception 'Add a valid category and amenity.'; end if;
  update public.room_settings set categories=setting.categories,amenities=setting.amenities,expiry_days=setting.expiry_days where singleton;
 elsif action='report' and payload->>'status' in ('resolved','dismissed') then
  update public.reports set status=payload->>'status' where id=target and kind='room' and status='pending';if not found then raise exception 'Report unavailable.';end if;
 elsif action='suspend' then
  if note='' or target=auth.uid() or exists(select 1 from public.user_roles where "userId"=target) then raise exception 'Select an eligible account and record a reason.';end if;
  update public.profiles set status='suspended' where id=target; if not found then raise exception 'User unavailable.';end if;
 else
  select * into l from public.room_listings where id=target for update;
  if l.id is null then raise exception 'Listing unavailable.';end if;
  if action='approve' and l.status='pending_review' and l.vacancies>0 then
   update public.room_listings set status='published',expires_at=now()+make_interval(days=>(select expiry_days from public.room_settings)),reminded_at=null,review_note='',updated_at=now(),last_published_rent=rent_paise where id=l.id;
   if l.last_published_rent is distinct from l.rent_paise and l.last_published_rent is not null then perform room_internal.saved_notice(l,'A saved room changed price'); end if;
   if l.last_published_rent is null then
    for who in select p.user_id from public.room_preferences p where p.user_id<>l.owner_id and p.preferences->>'alerts'='true'
     and not room_internal.blocked(p.user_id,l.owner_id) and cardinality(room_internal.reasons(l,p.preferences))>=2 loop
      perform public.deliver_notice(who,'New room matches your preferences',l.data#>>'{basic,title}','/rooms/'||l.id);end loop;
   end if;
  elsif action in('reject','corrections','remove') and note<>'' then
   update public.room_listings set status=case action when 'remove' then 'archived' else 'rejected' end,review_note=note,updated_at=now() where id=l.id;
   if action='remove' then update public.room_interests set status='expired',updated_at=now() where listing_id=l.id and status in('pending','accepted'); end if;
  else raise exception 'Check the listing status and moderation reason.';end if;
  perform public.deliver_notice(l.owner_id,'Room listing review',concat_ws(' · ',l.data#>>'{basic,title}',action,nullif(note,'')),'/dashboard/rooms');
 end if;
 insert into public.admin_audit_logs("actorId",action,"targetId") values(auth.uid(),concat_ws(' · ','Room '||action,nullif(note,'')),target);
end $$;
create function public.room_maintenance() returns void language plpgsql security definer set search_path='' as $$
declare l public.room_listings;
begin
 for l in select * from public.room_listings where status='published' and expires_at<now()+interval '7 days' and (reminded_at is null or expires_at<=now()) for update skip locked loop
  if l.expires_at<=now() then
   update public.room_listings set status='expired',updated_at=now() where id=l.id;
   update public.room_interests set status='expired',updated_at=now() where listing_id=l.id and status='pending';
  else
   perform public.deliver_notice(l.owner_id,'Your room listing expires soon',l.data#>>'{basic,title}','/dashboard/rooms');
   update public.room_listings set reminded_at=now() where id=l.id;
  end if;
 end loop;
end $$;
revoke all on function public.room_admin_dashboard(int),public.room_moderate(text,jsonb),public.room_maintenance() from public,anon,authenticated;
grant execute on function public.room_admin_dashboard(int),public.room_moderate(text,jsonb) to authenticated;
grant execute on function public.room_maintenance() to service_role;
do $$begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.schedule('buytogether-room-expiry','10 2 * * *','select public.room_maintenance()');
 end if;
end $$;
commit;
