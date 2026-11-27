begin;

create table public.feature_flags (
  key text primary key,
  enabled boolean not null,
  updated_at timestamptz not null default now()
);
insert into public.feature_flags(key, enabled) values
  ('travel.landing',true),('travel.waitlist',true),('travel.trip_creation',false),
  ('travel.trip_joining',false),('travel.booking',false),('travel.payments',false),('travel.marketplace',false);
alter table public.feature_flags enable row level security;
revoke all on public.feature_flags from public, anon, authenticated;
grant select on public.feature_flags to anon, authenticated;
create policy travel_visible_flags on public.feature_flags for select to anon, authenticated using (key like 'travel.%');

create table public.travel_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  email text not null unique check (email = lower(trim(email)) and length(email) between 3 and 254),
  interests text[] not null default '{}',
  destinations text[] not null default '{}',
  consent boolean not null,
  consent_version text not null default 'travel-launch-v1',
  created_at timestamptz not null default now(),
  consent_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check (consent = (withdrawn_at is null)),
  check (interests <@ array['Solo travel companions','Group trips','Weekend trips','Road trips','Budget travel','Adventure travel','Luxury travel','Domestic travel','International travel']::text[] and cardinality(interests)<=9),
  check (destinations <@ array['Goa','Manali','Coorg','Ooty','Kerala','Rajasthan','Kashmir','Ladakh','Andaman Islands','Meghalaya']::text[] and cardinality(destinations)<=10)
);
create index travel_waitlist_created on public.travel_waitlist(created_at);
alter table public.travel_waitlist enable row level security;
revoke all on public.travel_waitlist from public, anon, authenticated;
grant select on public.travel_waitlist to authenticated;
create policy travel_waitlist_own_or_admin on public.travel_waitlist for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create schema if not exists travel_private;
revoke all on schema travel_private from public, anon, authenticated;
create table travel_private.mail_challenges (
  digest text primary key check (digest ~ '^[a-f0-9]{64}$'),
  email text not null,
  action text not null check (action in ('subscribe','unsubscribe')),
  interests text[] not null,
  destinations text[] not null,
  expires_at timestamptz not null
);
create index travel_mail_expiry on travel_private.mail_challenges(expires_at);
create table travel_private.mail_limits (
  scope text primary key,
  window_start timestamptz not null,
  requests int not null
);
revoke all on all tables in schema travel_private from public, anon, authenticated;

create function travel_private.require_waitlist() returns void language plpgsql set search_path='' as $$
begin
  if not exists (select 1 from public.feature_flags where key='travel.waitlist' and enabled) then
    raise exception 'The travel waitlist is closed.';
  end if;
end $$;

-- Only an authenticated verified address or a redeemed mail challenge reaches this function.
create function travel_private.subscribe(who uuid, addr text, selected text[], places text[])
returns void language plpgsql set search_path='' as $$
begin
  perform travel_private.require_waitlist();
  perform pg_advisory_xact_lock(hashtextextended(addr,0));
  if who is not null then
    -- After an account email change, retire the old address before binding the verified address.
    update public.travel_waitlist set user_id=null, consent=false, withdrawn_at=now()
      where user_id=who and email<>addr;
  end if;
  insert into public.travel_waitlist(email,user_id,interests,destinations,consent)
    values(addr,who,selected,places,true)
    on conflict(email) do update set user_id=coalesce(excluded.user_id,public.travel_waitlist.user_id),
      consent=true, withdrawn_at=null, consent_at=now(), interests=excluded.interests, destinations=excluded.destinations;
end $$;

create function public.travel_member_signup(p_interests text[],p_destinations text[],p_consent boolean)
returns void language plpgsql security definer set search_path='' as $$
declare addr text;
begin
  if not public.is_active() then raise exception 'Sign in with an active account.'; end if;
  if p_consent is not true then raise exception 'Consent is required.'; end if;
  select lower(trim(email)) into addr from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if addr is null then raise exception 'Verify an email address on your account first.'; end if;
  perform public.rate_limit(auth.uid(),'travel_signup',20,3600);
  perform travel_private.subscribe(auth.uid(),addr,p_interests,p_destinations);
  delete from travel_private.mail_challenges where email=addr;
end $$;

