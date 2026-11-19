-- All amounts are INR. All timestamps are UTC instants. Public coordinates describe stores or localities.
begin;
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
 id uuid primary key default gen_random_uuid(), "ownerId" uuid not null references public.profiles on delete cascade,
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
 insert into profiles(id,name,city) values(new.id,left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),nullif(trim(new.raw_user_meta_data->>'full_name'),''),'New shopper'),120),left(coalesce(nullif(trim(new.raw_user_meta_data->>'city'),''),'Hyderabad'),100));
 insert into user_preferences("userId",state,interests) values(new.id,left(coalesce(new.raw_user_meta_data->>'state',''),100),array(select jsonb_array_elements_text(case when jsonb_typeof(new.raw_user_meta_data->'interests')='array' then new.raw_user_meta_data->'interests' else '[]'::jsonb end)));
 return new;
end $$;
create trigger auth_user_profile after insert on auth.users for each row execute function public.bootstrap_profile();
-- Provision accounts that already exist when this application is installed.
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
commit;
