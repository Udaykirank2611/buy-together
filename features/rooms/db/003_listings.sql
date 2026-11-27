begin;
-- A template defines the public payload. Reject unexpected fields (including private address fields).
create function room_internal.validate_shape(value jsonb, shape jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text; typ text;
begin
 if jsonb_typeof(value) is distinct from 'object' or (value - array(select jsonb_object_keys(shape)))<>'{}' then return false; end if;
 for k,typ in select * from jsonb_each_text(shape) loop
  if not value ? k or (jsonb_typeof(value->k)<>typ and not(typ='optionalNumber' and jsonb_typeof(value->k) in('null','number'))) then return false; end if;
 end loop;
 return true;
end $$;
create function room_internal.save_listing(u uuid,target uuid,d jsonb,intent text) returns uuid language plpgsql set search_path='' as $$
declare b jsonb:=d->'basic'; loc jsonb:=d->'location'; p jsonb:=d->'preferences'; c jsonb:=d->'costs'; n int;
 photo text; k text; x jsonb; amount bigint; rent bigint; deposit bigint; monthly bigint; places int; prior public.room_listings; seeking bool;
begin
 if intent is null or intent not in('publish','draft') or octet_length(d::text)>65536 or
 not room_internal.validate_shape(d,'{"basic":"object","location":"object","preferences":"object","costs":"object","amenities":"array","photos":"array","confirmed":"boolean"}')
 or not room_internal.validate_shape(b,'{"type":"string","title":"string","description":"string","propertyType":"string","bhk":"string","roomType":"string","vacancies":"number","currentOccupants":"number","roommatesRequired":"number","availableFrom":"string","durationMonths":"number","houseRules":"string"}')
 or not room_internal.validate_shape(loc,'{"state":"string","city":"string","locality":"string","pin":"string","landmark":"string","metro":"string","workplace":"string","lat":"optionalNumber","lng":"optionalNumber"}')
 or not room_internal.validate_shape(p,'{"roommate":"string","occupation":"string","minAge":"optionalNumber","maxAge":"optionalNumber","food":"string","smoking":"string","alcohol":"string","pets":"string","cleanliness":"string","household":"string","workFromHome":"string","nightShift":"string","cooking":"string","guests":"string","required":"array","sharedAccommodation":"boolean"}')
 or not room_internal.validate_shape(c,'{"split":"string","occupants":"number","rentPaise":"number","depositPaise":"number","customRentPaise":"number","customDepositPaise":"number","minBudgetPaise":"number","maxBudgetPaise":"number","maxDepositPaise":"number","targetMonthlyPaise":"number","expenses":"array"}')
 then raise exception 'Check the listing fields.'; end if;
 if target is not null then select * into prior from public.room_listings where id=target and owner_id=u for update;
  if not found then raise exception 'Listing unavailable.'; end if;
 end if;
 if (b->>'type') not in('have_room','need_room','rent_together','replacement') or (b->>'roomType') not in('Private','Shared')
 or (p->>'roommate') not in('Any','Male','Female') or (p->>'occupation') not in('Any','Student','Working professional')
 or (not (p->>'sharedAccommodation')::boolean and (p->>'roommate'<>'Any' or (p->>'minAge') is not null or (p->>'maxAge') is not null))
 or (p->>'minAge')::int not between 18 and 120 or (p->>'maxAge')::int not between 18 and 120 or (p->>'minAge')::int>(p->>'maxAge')::int
 or exists(select 1 from jsonb_array_elements_text(p->'required') t where t not in ('roommate','occupation','food','smoking','alcohol','pets','cleanliness','household','workFromHome','nightShift','cooking','guests','age','minAge','maxAge'))
 then raise exception 'Check the accommodation and roommate preferences.'; end if;
 if concat_ws(' ',b->>'title',b->>'description',b->>'houseRules',loc-'lat'-'lng',p) ~* '([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\m[0-9]([ ().-]?[0-9]){9,12}\M)' then raise exception 'Keep phone numbers and emails out of public listings.'; end if;
 if (loc->>'lat' is null)<>(loc->>'lng' is null) or (loc->>'lat')::numeric not between -90 and 90 or (loc->>'lng')::numeric not between -180 and 180
 or (loc->>'pin'<>'' and loc->>'pin' !~ '^[1-9][0-9]{5}$') then raise exception 'Check the approximate location.'; end if;
 if loc->>'lat' is not null then d:=jsonb_set(jsonb_set(d,'{location,lat}',to_jsonb(round((loc->>'lat')::numeric,2))),'{location,lng}',to_jsonb(round((loc->>'lng')::numeric,2))); end if;
 if jsonb_array_length(d->'photos')>10 or jsonb_array_length(d->'amenities')>100 then raise exception 'Too many photos or amenities.'; end if;
 for photo in select jsonb_array_elements_text(d->'photos') loop
  if photo !~ ('^/api/public/media/listing-images/'||u::text||'/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$')
  or not exists(select 1 from storage.objects where bucket_id='listing-images' and name=substr(photo,length('/api/public/media/listing-images/')+1)) then raise exception 'Choose a property image uploaded by your account.'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements_text(d->'amenities') a where a<>all((select amenities from public.room_settings where singleton)::text[])) then raise exception 'Choose an available amenity.'; end if;
 n:=(c->>'occupants')::int; places:=(b->>'vacancies')::int;
 if n not between 1 and 100 or places not between 0 and 100 or c->>'split' not in('equal','custom') then raise exception 'Check rent sharing and vacancies.'; end if;
 for k in select jsonb_object_keys(c) loop
  if k like '%Paise' and ((c->>k) !~ '^[0-9]+$' or (c->>k)::numeric>100000000000) then raise exception 'Use nonnegative amounts in paise.'; end if;
 end loop;
 seeking:=b->>'type' in('need_room','rent_together');
 rent:=case when seeking then (c->>'maxBudgetPaise')::bigint when c->>'split'='custom' then (c->>'customRentPaise')::bigint else round((c->>'rentPaise')::numeric/n) end;
 deposit:=case when seeking then (c->>'maxDepositPaise')::bigint when c->>'split'='custom' then (c->>'customDepositPaise')::bigint else round((c->>'depositPaise')::numeric/n) end;
 monthly:=case when seeking then coalesce(nullif((c->>'targetMonthlyPaise')::bigint,0),rent) else rent end;
 if jsonb_array_length(c->'expenses')>10 or (select count(distinct e->>'key') from jsonb_array_elements(c->'expenses') e)<>jsonb_array_length(c->'expenses') then raise exception 'Check the expense breakdown.'; end if;
 for x in select jsonb_array_elements(c->'expenses') loop
  if not room_internal.validate_shape(x,'{"key":"string","mode":"string","amountPaise":"number","estimated":"boolean"}')
  or x->>'key' not in('maintenance','electricity','water','wifi','maid','cooking','parking','otherMonthly','brokerage','otherOneTime') or x->>'mode' not in('na','included','shared','fixed','usage')
  or x->>'amountPaise' !~ '^[0-9]+$' or (x->>'amountPaise')::numeric>100000000000 then raise exception 'Check the expense breakdown.'; end if;
  amount:=(x->>'amountPaise')::bigint;
  if not seeking and x->>'key' not in('brokerage','otherOneTime') then monthly:=monthly+case x->>'mode' when 'na' then 0 when 'included' then 0 when 'shared' then round(amount::numeric/n) else amount end; end if;
 end loop;
 if intent='publish' and (not (d->>'confirmed')::boolean or places<1 or rent<=0 or (b->>'currentOccupants')::int not between 0 and 100 or (b->>'roommatesRequired')::int not between 1 and 100
 or (not seeking and ((b->>'roommatesRequired')::int>places or rent>(c->>'rentPaise')::bigint or deposit>(c->>'depositPaise')::bigint))
 or (seeking and (c->>'minBudgetPaise')::bigint>rent) or nullif(btrim(b->>'title'),'') is null or length(b->>'title')>160 or nullif(btrim(b->>'description'),'') is null
 or nullif(b->>'availableFrom','')::date is null or (b->>'durationMonths')::int not between 1 and 120
 or nullif(btrim(loc->>'city'),'') is null or nullif(btrim(loc->>'locality'),'') is null or nullif(btrim(loc->>'state'),'') is null
 or b->>'propertyType'<>all((select categories from public.room_settings where singleton)::text[])) then raise exception 'Complete the listing, costs, location and confirmation before publishing.'; end if;
 if target is null then insert into public.room_listings(owner_id,data,status,vacancies,rent_paise,monthly_paise,deposit_paise,latitude,longitude)
 values(u,d,case intent when 'publish' then 'pending_review' else 'draft' end,places,rent,monthly,deposit,(d#>>'{location,lat}')::numeric,(d#>>'{location,lng}')::numeric) returning id into target;
 else update public.room_listings set data=d,status=case intent when 'publish' then 'pending_review' else 'draft' end,vacancies=places,rent_paise=rent,monthly_paise=monthly,deposit_paise=deposit,
 latitude=(d#>>'{location,lat}')::numeric,longitude=(d#>>'{location,lng}')::numeric,updated_at=now(),reminded_at=null,review_note='' where id=target;
 end if;
 return target;
end $$;
revoke all on all functions in schema room_internal from public,anon,authenticated;
commit;
