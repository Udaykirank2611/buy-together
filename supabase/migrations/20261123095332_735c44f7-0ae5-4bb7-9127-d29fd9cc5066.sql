create extension if not exists pgcrypto with schema extensions;
revoke create on schema public from public, anon, authenticated;

create table public.profiles (
 id uuid primary key references auth.users on delete cascade, name text not null check(length(trim(name)) between 1 and 120),
 avatar text not null default '', city text not null default 'Hyderabad', status text not null default 'active' check(status in ('active','suspended')),
 verified boolean not null default false, completed integer not null default 0 check(completed>=0),
 "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create table public.user_roles ("userId" uuid primary key references public.profiles on delete cascade, role text not null check(role='admin'));
create table public.user_preferences ("userId" uuid primary key references public.profiles on delete cascade, state text not null default '', interests text[] not null default '{}', preferences jsonb not null default '{}' check(jsonb_typeof(preferences)='object'));
create table public.product_categories (name text primary key);
insert into public.product_categories values ('Cars'),('Bikes and Scooters'),('Electronics'),('Fashion'),('Groceries'),('Home Appliances'),('Furniture'),('Beauty'),('Fitness'),('Home Improvement'),('Building Materials'),('Other');
create table public.offers (
 id uuid primary key default gen_random_uuid(), "ownerId" uuid not null references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 1 and 200), brand text not null default '', category text not null references public.product_categories,
 image text not null default '', description text not null default '' check(length(description)<=6000), city text not null check(length(trim(city)) between 1 and 100), area text not null default '', "meetingArea" text not null default '',
 lat double precision check(lat between -90 and 90), lng double precision check(lng between -180 and 180), check((lat is null)=(lng is null)),
 store text not null check(length(trim(store)) between 1 and 200), "offerType" text not null default 'Bundle Offer', "originalPrice" numeric(14,2) not null check("originalPrice">0),
 "totalPrice" numeric(14,2) not null check("totalPrice">=0), quantity integer not null check(quantity between 1 and 100000), check("totalPrice"<="originalPrice"*quantity),
 capacity integer not null check(capacity between 2 and 1000), "minParticipants" integer not null default 2 check("minParticipants" between 1 and capacity),
 check(quantity%capacity=0),
 joined integer not null default 0 check(joined between 0 and capacity), "expiresAt" timestamptz not null,
 status text not null default 'Open' check(status in ('Open','Full','Closed','Cancelled')), "createdAt" timestamptz not null default now(),"updatedAt" timestamptz not null default now()
);
create table public.buying_groups (
 id uuid primary key default gen_random_uuid(), "ownerId" uuid references public.profiles on delete cascade,
 title text not null check(length(trim(title)) between 1 and 200), brand text not null default '', category text not null references public.product_categories,
 image text not null default '', description text not null default '' check(length(description)<=6000),city text not null check(length(trim(city)) between 1 and 100), area text not null default '',
 lat double precision check(lat between -90 and 90), lng double precision check(lng between -180 and 180),check((lat is null)=(lng is null)),
 capacity integer not null check(capacity between 2 and 1000), joined integer not null default 0 check(joined between 0 and capacity),
 variant text not null default '', fuel text not null default '', transmission text not null default '', spec text not null default '',color text not null default '',condition text not null default 'New',flexible boolean not null default true,radius numeric not null default 25 check(radius>=0),
 budget numeric(14,2) not null check(budget>0), "targetDiscount" numeric(14,2) not null check("targetDiscount" between 0 and budget), "windowDays" integer not null check("windowDays" between 1 and 3650),
 status text not null default 'Recruiting' check(status in ('Recruiting','Ready for Quotations','Negotiating','Quotes Received','Closed','Cancelled')),
 "createdAt" timestamptz not null default now(),"updatedAt" timestamptz not null default now()
);
create table public.offer_items (id uuid primary key default gen_random_uuid(),"offerId" uuid not null references public.offers on delete cascade,title text not null,"originalPrice" numeric(14,2) not null check("originalPrice">=0),amount numeric(14,2) not null check(amount>=0));
create table public.offer_participants ("offerId" uuid references public.offers on delete cascade,"userId" uuid references public.profiles on delete cascade, primary key("offerId","userId"),"createdAt" timestamptz not null default now());
create table public.buying_group_members ("groupId" uuid references public.buying_groups on delete cascade,"userId" uuid references public.profiles on delete cascade, primary key("groupId","userId"),"createdAt" timestamptz not null default now());
create table public.dealerships(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 200),location text not null check(length(trim(location)) between 1 and 200),status text not null default 'pending' check(status in ('pending','verified','suspended')),"createdAt" timestamptz not null default now());
create table public.verification_records(id uuid primary key default gen_random_uuid(),"dealerId" uuid references public.dealerships on delete cascade,"userId" uuid references public.profiles on delete cascade, evidence text not null check(length(trim(evidence)) between 4 and 4000),"reviewerId" uuid references public.profiles on delete set null,check(num_nonnulls("dealerId","userId")=1),"createdAt" timestamptz not null default now());
create table public.dealer_quotes(id uuid primary key default gen_random_uuid(),"groupId" uuid not null references public.buying_groups on delete cascade,"dealerId" uuid not null references public.dealerships on delete cascade,"dealerName" text not null, location text not null,product text not null,
 "basePrice" numeric(14,2) not null check("basePrice">0),discount numeric(14,2) not null check(discount between 0 and "basePrice"), charges numeric(14,2) not null default 0 check(charges>=0),taxes numeric(14,2) not null default 0 check(taxes>=0),insurance numeric(14,2) not null default 0 check(insurance>=0),"finalAmount" numeric(14,2) generated always as ("basePrice"-discount+charges+taxes+insurance) stored,
 "validUntil" timestamptz not null,"minimumBuyers" integer not null check("minimumBuyers" between 1 and 1000),terms text not null check(length(trim(terms)) between 1 and 4000),"createdAt" timestamptz not null default now());
