-- Use an isolated test project with a signed-in test buyer and no registered phones.
begin;
-- Roll back all rows, schedules and function stubs. This test never contacts Expo.
create or replace function split_private.expo_request(receipts boolean,payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if receipts then
    if payload#>>'{ids,0}' <> 'test-ticket' then raise exception 'Receipt request mismatch'; end if;
    return '{"test-ticket":{"status":"ok"}}'::jsonb;
  end if;
  if (payload#>>'{0,to}') is distinct from 'ExpoPushToken[rollback_only_12345]'
    or (payload#>>'{0,data,noticeId}') is distinct from current_setting('test.notice')
    or payload::text like '%PRIVATE_BODY%' or payload::text like '%dashboard%' or jsonb_array_length(payload)<>1
    then raise exception 'Push privacy check failed'; end if;
  if current_setting('test.offline',true)='yes' then return null; end if;
  if current_setting('test.invalid',true)='yes' then return '[{"status":"error","details":{"error":"DeviceNotRegistered"}}]'::jsonb; end if;
  return '[{"status":"ok","id":"test-ticket"}]'::jsonb;
end $$;

do $test$
declare sid uuid; actor uuid; msg uuid;
begin
  if exists(select 1 from split_private.mobile_devices) then raise exception 'Only run in an empty test setup'; end if;
  select s.id,s.user_id into sid,actor from auth.sessions s join public.profiles p on p.id=s.user_id left join public.user_preferences u on u."userId"=p.id where p.status='active' and (s.not_after is null or s.not_after>now()) and u.preferences->'notifications' is distinct from 'false'::jsonb limit 1;
  if actor is null then raise exception 'A test session is required'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',gen_random_uuid())::text,true);
  begin
    perform public.market_action('mobile_device','{"token":"ExpoPushToken[rollback_only_12345]"}'::jsonb);
    raise exception 'Invalid session accepted' using errcode='22023';
  exception when raise_exception then if sqlerrm not like 'A current sign-in%' then raise; end if; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',sid)::text,true);
  perform public.market_action('mobile_device','{"token":"ExpoPushToken[rollback_only_12345]"}'::jsonb);
  perform public.market_action('mobile_device','{"token":"ExpoPushToken[rollback_only_12345]"}'::jsonb);
  if not exists(select from split_private.mobile_devices where user_id=actor and session_id=sid) then raise exception 'Registration failed'; end if;
  if (select count(*) from cron.job where jobname='dealationship-notifications')<>1 then raise exception 'Scheduling failed'; end if;
  insert into public.notifications("userId",title,body,link) values(actor,'Split offer updated','PRIVATE_BODY','/dashboard') returning id into msg;
  perform set_config('test.notice',msg::text,true);
  perform set_config('test.offline','yes',true);
  perform split_private.send_mobile_alerts();
  if not exists(select from split_private.mobile_queue where notice_id=msg and attempts=1 and due_at>now()) then raise exception 'Retry check failed'; end if;
  perform set_config('test.offline','no',true);
  update split_private.mobile_queue set due_at=now() where notice_id=msg;
  perform split_private.send_mobile_alerts();
  if not exists(select from split_private.mobile_queue where notice_id=msg and ticket='test-ticket' and due_at>now()) then raise exception 'Ticket check failed'; end if;
  update split_private.mobile_queue set due_at=now() where notice_id=msg;
  perform split_private.send_mobile_alerts();
  if exists(select from split_private.mobile_queue) then raise exception 'Receipt check failed'; end if;
  insert into public.notifications("userId",title,body,link) values(actor,'New message','PRIVATE_BODY','/dashboard') returning id into msg;
  perform public.market_action('notice_read',jsonb_build_object('id',msg));
  perform split_private.send_mobile_alerts();
  if exists(select from split_private.mobile_queue) then raise exception 'Read notification sent'; end if;
  insert into public.notifications("userId",title,body,link) values(actor,'New message','PRIVATE_BODY','/dashboard') returning id into msg;
  perform set_config('test.notice',msg::text,true);
  perform set_config('test.invalid','yes',true);
  perform split_private.send_mobile_alerts();
  if exists(select from split_private.mobile_devices) or exists(select from split_private.mobile_queue) then raise exception 'Invalid device not removed'; end if;
  perform public.market_action('mobile_device','{"token":"ExpoPushToken[rollback_only_12345]"}'::jsonb);
  perform public.market_action('mobile_device','{"enabled":false}'::jsonb);
  if exists(select from split_private.mobile_devices) then raise exception 'Unregister failed'; end if;
end $test$;
select true as tests_passed,has_table_privilege('anon','split_private.mobile_devices','select') as anon_tokens,
has_table_privilege('authenticated','split_private.mobile_devices','select') as user_tokens,has_function_privilege('authenticated','split_private.send_mobile_alerts()','execute') as client_send;
rollback;
