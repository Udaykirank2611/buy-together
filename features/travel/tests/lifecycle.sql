-- Run against an isolated local database containing the marketplace and travel migrations.
-- psql -v ON_ERROR_STOP=1 -f features/travel/tests/lifecycle.sql
begin;

insert into auth.users(id,email,email_confirmed_at) values
 ('138ca242-73e2-4660-bf71-66f315163401','travel-member@example.invalid',now()),
 ('138ca242-73e2-4660-bf71-66f315163402','travel-other@example.invalid',now()),
 ('138ca242-73e2-4660-bf71-66f315163403','travel-admin@example.invalid',now()),
 ('138ca242-73e2-4660-bf71-66f315163404','travel-unverified@example.invalid',null);
insert into public.user_roles("userId",role) values ('138ca242-73e2-4660-bf71-66f315163403','admin');

set local role anon;
do $$begin
  assert (select count(*) from public.feature_flags where key like 'travel.%' and enabled)=2;
  assert (select count(*) from public.feature_flags where key in ('travel.trip_creation','travel.trip_joining','travel.booking','travel.payments','travel.marketplace') and not enabled)=5;
  assert not has_table_privilege('public.travel_waitlist','select');
  assert not has_function_privilege('public.travel_prepare_email(text,text,text,text,text[],text[],boolean)','execute');
  assert not has_function_privilege('public.travel_redeem_email(text,text)','execute');
  assert not has_function_privilege('public.travel_admin_stats()','execute');
end$$;

set local role service_role;
select public.travel_prepare_email('TRAVEL-MEMBER@example.invalid','subscribe',repeat('a',64),repeat('1',64),array['Road trips'],array['Goa'],true);
reset role;
do $$begin
  assert not exists(select from public.travel_waitlist where email='travel-member@example.invalid');
end$$;
set local role service_role;
select public.travel_redeem_email(repeat('a',64),'subscribe');
do $$begin
  begin perform public.travel_redeem_email(repeat('a',64),'subscribe'); raise exception 'link replayed'; exception when raise_exception then if sqlerrm not like '%already used%' then raise; end if; end;
end$$;

set local role authenticated;
select set_config('request.jwt.claim.sub','138ca242-73e2-4660-bf71-66f315163401',true);
select public.travel_member_signup(array['Group trips'],array['Coorg'],true);
select public.travel_member_signup(array['Group trips'],array['Coorg'],true);
do $$begin
  assert (select count(*) from public.travel_waitlist)=1;
  assert (select email='travel-member@example.invalid' and user_id=auth.uid() and consent and interests=array['Group trips'] from public.travel_waitlist);
  assert not has_table_privilege('public.travel_waitlist','update');
  assert not has_function_privilege('public.travel_redeem_email(text,text)','execute');
  begin perform public.travel_admin_stats(); raise exception 'admin stats exposed'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','138ca242-73e2-4660-bf71-66f315163402',true);
do $$begin
  assert (select count(*) from public.travel_waitlist)=0;
  begin perform public.travel_member_signup('{}','{}',false); raise exception 'accepted without consent'; exception when raise_exception then if sqlerrm<>'Consent is required.' then raise; end if; end;
end$$;
select set_config('request.jwt.claim.sub','138ca242-73e2-4660-bf71-66f315163404',true);
do $$begin
  begin perform public.travel_member_signup('{}','{}',true); raise exception 'accepted unverified user'; exception when raise_exception then if sqlerrm not like 'Verify an email%' then raise; end if; end;
end$$;

set local role service_role;
select public.travel_prepare_email('guest-travel@example.invalid','subscribe',repeat('b',64),repeat('2',64),'{}',array['Kashmir'],true);
select public.travel_redeem_email(repeat('b',64),'subscribe');
select public.travel_prepare_email('guest-travel@example.invalid','unsubscribe',repeat('c',64),repeat('2',64),'{}','{}',false);
do $$begin
  begin perform public.travel_redeem_email(repeat('c',64),'subscribe'); raise exception 'wrong action permitted'; exception when raise_exception then if sqlerrm not like '%already used%' then raise; end if; end;
end$$;
select public.travel_redeem_email(repeat('c',64),'unsubscribe');
select public.travel_prepare_email('guest-travel@example.invalid','subscribe',repeat('d',64),repeat('2',64),'{}','{}',true);
select public.travel_prepare_email('guest-travel@example.invalid','subscribe',repeat('e',64),repeat('2',64),'{}','{}',true);
do $$begin
  begin perform public.travel_prepare_email('guest-travel@example.invalid','subscribe',repeat('f',64),repeat('2',64),'{}','{}',true); raise exception 'email rate limit missed'; exception when raise_exception then if sqlerrm not like 'Too many requests%' then raise; end if; end;
end$$;
reset role;
update travel_private.mail_challenges set expires_at=now()-interval '1 second' where digest=repeat('d',64);
set local role service_role;
do $$begin
  begin perform public.travel_redeem_email(repeat('d',64),'subscribe'); raise exception 'expired link accepted'; exception when raise_exception then if sqlerrm not like '%expired%' then raise; end if; end;
end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','138ca242-73e2-4660-bf71-66f315163403',true);
do $$declare stats jsonb;begin
  stats=public.travel_admin_stats();
  assert (stats->>'total')::int>=2 and (stats->>'new')::int>=2;
  assert (stats->'interests'->>'Group trips')::int>=1;
  assert (stats->'destinations'->>'Coorg')::int>=1;
  assert (select not consent and withdrawn_at is not null from public.travel_waitlist where email='guest-travel@example.invalid');
end$$;

reset role;
update public.feature_flags set enabled=false where key='travel.waitlist';
set local role authenticated;
select set_config('request.jwt.claim.sub','138ca242-73e2-4660-bf71-66f315163401',true);
do $$begin
  begin perform public.travel_member_signup('{}','{}',true); raise exception 'disabled waitlist accepted signup'; exception when raise_exception then if sqlerrm<>'The travel waitlist is closed.' then raise; end if; end;
end$$;
select public.travel_member_unsubscribe();
do $$begin assert (select not consent and withdrawn_at is not null from public.travel_waitlist); end$$;
rollback;