create table public.quote_interests("quoteId" uuid references public.dealer_quotes on delete cascade,"userId" uuid references public.profiles on delete cascade,primary key("quoteId","userId"));
create table public.conversations(id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('direct','offer','group')),"targetId" uuid not null,"directKey" text,title text not null,"createdAt" timestamptz not null default now());
create unique index conversations_listing on public.conversations(kind,"targetId") where kind<>'direct';
create unique index conversations_direct on public.conversations("directKey") where kind='direct';
create table public.conversation_members("conversationId" uuid references public.conversations on delete cascade,"userId" uuid references public.profiles on delete cascade,"lastRead" timestamptz not null default now(),primary key("conversationId","userId"));
create table public.messages(id uuid primary key default gen_random_uuid(),"conversationId" uuid not null references public.conversations on delete cascade,"senderId" uuid not null references public.profiles on delete cascade, body text not null default '' check(length(body)<=5000),attachment text not null default '',check(length(trim(body))>0 or length(attachment)>0),"createdAt" timestamptz not null default now());
create table public.notifications(id uuid primary key default gen_random_uuid(),"userId" uuid not null references public.profiles on delete cascade,title text not null,body text not null,link text not null,read boolean not null default false,"createdAt" timestamptz not null default now());
create table public.saved_offers("userId" uuid references public.profiles on delete cascade,"offerId" uuid references public.offers on delete cascade,primary key("userId","offerId"));
create table public.saved_groups("userId" uuid references public.profiles on delete cascade,"groupId" uuid references public.buying_groups on delete cascade,primary key("userId","groupId"));
create table public.reports(id uuid primary key default gen_random_uuid(),"userId" uuid not null references public.profiles on delete cascade,kind text not null,"targetId" uuid not null,reason text not null check(length(trim(reason)) between 1 and 2000),status text not null default 'pending' check(status in ('pending','resolved','dismissed')),"createdAt" timestamptz not null default now());
create table public.user_blocks("userId" uuid references public.profiles on delete cascade,"targetId" uuid references public.profiles on delete cascade,check("userId"<>"targetId"),primary key("userId","targetId"));
create table public.activity_logs(id uuid primary key default gen_random_uuid(),"userId" uuid references public.profiles on delete cascade,body text not null,"createdAt" timestamptz not null default now());
create table public.admin_audit_logs(id uuid primary key default gen_random_uuid(),"actorId" uuid references public.profiles on delete set null,action text not null,"targetId" uuid,"createdAt" timestamptz not null default now());
create table public.action_limits(actor uuid not null references public.profiles on delete cascade,action text not null,bucket bigint not null, hits int not null,primary key(actor,action));
create table public.notice_deliveries("userId" uuid references public.profiles on delete cascade,"offerId" uuid references public.offers on delete cascade,kind text not null,primary key("userId","offerId",kind));