create function public.travel_member_unsubscribe() returns void language plpgsql security definer set search_path='' as $$
declare addr text;
begin
  if auth.uid() is null then raise exception 'Sign in to manage your registration.'; end if;
  update public.travel_waitlist set consent=false, withdrawn_at=now() where user_id=auth.uid() and consent returning email into addr;
  delete from travel_private.mail_challenges where email=addr;
end $$;

-- Only the server email handler can create challenges. A limited set of keys handles cleanup without retaining IP addresses.
create function public.travel_prepare_email(p_email text,p_action text,p_digest text,p_ip_digest text,p_interests text[],p_destinations text[],p_consent boolean)
returns void language plpgsql security definer set search_path='' as $$
declare addr text=lower(trim(p_email)); bucket timestamptz=date_trunc('hour',now()); scope_key text; hits int;
begin
  if p_action='subscribe' then
    perform travel_private.require_waitlist();
    if p_consent is not true then raise exception 'Consent is required.'; end if;
  end if;
  if p_action not in ('subscribe','unsubscribe') or length(addr)>254 or addr !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if p_ip_digest !~ '^[a-f0-9]{64}$' then raise exception 'Invalid request.'; end if;
  delete from travel_private.mail_challenges where expires_at < now();
  delete from travel_private.mail_limits where window_start < bucket - interval '2 hours';
  foreach scope_key in array array['ip:'||p_ip_digest,'email:'||addr] loop
    insert into travel_private.mail_limits(scope,window_start,requests) values(scope_key,bucket,1)
      on conflict(scope) do update set window_start=bucket, requests=case when mail_limits.window_start=bucket then mail_limits.requests+1 else 1 end
      returning requests into hits;
    if hits > (case when scope_key like 'ip:%' then 30 else 4 end) then raise exception 'Too many requests. Try again later.'; end if;
  end loop;
  insert into travel_private.mail_challenges(digest,email,action,interests,destinations,expires_at)
    values(p_digest,addr,p_action,p_interests,p_destinations,now()+interval '30 minutes');
end $$;

create function public.travel_redeem_email(p_digest text,p_action text)
returns void language plpgsql security definer set search_path='' as $$
declare ch travel_private.mail_challenges%rowtype;
begin
  select * into ch from travel_private.mail_challenges where digest=p_digest and action=p_action and expires_at>now();
  if not found then raise exception 'This link has expired or was already used.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(ch.email,0));
  delete from travel_private.mail_challenges where digest=p_digest and expires_at>now();
  if not found then raise exception 'This link has expired or was already used.'; end if;
  delete from travel_private.mail_challenges where email=ch.email;
  if ch.action='subscribe' then
    perform travel_private.subscribe(null,ch.email,ch.interests,ch.destinations);
  else
    update public.travel_waitlist set consent=false, withdrawn_at=now() where email=ch.email and consent;
  end if;
end $$;

create function public.travel_admin_stats() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required.' using errcode='42501'; end if;
  return jsonb_build_object(
    'total',(select count(*) from public.travel_waitlist),
    'new',(select count(*) from public.travel_waitlist where created_at>=now()-interval '7 days'),
    'active',(select count(*) from public.travel_waitlist where consent),
    'withdrawn',(select count(*) from public.travel_waitlist where not consent),
    'days',(select coalesce(jsonb_object_agg(day,n),'{}') from (select (created_at at time zone 'Asia/Kolkata')::date as day,count(*) n from public.travel_waitlist group by 1) a),
    'interests',(select coalesce(jsonb_object_agg(k,n),'{}') from (select k,count(*) n from public.travel_waitlist cross join lateral unnest(interests) k where consent group by k) a),
    'destinations',(select coalesce(jsonb_object_agg(k,n),'{}') from (select k,count(*) n from public.travel_waitlist cross join lateral unnest(destinations) k where consent group by k) a)
  );
end $$;

revoke all on all functions in schema travel_private from public, anon, authenticated;
revoke all on function public.travel_member_signup(text[],text[],boolean),public.travel_member_unsubscribe(),public.travel_admin_stats() from public,anon;
grant execute on function public.travel_member_signup(text[],text[],boolean),public.travel_member_unsubscribe(),public.travel_admin_stats() to authenticated;
revoke all on function public.travel_prepare_email(text,text,text,text,text[],text[],boolean),public.travel_redeem_email(text,text) from public,anon,authenticated;
grant execute on function public.travel_prepare_email(text,text,text,text,text[],text[],boolean),public.travel_redeem_email(text,text) to service_role;
commit;
