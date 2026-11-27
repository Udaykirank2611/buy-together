-- Apply in filename order on the existing BuyTogether schema.
begin;
create schema if not exists room_internal;
revoke all on schema room_internal from public, anon, authenticated;
create table public.room_settings (
 singleton boolean primary key default true check(singleton), expiry_days integer not null default 60 check(expiry_days between 7 and 365),
 categories text[] not null, amenities text[] not null
);
insert into public.room_settings values(true,60,
 array['Apartment','Independent house','Villa','PG','Hostel','Studio apartment','Other'],
 array['Fully furnished','Semi-furnished','Unfurnished','Air conditioning','Wi-Fi','Washing machine','Refrigerator','Geyser','Kitchen','Bed','Wardrobe','Attached bathroom','Balcony','Power backup','Lift','Security','CCTV in common areas','Bike parking','Car parking','Drinking water','Gym','Swimming pool']);
create table public.room_listings (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles on delete cascade,
 status text not null default 'draft' check(status in ('draft','pending_review','published','paused','filled','expired','rejected','archived')),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=65536),
 last_public_data jsonb, last_published_rent bigint,
 rent_paise bigint not null default 0 check(rent_paise>=0), monthly_paise bigint not null default 0 check(monthly_paise>=0),
 deposit_paise bigint not null default 0 check(deposit_paise>=0),
 latitude numeric(5,2) check(latitude between -90 and 90), longitude numeric(6,2) check(longitude between -180 and 180),
 vacancies integer not null default 1 check(vacancies between 0 and 100),
 review_note text not null default '', expires_at timestamptz, reminded_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check((latitude is null)=(longitude is null))
);
create index room_discovery_recent on public.room_listings(created_at desc,id) where status='published' and vacancies>0;
create index room_discovery_location on public.room_listings(latitude,longitude) where status='published';
create index room_discovery_rent on public.room_listings(rent_paise) where status='published';
create index room_discovery_city on public.room_listings(lower(data#>>'{location,city}'),lower(data#>>'{location,locality}'));
create index room_owner on public.room_listings(owner_id,updated_at desc);
create index room_expiry on public.room_listings(expires_at) where status='published';
-- A private revision must never leak through an existing interest or saved listing.
create function room_internal.remember_published() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='published' or (new.status='filled' and old.status='published') then new.last_public_data:=new.data; end if;
 return new;
end $$;
create trigger room_public_snapshot before update on public.room_listings for each row execute function room_internal.remember_published();
create table public.room_preferences(user_id uuid primary key references public.profiles on delete cascade, preferences jsonb not null default '{}');
create table public.room_saved_listings(user_id uuid references public.profiles on delete cascade, listing_id uuid references public.room_listings on delete cascade, primary key(user_id,listing_id));
create index room_saved_by_listing on public.room_saved_listings(listing_id);
create table public.room_listing_views(user_id uuid references public.profiles on delete cascade, listing_id uuid references public.room_listings on delete cascade,
 viewed_on date not null default current_date, last_seen timestamptz not null default now(), primary key(user_id,listing_id,viewed_on));
create index room_views_by_listing on public.room_listing_views(listing_id);
create table public.room_interests (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null references public.room_listings on delete cascade,
 requester_id uuid not null references public.profiles on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined','withdrawn','expired')),
 move_in date not null, duration text not null check(length(duration) between 1 and 100), occupation text not null check(length(occupation)<=100),
 introduction text not null default '' check(length(introduction)<=2000), message text not null default '' check(length(message)<=2000),
 conversation_id uuid unique references public.conversations on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index room_one_active_interest on public.room_interests(listing_id,requester_id) where status in ('pending','accepted');
create index room_interest_owner_lookup on public.room_interests(listing_id,status);
create index room_interest_applicant on public.room_interests(requester_id,created_at desc);
-- Existing message membership policies protect these threads. Each thread belongs to one accepted request.
alter table public.conversations drop constraint conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check check(kind in ('direct','offer','group','room'));
create function room_internal.guard_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.conversations c where c.id=new."conversationId" and c.kind='room') and not exists(
  select 1 from public.room_interests i join public.room_listings l on l.id=i.listing_id
  where i.conversation_id=new."conversationId" and i.status='accepted' and new."senderId" in(i.requester_id,l.owner_id)
 ) then raise exception 'This room connection is closed.'; end if;
 return new;
end $$;
create trigger room_message_connection before insert on public.messages for each row execute function room_internal.guard_message();
-- Listings, interests, contact preferences and views have no direct client grants. Public projections and all writes go through scoped RPCs.
do $$declare t text; begin foreach t in array array['room_listings','room_preferences','room_saved_listings','room_listing_views','room_interests','room_settings'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop; end $$;
create function public.room_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('categories',categories,'amenities',amenities) from public.room_settings where singleton
$$;
revoke all on function public.room_catalog() from public;
grant execute on function public.room_catalog() to anon,authenticated;
commit;
