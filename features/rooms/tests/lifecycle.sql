-- psql -v ON_ERROR_STOP=1 -f features/rooms/tests/lifecycle.sql (isolated QA database)
\set ON_ERROR_STOP on
begin;
create function pg_temp.check_that(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Failed: %',label; end if; end $$;
create function pg_temp.denied(stmt text) returns boolean language plpgsql as $$
begin execute stmt;return false;exception when others then return true;end $$;
\set owner '10000000-0000-4000-a000-000000000001'
\set applicant '10000000-0000-4000-a000-000000000002'
\set outsider '10000000-0000-4000-a000-000000000003'
\set moderator '10000000-0000-4000-a000-000000000004'
insert into auth.users(id,email,raw_user_meta_data) values
 (:'owner','poster@example.test','{"name":"Poster"}'),(:'applicant','applicant@example.test','{"name":"Applicant"}'),
 (:'outsider','member@example.test','{"name":"Other member"}'),(:'moderator','reviewer@example.test','{"name":"Reviewer"}');
insert into public.user_roles values(:'moderator','admin');
insert into storage.objects(bucket_id,name) values('listing-images',:'owner'||'/cover.jpeg');
select '{"basic":{"type":"have_room","title":"Room by the metro","description":"Sunny private room with shared meals.","propertyType":"Apartment","bhk":"2BHK","roomType":"Private","vacancies":1,"currentOccupants":1,"roommatesRequired":1,"availableFrom":"2028-01-01","durationMonths":6,"houseRules":"Quiet after ten"},"location":{"state":"Telangana","city":"Hyderabad","locality":"Gachibowli","pin":"500032","landmark":"Library","metro":"","workplace":"","lat":17.44271,"lng":78.34809},"preferences":{"roommate":"Female","occupation":"Any","minAge":null,"maxAge":null,"food":"","smoking":"","alcohol":"","pets":"","cleanliness":"","household":"","workFromHome":"","nightShift":"","cooking":"","guests":"","required":[],"sharedAccommodation":true},"costs":{"split":"equal","occupants":2,"rentPaise":1400000,"depositPaise":3000000,"customRentPaise":0,"customDepositPaise":0,"minBudgetPaise":0,"maxBudgetPaise":0,"maxDepositPaise":0,"targetMonthlyPaise":0,"expenses":[{"key":"wifi","mode":"shared","amountPaise":99999,"estimated":false},{"key":"brokerage","mode":"fixed","amountPaise":200000,"estimated":false}]},"amenities":["Wi-Fi"],"photos":["/api/public/media/listing-images/10000000-0000-4000-a000-000000000001/cover.jpeg"],"confirmed":true}'::jsonb as form \gset
set local role authenticated;
select set_config('request.jwt.claim.sub',:'owner',true);
select trim(both '"' from public.room_action('save_listing',jsonb_build_object('intent','draft','data',:'form'::jsonb))::text) listing \gset
select pg_temp.check_that(public.room_get(:'listing')->>'status'='draft','owner sees draft');
select public.room_action('save_listing',jsonb_build_object('id',:'listing','intent','publish','data',:'form'::jsonb));
select pg_temp.check_that(public.room_get(:'listing')->>'status'='pending_review','listed for moderation');
select set_config('request.jwt.claim.sub',:'outsider',true);
select pg_temp.check_that(public.room_get(:'listing') is null,'private draft');
select pg_temp.check_that(pg_temp.denied(format('select public.room_action(''delete'',%L)',jsonb_build_object('id',:'listing'))),'foreign deletion denied');
select pg_temp.check_that(pg_temp.denied('select * from public.room_interests'),'direct interest access denied');
select pg_temp.check_that(pg_temp.denied('select public.room_admin_dashboard()'),'non-admin review denied');
select pg_temp.check_that(pg_temp.denied(format('select public.room_moderate(''approve'',%L)',jsonb_build_object('id',:'listing'))),'foreign approval denied');
select set_config('request.jwt.claim.sub',:'moderator',true);
select public.room_moderate('approve',jsonb_build_object('id',:'listing'));
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.check_that((public.room_get(:'listing')#>>'{data,location,lat}')::numeric=17.44,'public coordinate precision');
select pg_temp.check_that(not (public.room_get(:'listing') ? 'review_note'),'public moderation notes hidden');
select pg_temp.check_that(exists(select 1 from public.room_search('{"q":"metro Gachibowli","lat":17.44,"lng":78.35,"radiusKm":1,"gender":"Female","maxRent":700000,"maxMonthly":750000,"maxDeposit":1500000,"amenities":["Wi-Fi"]}') r where r->>'id'=:'listing'),'location, gender and individual costs');
select pg_temp.check_that(not exists(select 1 from public.room_search('{"maxMonthly":749999}') r where r->>'id'=:'listing'),'monthly cost rounds shared expense to paise');
select pg_temp.check_that(not exists(select 1 from public.room_search('{"gender":"Male"}') r where r->>'id'=:'listing'),'roommate filter');
set local role authenticated;
select set_config('request.jwt.claim.sub',:'applicant',true);
select public.room_action('preferences','{"preferences":{"city":"Hyderabad","localities":"Gachibowli","budgetPaise":800000,"roomType":"Private","share":false}}');
select pg_temp.check_that(public.room_get(:'listing')->>'match_label'='Strong match','match explanations use explicit profile');
select public.room_action('view',jsonb_build_object('id',:'listing'));
select public.room_action('view',jsonb_build_object('id',:'listing'));
select public.room_action('save',jsonb_build_object('id',:'listing','saved',true));
select jsonb_build_object('id',:'listing','moveIn',current_date+4,'duration',6,'occupation','Student','introduction','Hello') request \gset
select trim(both '"' from public.room_action('interest',:'request')::text) interest \gset
select pg_temp.check_that(pg_temp.denied(format('select public.room_action(''interest'',%L)',:'request')),'duplicate request rejected');
select pg_temp.check_that(public.room_dashboard()#>>'{sent,0,id}'=:'interest','own interest visible');
select set_config('request.jwt.claim.sub',:'owner',true);
select pg_temp.check_that(exists(select 1 from public.notifications where title='New room interest'),'poster notified');
select pg_temp.check_that(public.room_dashboard()#>>'{listings,0,views}'='1','repeat views counted once per day');
select pg_temp.check_that(public.room_dashboard()#>'{received,0,shared_preferences}'='{}'::jsonb,'unshared profile stays private');
select trim(both '"' from public.room_action('respond',jsonb_build_object('id',:'interest','decision','accepted'))::text) thread \gset
select pg_temp.check_that(public.room_get(:'listing')#>>'{data,basic,vacancies}'='1','acceptance leaves occupancy separate');
select public.market_action('message',jsonb_build_object('id',:'thread','body','Is a visit possible?'));
select set_config('request.jwt.claim.sub',:'applicant',true);
select pg_temp.check_that(exists(select 1 from public.messages where "conversationId"=:'thread'),'member reads message');
select public.market_action('message',jsonb_build_object('id',:'thread','body','Yes, tomorrow.'));
select pg_temp.check_that(public.room_chat_context(:'thread')->>'id'=:'listing','room chat context');
select set_config('request.jwt.claim.sub',:'outsider',true);
select pg_temp.check_that(not exists(select 1 from public.messages where "conversationId"=:'thread') and public.room_chat_context(:'thread') is null,'outsider cannot read chat or context');
select pg_temp.check_that(pg_temp.denied(format('select public.market_action(''message'',%L)',jsonb_build_object('id',:'thread','body','hello'))),'outsider cannot send');
select set_config('request.jwt.claim.sub',:'owner',true);
select public.room_action('status',jsonb_build_object('id',:'listing','status','filled'));
select pg_temp.check_that(not exists(select 1 from public.room_search('{}') r where r->>'id'=:'listing'),'filled listing removed');
select set_config('request.jwt.claim.sub',:'applicant',true);
select pg_temp.check_that(exists(select 1 from public.notifications where title='A saved room has been filled'),'saved room filled notification');
select public.room_action('respond',jsonb_build_object('id',:'interest','decision','withdrawn'));
select pg_temp.check_that(pg_temp.denied(format('select public.market_action(''message'',%L)',jsonb_build_object('id',:'thread','body','hi'))),'closed room thread rejects sends');
select set_config('request.jwt.claim.sub',:'owner',true);
select public.room_action('status',jsonb_build_object('id',:'listing','status','published','vacancies',1));
select pg_temp.check_that(public.room_get(:'listing')->>'status'='pending_review','reopening goes through moderation');
select public.room_action('save_listing',jsonb_build_object('id',:'listing','intent','draft','data',jsonb_set(:'form'::jsonb,'{basic,title}','"Private revision"')));
select set_config('request.jwt.claim.sub',:'applicant',true);
select pg_temp.check_that(public.room_chat_context(:'thread')->>'title'='Room by the metro' and public.room_dashboard()#>>'{sent,0,title}'='Room by the metro','private revisions never leak via historical chats or interests');
select set_config('request.jwt.claim.sub',:'moderator',true);
select pg_temp.check_that((public.room_admin_dashboard()->'counts'->>'total')::int>=1,'real admin metrics available');
rollback;
\echo Room Sharing lifecycle passed