create index offers_discovery on public.offers(city,category,status,"expiresAt");
create index groups_discovery on public.buying_groups(city,category,status);
create index offer_user on public.offer_participants("userId");
create index group_user on public.buying_group_members("userId");
create index conversation_user on public.conversation_members("userId");
create index message_thread_time on public.messages("conversationId","createdAt");
create index notifications_user on public.notifications("userId","createdAt" desc);
create index quotes_group on public.dealer_quotes("groupId");
create index reports_status on public.reports(status,"createdAt");

create function public.bootstrap_profile() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into profiles(id,name,city,avatar) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),nullif(trim(new.raw_user_meta_data->>'full_name'),''),'New shopper'),120),left(coalesce(nullif(trim(new.raw_user_meta_data->>'city'),''),'Hyderabad'),100),left(coalesce(new.raw_user_meta_data->>'avatar_url',''),1000));
 insert into user_preferences("userId",state,interests) values(new.id,left(coalesce(new.raw_user_meta_data->>'state',''),100),array(select jsonb_array_elements_text(case when jsonb_typeof(new.raw_user_meta_data->'interests')='array' then new.raw_user_meta_data->'interests' else '[]'::jsonb end)));
 return new;
end $$;
create trigger auth_user_profile after insert on auth.users for each row execute function public.bootstrap_profile();
insert into public.profiles(id,name,city)
 select id,left(coalesce(nullif(trim(raw_user_meta_data->>'name'),''),nullif(trim(raw_user_meta_data->>'full_name'),''),'New shopper'),120),
 left(coalesce(nullif(trim(raw_user_meta_data->>'city'),''),'Hyderabad'),100) from auth.users on conflict(id) do nothing;
insert into public.user_preferences("userId",state,interests)
 select id,left(coalesce(raw_user_meta_data->>'state',''),100),
 array(select jsonb_array_elements_text(case when jsonb_typeof(raw_user_meta_data->'interests')='array' then raw_user_meta_data->'interests' else '[]'::jsonb end))
 from auth.users on conflict("userId") do nothing;
create function public.updated_at() returns trigger language plpgsql set search_path=public,pg_temp as $$begin new."updatedAt"=now();return new;end$$;
create trigger offers_updated before update on public.offers for each row execute function public.updated_at();
create trigger groups_updated before update on public.buying_groups for each row execute function public.updated_at();
create trigger profiles_updated before update on public.profiles for each row execute function public.updated_at();

