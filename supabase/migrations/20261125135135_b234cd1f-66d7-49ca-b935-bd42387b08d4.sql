create table public.group_member_contacts(
 "groupId" uuid not null, "userId" uuid not null,
 phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
 "updatedAt" timestamptz not null default now(),
 primary key("groupId","userId"),
 foreign key("groupId","userId") references public.buying_group_members("groupId","userId") on delete cascade
);
revoke all on public.group_member_contacts from public, anon, authenticated;
grant all on public.group_member_contacts to service_role;
alter table public.group_member_contacts enable row level security;
create policy "contacts private" on public.group_member_contacts for all to anon, authenticated using (false) with check (false);

-- Guard: authenticated callers can only create Cars memberships via the validated join path (or as owner at creation)
create or replace function public.guard_car_membership() returns trigger
language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare cat text; own uuid;
begin
 if auth.uid() is null then return new; end if;
 select category,"ownerId" into cat,own from buying_groups where id=new."groupId";
 if cat is distinct from 'Cars' then return new; end if;
 if own is not distinct from new."userId" then return new; end if;
 if coalesce(current_setting('bt.car_join',true),'') = new."groupId"::text||':'||new."userId"::text then return new; end if;
 raise exception 'A valid contact phone is required to join this car group.';
end $$;
revoke all on function public.guard_car_membership() from public, anon, authenticated;
create trigger a_guard_car_membership before insert on public.buying_group_members for each row execute function public.guard_car_membership();

create or replace function public.market_action(action text, payload jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare actor uuid=auth.uid(); target uuid; cat text; ph text; res jsonb;
begin
 perform public.assert_safe_market_payload(payload);
 if action='join' and jsonb_typeof(payload)='object' and payload->>'kind'='group' then
  begin target=nullif(payload->>'id','')::uuid; exception when others then raise exception 'Invalid listing.'; end;
  select category into cat from buying_groups where id=target for update;
  if cat='Cars' then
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
end $$;
revoke all on function public.market_action(text,jsonb) from public, anon;
grant execute on function public.market_action(text,jsonb) to authenticated;
revoke all on function public.market_action_unmoderated(text,jsonb) from public, anon, authenticated;
revoke all on function public.moderate_unmoderated(text,jsonb) from public, anon, authenticated;

create or replace function public.moderate(action text, payload jsonb)
 returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare target uuid; t text; b text; c text; bud numeric; disc numeric; k text;
begin
 perform public.assert_safe_market_payload(payload);
 if action<>'editCar' then perform public.moderate_unmoderated(action,payload); return; end if;
 if not public.is_admin() then raise exception 'Administrator access required.'; end if;
 if jsonb_typeof(payload)<>'object' or octet_length(payload::text)>30000 then raise exception 'Invalid request.'; end if;
 perform rate_limit(auth.uid(),'moderation',100,60);
 begin target=nullif(payload->>'id','')::uuid; exception when others then raise exception 'Invalid car.'; end;
 foreach k in array array['title','brand','variant','fuel','transmission','city','area','description','budget','targetDiscount'] loop
  if not payload ? k then raise exception 'Missing field: %', k; end if;
 end loop;
 t=trim(payload->>'title'); b=trim(payload->>'brand'); c=trim(payload->>'city');
 if coalesce(t,'')='' or coalesce(b,'')='' or coalesce(c,'')='' then raise exception 'Title, brand and city are required.'; end if;
 if length(t)>200 or length(b)>100 or length(c)>100 or length(coalesce(payload->>'variant',''))>100
  or length(coalesce(payload->>'fuel',''))>50 or length(coalesce(payload->>'transmission',''))>50
  or length(coalesce(payload->>'area',''))>200 or length(coalesce(payload->>'description',''))>6000 then raise exception 'A field is too long.'; end if;
 if coalesce(payload->>'budget','') !~ '^[0-9]+(\.[0-9]+)?$' or coalesce(payload->>'targetDiscount','') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Budget and discount must be numbers.'; end if;
 bud=(payload->>'budget')::numeric; disc=(payload->>'targetDiscount')::numeric;
 if bud<=0 or bud>1e12 then raise exception 'Budget must be greater than zero.'; end if;
 if disc<0 or disc>bud then raise exception 'Discount must be between zero and the budget.'; end if;
 update buying_groups set title=t,brand=b,variant=trim(coalesce(payload->>'variant','')),fuel=trim(coalesce(payload->>'fuel','')),
  transmission=trim(coalesce(payload->>'transmission','')),city=c,area=trim(coalesce(payload->>'area','')),
  description=coalesce(payload->>'description',''),budget=bud,"targetDiscount"=disc
 where id=target and category='Cars';
 if not found then raise exception 'Car unavailable.'; end if;
 insert into admin_audit_logs("actorId",action,"targetId") values(auth.uid(),'editCar',target);
end $$;
revoke all on function public.moderate(text,jsonb) from public, anon;
grant execute on function public.moderate(text,jsonb) to authenticated;

create or replace function public.admin_car_interests(p_group_id uuid)
 returns table("userId" uuid, name text, city text, phone text)
 language plpgsql stable security definer set search_path to '' as $$
begin
 if not public.is_admin() then raise exception 'Administrator access required.' using errcode='42501'; end if;
 if not exists(select 1 from public.buying_groups g where g.id=p_group_id and g.category='Cars') then raise exception 'Car unavailable.'; end if;
 return query select m."userId", p.name, p.city, c.phone
  from public.buying_group_members m join public.profiles p on p.id=m."userId"
  left join public.group_member_contacts c on c."groupId"=m."groupId" and c."userId"=m."userId"
  where m."groupId"=p_group_id order by m."userId";
end $$;
revoke all on function public.admin_car_interests(uuid) from public, anon;
grant execute on function public.admin_car_interests(uuid) to authenticated;