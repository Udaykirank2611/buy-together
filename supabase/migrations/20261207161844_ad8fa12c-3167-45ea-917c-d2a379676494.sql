-- 1. Membership guard: Cars and Bikes and Scooters
CREATE OR REPLACE FUNCTION public.guard_car_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare cat text; own uuid;
begin
 if auth.uid() is null then return new; end if;
 select category,"ownerId" into cat,own from buying_groups where id=new."groupId";
 if cat is null or cat not in ('Cars','Bikes and Scooters') then return new; end if;
 if own is not distinct from new."userId" then return new; end if;
 if coalesce(current_setting('bt.car_join',true),'') = new."groupId"::text||':'||new."userId"::text then return new; end if;
 raise exception '%', case when cat='Cars' then 'A valid contact phone is required to join this car group.' else 'A valid contact phone is required to join this bike or scooter group.' end;
end $function$;

-- 2. Join implementation: validated phone stored atomically for both vehicle categories
CREATE OR REPLACE FUNCTION public.market_action_before_piece_sharing(action text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare actor uuid=auth.uid(); target uuid; cat text; ph text; res jsonb;
begin
 perform public.assert_safe_market_payload(payload);
 if action='join' and jsonb_typeof(payload)='object' and payload->>'kind'='group' then
  begin target=nullif(payload->>'id','')::uuid; exception when others then raise exception 'Invalid listing.'; end;
  select category into cat from buying_groups where id=target for update;
  if cat in ('Cars','Bikes and Scooters') then
   if actor is null or not public.is_active() then raise exception 'An active account is required.'; end if;
   ph=trim(coalesce(payload->>'phone',''));
   if ph !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Enter a valid phone number.'; end if;
   if exists(select 1 from buying_group_members where "groupId"=target and "userId"=actor) then
    res='null'::jsonb;
   else
    perform set_config('bt.car_join', target::text||':'||actor::text, true);
    res=public.market_action_unmoderated(action, payload - 'phone');
    perform set_config('bt.car_join', '', true);
   end if;
   insert into group_member_contacts("groupId","userId",phone) values(target,actor,ph)
    on conflict("groupId","userId") do update set phone=excluded.phone,"updatedAt"=now();
   return res;
  end if;
 end if;
 return public.market_action_unmoderated(action,payload);
end $function$;

-- 3. Admin-only contact reader: both vehicle categories
CREATE OR REPLACE FUNCTION public.admin_car_interests(p_group_id uuid)
 RETURNS TABLE("userId" uuid, name text, city text, phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.is_admin() then raise exception 'Administrator access required.' using errcode='42501'; end if;
 if not exists(select 1 from public.buying_groups g where g.id=p_group_id and g.category in ('Cars','Bikes and Scooters')) then raise exception 'Vehicle group unavailable.'; end if;
 return query select m."userId", p.name, p.city, c.phone
  from public.buying_group_members m join public.profiles p on p.id=m."userId"
  left join public.group_member_contacts c on c."groupId"=m."groupId" and c."userId"=m."userId"
  where m."groupId"=p_group_id order by m."userId";
end $function$;

-- 4. Preferences: private contact phone required for vehicle interests (updates only)
CREATE OR REPLACE FUNCTION public.guard_vehicle_interest_phone()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 vehicles constant text[] := array['Cars','Bikes and Scooters'];
 has_phone boolean;
begin
 if not (coalesce(new.interests,'{}'::text[]) && vehicles) then return new; end if;
 if not (
  exists(select 1 from unnest(new.interests) i where i = any(vehicles) and not (i = any(coalesce(old.interests,'{}'::text[]))))
  or (new.preferences->'contact_phone') is distinct from (old.preferences->'contact_phone')
  or ((new.preferences->'onboarding_complete') = 'true'::jsonb and (old.preferences->'onboarding_complete') is distinct from 'true'::jsonb)
 ) then return new; end if;
 has_phone := jsonb_typeof(new.preferences->'contact_phone') = 'string'
  and (new.preferences->>'contact_phone') ~ '^\+[1-9][0-9]{7,14}$';
 if not coalesce(has_phone,false) then
  raise exception 'A valid contact phone is required for Cars or Bikes and Scooters interests.' using errcode='23514';
 end if;
 return new;
end $function$;

REVOKE ALL ON FUNCTION public.guard_vehicle_interest_phone() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_vehicle_interest_phone ON public.user_preferences;
CREATE TRIGGER guard_vehicle_interest_phone
 BEFORE UPDATE OF interests, preferences ON public.user_preferences
 FOR EACH ROW EXECUTE FUNCTION public.guard_vehicle_interest_phone();