create function public.is_active() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select exists(select 1 from profiles where id=auth.uid() and status='active')$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.is_active() and exists(select 1 from user_roles where "userId"=auth.uid() and role='admin')$$;
create function public.is_member(kind text,target uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
select public.is_active() and case kind when 'thread' then exists(select 1 from conversation_members where "conversationId"=target and "userId"=auth.uid()) when 'group' then exists(select 1 from buying_group_members where "groupId"=target and "userId"=auth.uid()) when 'offer' then exists(select 1 from offer_participants where "offerId"=target and "userId"=auth.uid()) else false end $$;

do $$declare t text; begin
 foreach t in array array['profiles','user_roles','user_preferences','product_categories','offers','offer_items','offer_participants','buying_groups','buying_group_members','dealerships','verification_records','dealer_quotes','quote_interests','conversations','conversation_members','messages','notifications','saved_offers','saved_groups','reports','user_blocks','activity_logs','admin_audit_logs','action_limits','notice_deliveries'] loop
 execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public, anon, authenticated',t);
 if t not in ('action_limits','notice_deliveries') then execute format('grant select on public.%I to authenticated',t); end if;
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
grant select on public.product_categories,public.offers,public.buying_groups,public.dealerships,public.dealer_quotes,public.offer_items to anon;
create policy categories_read on public.product_categories for select using(true);
create policy offer_read on public.offers for select using(status not in ('Closed','Cancelled') or "ownerId"=auth.uid() or public.is_member('offer',id) or public.is_admin());
create policy item_read on public.offer_items for select using(exists(select 1 from public.offers o where o.id="offerId"));
create policy group_read on public.buying_groups for select using(status not in ('Closed','Cancelled') or "ownerId"=auth.uid() or public.is_member('group',id) or public.is_admin());
create policy dealer_read on public.dealerships for select using(status='verified' or public.is_admin());
create policy quote_read on public.dealer_quotes for select using(public.is_admin() or (exists(select 1 from public.dealerships d where d.id="dealerId" and d.status='verified') and exists(select 1 from public.buying_groups g where g.id="groupId")));
create policy profile_read on public.profiles for select to authenticated using(public.is_active() or id=auth.uid());
create policy role_read on public.user_roles for select to authenticated using("userId"=auth.uid() and public.is_active());
create policy pref_read on public.user_preferences for select to authenticated using("userId"=auth.uid() and public.is_active());
create policy offer_member_read on public.offer_participants for select using(public.is_member('offer',"offerId") or public.is_admin());
create policy group_member_read on public.buying_group_members for select using(public.is_member('group',"groupId") or public.is_admin());
create policy conversations_read on public.conversations for select using(public.is_member('thread',id));
create policy conversation_members_read on public.conversation_members for select using(public.is_member('thread',"conversationId"));
create policy messages_read on public.messages for select using(public.is_member('thread',"conversationId"));
create policy verification_read on public.verification_records for select using(public.is_admin());
create policy audit_read on public.admin_audit_logs for select using(public.is_admin());
do $$declare t text;begin
 foreach t in array array['saved_offers','saved_groups','quote_interests','user_blocks','notifications'] loop
 execute format('create policy private_read on public.%I for select using ("userId"=auth.uid() and public.is_active())',t);
 end loop;
 foreach t in array array['activity_logs','reports'] loop
 execute format('create policy private_moderator_read on public.%I for select using (("userId"=auth.uid() and public.is_active()) or public.is_admin())',t);
 end loop;
end $$;

create function public.deliver_notice(who uuid,heading text,detail text,route text) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications("userId",title,body,link) select who,heading,detail,route where who is not null and not exists(select 1 from user_preferences where "userId"=who and preferences->'notifications'='false'::jsonb)
$$;
create function public.rate_limit(who uuid,op text,max_hits integer,seconds integer) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare b bigint=floor(extract(epoch from clock_timestamp())/seconds); n int;
begin
 insert into action_limits(actor,action,bucket,hits) values(who,op,b,1) on conflict(actor,action) do update set hits=case when action_limits.bucket=b then action_limits.hits+1 else 1 end,bucket=b returning hits into n;
 if n>max_hits then raise exception 'Too many requests. Try again shortly.';end if;
end $$;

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
 if n+1=total and owner_id is not null and actor<>owner_id then perform deliver_notice(owner_id,'Target reached',title_value,'/dashboard/'||case when k='offer' then 'offers/' else 'groups/' end||target);end if;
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
 if listing_title is null then raise exception 'Listing unavailable.';end if;
 if action='join' then
 if public.is_member(k,target) then raise exception 'You already joined.';end if;
 if k='offer' then insert into offer_participants("offerId","userId") values(target,actor);else insert into buying_group_members("groupId","userId") values(target,actor);end if;
 insert into activity_logs("userId",body) values(actor,'Joined '||listing_title);
 elsif action='leave' then
 if owner_id is not distinct from actor then raise exception 'The organizer must stay with the listing.';end if;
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
 if src_grp.id is null or (actor is distinct from src_grp."ownerId" and not public.is_admin()) or src_grp.joined<src_grp.capacity or src_grp.status<>'Ready for Quotations' then raise exception 'Only a ready group organizer or moderator can request quotations.';end if;
 update buying_groups set status='Negotiating' where id=target;
 for member_id in select "userId" from buying_group_members where "groupId"=target loop perform deliver_notice(member_id,'Quotations requested',src_grp.title,'/dashboard/groups/'||target);end loop;
 else raise exception 'Unknown action.';end if;
 return 'null'::jsonb;
end $$;
revoke all on function public.market_action(text,jsonb) from public,anon;
grant execute on function public.market_action(text,jsonb) to authenticated;
revoke all on function public.bootstrap_profile(),public.updated_at(),public.deliver_notice(uuid,text,text,text),public.rate_limit(uuid,text,integer,integer),public.membership_counts(),public.clean_thread() from public,anon,authenticated;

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

create function public.nearby_listings(search_city text,origin_lat double precision,origin_lng double precision,radius_km double precision) returns table(kind text,id uuid,km double precision)
language plpgsql stable security invoker set search_path=public,extensions,pg_temp as $$
begin
 if (origin_lat is null)<>(origin_lng is null) or abs(origin_lat)>90 or abs(origin_lng)>180 or radius_km<0 then raise exception 'Invalid search coordinates or radius.';end if;
 if origin_lat is null or radius_km is null then
 return query select p.k,p.id,null::float8 from (select 'offer'::text k,o.id,o.city from public.offers o union all select 'group'::text,g.id,g.city from public.buying_groups g) p where p.city=search_city;
 else
 return query select h.k,h.id,h.km from (select p.k,p.id,p.city,case when p.lat is null then null else 6371.0088*acos(least(1::float8,greatest(-1::float8,sin(radians(origin_lat))*sin(radians(p.lat))+cos(radians(origin_lat))*cos(radians(p.lat))*cos(radians(p.lng-origin_lng))))) end as km from (select 'offer'::text k,o.id,o.city,o.lat,o.lng from public.offers o union all select 'group'::text,g.id,g.city,g.lat,g.lng from public.buying_groups g) p) h where h.km<=radius_km or (h.km is null and h.city=search_city);
 end if;
end $$;
grant execute on function public.nearby_listings(text,double precision,double precision,double precision) to anon,authenticated;

do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table public.messages,public.notifications,public.conversation_members,public.offers,public.buying_groups,public.dealer_quotes;
 end if;
end $$;

create policy buytogether_upload on storage.objects for insert to authenticated with check(bucket_id in ('avatars','listing-images','attachments') and public.is_active() and (storage.foldername(name))[1]=auth.uid()::text);
create policy buytogether_private_files on storage.objects for select to authenticated using(
 bucket_id='attachments' and public.is_active() and ((storage.foldername(name))[1]=auth.uid()::text or exists(select 1 from public.messages m where m.attachment=name and public.is_member('thread',m."conversationId")))
);

create function public.admin_match_metrics()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  with delivered as (
    select n."userId" as buyer, n.link, n."createdAt" as delivered_at
    from public.notifications n where n.title in ('New compatible offer', 'New group match')
  ), memberships as (
    select "userId" as buyer,'/dashboard/groups/' || "groupId" as link from public.buying_group_members
    union all
    select "userId",'/dashboard/offers/' || "offerId" from public.offer_participants
  )
  select jsonb_build_object(
    'today',count(*) filter(where (d.delivered_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date),
    'delivered',count(*),'joined',count(m.buyer)
  ) into result from delivered d left join memberships m on m.buyer=d.buyer and m.link=d.link;
  return result;
end;
$$;
revoke all on function public.admin_match_metrics() from public, anon, authenticated;
grant execute on function public.admin_match_metrics() to authenticated;

insert into public.buying_groups(title,brand,category,variant,fuel,transmission,image,budget,"targetDiscount",capacity,joined,"windowDays",city,area,lat,lng,description,status,color,spec,condition,flexible,radius) values
('Hyundai Creta','Hyundai','Cars','SX','Petrol','Automatic','/images/car.webp',1750000,40000,10,0,30,'Hyderabad','Kukatpally',17.4849,78.4138,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','SX','New',true,25),
('Kia Seltos','Kia','Cars','HTX','Diesel','Automatic','/images/seltos.webp',1850000,45000,8,0,45,'Hyderabad','Miyapur',17.496,78.357,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','HTX','New',true,25),
('Mahindra XUV 3XO','Mahindra','Cars','AX5','Petrol','Manual','/images/xuv.webp',1280000,35000,8,0,60,'Hyderabad','Gachibowli',17.4401,78.3489,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','AX5','New',true,25),
('Tata Nexon','Tata','Cars','Creative','Petrol','Manual','/images/nexon.webp',1150000,30000,10,0,30,'Hyderabad','Madhapur',17.4483,78.3915,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','Creative','New',true,25),
('Maruti Suzuki Fronx','Maruti Suzuki','Cars','Delta+','Petrol','Automatic','/images/fronx.webp',980000,25000,10,0,45,'Hyderabad','Kondapur',17.4621,78.3561,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','Delta+','New',true,25),
('Honda City','Honda','Cars','VX','Petrol','CVT','/images/city.webp',1590000,38000,8,0,60,'Hyderabad','Secunderabad',17.4399,78.4983,'Local buyers comparing options and looking for a written group quotation. Each buyer decides and pays the seller directly.','Recruiting','Flexible','VX','New',true,25);