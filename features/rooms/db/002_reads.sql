begin;
create function room_internal.available(l public.room_listings) returns boolean language sql stable set search_path='' as $$
 select l.status='published' and l.vacancies>0 and l.expires_at>now()
 and exists(select 1 from public.profiles p where p.id=l.owner_id and p.status='active')
$$;
create function room_internal.blocked(a uuid,b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.user_blocks where ("userId","targetId") in ((a,b),(b,a)))
$$;
create function room_internal.reasons(l public.room_listings,p jsonb) returns text[] language sql immutable set search_path='' as $$
 select array_remove(array[
 case when lower(p->>'city')=lower(l.data#>>'{location,city}') then 'Matches your preferred city' end,
 case when lower(l.data#>>'{location,locality}')=any(string_to_array(lower(p->>'localities'),', ')) then 'Matches your preferred locality' end,
 case when l.monthly_paise<=nullif(p->>'budgetPaise','')::bigint and l.monthly_paise>0 then 'Within your monthly budget' end,
 case when nullif(p->>'moveIn','')>=l.data#>>'{basic,availableFrom}' then 'Compatible move-in date' end,
 case when nullif(p->>'duration','')::int>=nullif(l.data#>>'{basic,durationMonths}','')::int then 'Compatible stay length' end,
 case when p->>'occupation'=l.data#>>'{preferences,occupation}' and p->>'occupation'<>'Any' then 'Matches your occupation preference' end,
 case when p->>'roomType'=l.data#>>'{basic,roomType}' then 'Matches your room type' end,
 case when p->>'roommate'=l.data#>>'{preferences,roommate}' and p->>'roommate'<>'Any' then 'Matches your roommate preference' end,
 case when exists(select 1 from unnest(array['food','smoking','pets','household','cleanliness','workFromHome','nightShift','cooking','guests','alcohol']) k
 where nullif(p->>k,'')=l.data->'preferences'->>k) then 'Matches your lifestyle preferences' end
 ],null)
$$;
create function room_internal.project(l public.room_listings, reasons text[] default '{}') returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',l.id,'owner_id',l.owner_id,'owner_name',p.name,'status',case when l.status='published' and l.expires_at<=now() then 'expired' else l.status end,
 'created_at',l.created_at,'updated_at',l.updated_at,'expires_at',l.expires_at,
 'data',case when l.owner_id=auth.uid() or public.is_admin() then l.data else l.last_public_data end,
 'is_saved',exists(select 1 from public.room_saved_listings s where s.listing_id=l.id and s.user_id=auth.uid()),
 'interest_status',(select status from public.room_interests i where i.listing_id=l.id and i.requester_id=auth.uid() order by created_at desc limit 1),'match_reasons',reasons,
 'match_label',case when cardinality(reasons)>=4 then 'Strong match' when cardinality(reasons)>=2 then 'Good match' when cardinality(reasons)=1 then 'Partial match' end)
 ||case when l.owner_id=auth.uid() or public.is_admin() then jsonb_build_object('review_note',l.review_note,
 'views',(select count(*) from public.room_listing_views where listing_id=l.id),'requests',(select count(*) from public.room_interests where listing_id=l.id)) else '{}'::jsonb end
 from public.profiles p where p.id=l.owner_id
$$;
create function public.room_search(filters jsonb default '{}', page_number int default 0,page_size int default 12) returns setof jsonb language sql stable security definer set search_path='' as $$
 with origin as (select (filters->>'lat')::float8 y,(filters->>'lng')::float8 x,(filters->>'radiusKm')::float8 radius,
 (select preferences from public.room_preferences where user_id=auth.uid()) prefs),
 candidates as (select l, room_internal.reasons(l,o.prefs) reasons, case when o.y is not null and o.x is not null and l.latitude is not null then
  6371.0088*acos(least(1,greatest(-1,sin(radians(o.y))*sin(radians(l.latitude::float8))+cos(radians(o.y))*cos(radians(l.latitude::float8))*cos(radians(l.longitude::float8-o.x))))) end distance,o.radius
 from public.room_listings l cross join origin o where l.status='published' and l.vacancies>0 and room_internal.available(l) and not room_internal.blocked(auth.uid(),l.owner_id)
 and (o.radius is null or o.y is null or l.latitude between o.y-o.radius/110.0 and o.y+o.radius/110.0)
 and (nullif(filters->>'excludeId','') is null or l.id::text<>filters->>'excludeId')
 and not exists(select 1 from regexp_split_to_table(lower(trim(coalesce(filters->>'q',''))),'\s+') term where term<>'' and strpos(lower(concat_ws(' ',l.data->'location',l.data->'basic',l.data->'preferences',l.data->'amenities')),term)=0)
 and (nullif(filters->>'city','') is null or l.data#>>'{location,city}' ilike '%'||(filters->>'city')||'%')
 and (nullif(filters->>'locality','') is null or l.data#>>'{location,locality}' ilike '%'||(filters->>'locality')||'%')
 and not exists(select 1 from unnest(array['type','roomType','propertyType','bhk']) k where nullif(filters->>k,'') is not null and lower(l.data->'basic'->>k)<>lower(filters->>k))
 and (nullif(filters->>'gender','') is null or l.data#>>'{preferences,roommate}'=filters->>'gender')
 and (nullif(filters->>'occupation','') is null or l.data#>>'{preferences,occupation}'=filters->>'occupation')
 and (nullif(filters->>'furnishing','') is null or (l.data->'amenities') ? (filters->>'furnishing'))
 and (l.data->'amenities') @> coalesce(filters->'amenities','[]')
 and (nullif(filters->>'availableFrom','') is null or l.data#>>'{basic,availableFrom}'<=filters->>'availableFrom')
 and l.rent_paise between coalesce((filters->>'minRent')::bigint,0) and coalesce((filters->>'maxRent')::bigint,9223372036854775807)
 and l.monthly_paise<=coalesce((filters->>'maxMonthly')::bigint,9223372036854775807)
 and l.deposit_paise between coalesce((filters->>'minDeposit')::bigint,0) and coalesce((filters->>'maxDeposit')::bigint,9223372036854775807))
 select room_internal.project(l,reasons)||jsonb_build_object('distance_km',round(distance::numeric,1)) from candidates
 where radius is null or distance<=radius order by case when filters->>'sort'='nearest' then distance end,
 case filters->>'sort' when 'rent' then (l).rent_paise when 'monthly' then (l).monthly_paise when 'match' then -cardinality(reasons) end,
 case when filters->>'sort'='available' then (l).data#>>'{basic,availableFrom}' end,(l).created_at desc,(l).id
 limit greatest(1,least(page_size,100)) offset greatest(0,page_number)::bigint*greatest(1,least(page_size,100))
$$;
create function public.room_get(listing_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select room_internal.project(l,case when room_internal.available(l) then room_internal.reasons(l,(select preferences from public.room_preferences where user_id=auth.uid())) else '{}' end) from public.room_listings l where l.id=listing_id and
 (auth.uid()=l.owner_id or public.is_admin() or (not room_internal.blocked(auth.uid(),l.owner_id) and
 (room_internal.available(l) or (public.is_active() and l.last_public_data is not null and l.status not in('archived','rejected')
 and exists(select 1 from public.profiles p where p.id=l.owner_id and p.status='active') and
 (exists(select 1 from public.room_interests i where i.listing_id=l.id and i.requester_id=auth.uid() and i.status='accepted')
 or (l.status in('expired','filled') and exists(select 1 from public.room_saved_listings s where s.listing_id=l.id and s.user_id=auth.uid())))))) )
$$;
create function public.room_dashboard() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb;
begin
 if not public.is_active() then raise exception 'Sign in to open your dashboard.'; end if;
 with requests as (select i.*,l.owner_id, case when l.owner_id=u then l.data#>>'{basic,title}' else l.last_public_data#>>'{basic,title}' end title, case when l.owner_id=u then p.name else owner.name end name,
 case when l.owner_id=u and prefs.preferences->>'share'='true' then prefs.preferences-array['share','alerts','city','localities','budgetPaise'] else '{}'::jsonb end shared_preferences
 from public.room_interests i join public.room_listings l on l.id=i.listing_id join public.profiles p on p.id=i.requester_id
 join public.profiles owner on owner.id=l.owner_id left join public.room_preferences prefs on prefs.user_id=i.requester_id where u in(l.owner_id,i.requester_id))
 select jsonb_build_object('received',coalesce((select jsonb_agg(r order by r.created_at desc) from requests r where r.owner_id=u),'[]'),
 'sent',coalesce((select jsonb_agg(r order by r.created_at desc) from requests r where r.requester_id=u),'[]'),
 'preferences',coalesce((select preferences from public.room_preferences where user_id=u),'{}'),
 'listings',coalesce((select jsonb_agg(room_internal.project(l) order by l.updated_at desc) from public.room_listings l where l.owner_id=u),'[]'),
 'saved',coalesce((select jsonb_agg(room_internal.project(l) order by l.updated_at desc) from public.room_listings l join public.room_saved_listings s on s.listing_id=l.id where s.user_id=u and
 (room_internal.available(l) or (l.status in('filled','expired') and l.last_public_data is not null and exists(select 1 from public.profiles p where p.id=l.owner_id and p.status='active'))) and not room_internal.blocked(u,l.owner_id)),'[]'),
 'recent',coalesce((select jsonb_agg(room_internal.project(l) order by v.last_seen desc) from (select listing_id,max(last_seen) last_seen from public.room_listing_views where user_id=u group by listing_id order by 2 desc limit 20) v join public.room_listings l on l.id=v.listing_id where room_internal.available(l) and not room_internal.blocked(u,l.owner_id)),'[]')) into result;
 return result;
end $$;
create function public.room_chat_context(thread_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',l.id,'title',l.last_public_data#>>'{basic,title}','photo',l.last_public_data#>>'{photos,0}','locality',l.last_public_data#>>'{location,locality}','rent',l.last_published_rent,'status',l.status,'connection',i.status)
 from public.room_interests i join public.room_listings l on l.id=i.listing_id where i.conversation_id=thread_id and public.is_active() and auth.uid() in(l.owner_id,i.requester_id)
$$;
revoke all on all functions in schema room_internal from public,anon,authenticated;
revoke all on function public.room_search(jsonb,int,int),public.room_get(uuid),public.room_dashboard(),public.room_chat_context(uuid) from public;
grant execute on function public.room_search(jsonb,int,int),public.room_get(uuid) to anon,authenticated;
grant execute on function public.room_dashboard(),public.room_chat_context(uuid) to authenticated;
commit;
