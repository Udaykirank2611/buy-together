-- Use the current Supabase session to identify a phone. The client supplies only the Expo token.
begin;
create extension if not exists http with schema extensions;
create table split_private.mobile_devices (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  refreshed_at timestamptz not null default now()
);
create index mobile_devices_user on split_private.mobile_devices(user_id,refreshed_at);
alter table split_private.mobile_devices enable row level security;
revoke all on split_private.mobile_devices from public,anon,authenticated,service_role;

alter function split_private.dispatch(text,jsonb) rename to dispatch_before_devices;
revoke all on function split_private.dispatch_before_devices(text,jsonb) from public,anon,authenticated,service_role;
create function split_private.dispatch(action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  sid uuid;
  device text;
begin
  if action is distinct from 'mobile_device' then
    return split_private.dispatch_before_devices(action,payload);
  end if;
  sid := (auth.jwt()->>'session_id')::uuid;
  if actor is null or not exists (
    select 1 from auth.sessions where id=sid and user_id=actor and (not_after is null or not_after>now())
  ) then raise exception 'A current sign-in is required.'; end if;
  if payload->>'enabled'='false' then
    delete from split_private.mobile_devices where session_id=sid and user_id=actor;
    return 'null'::jsonb;
  end if;
  device := payload->>'token';
  if public.is_active() is not true or device is null or length(device)>255
    or device !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,220}\]$' then
    raise exception 'Invalid device registration.';
  end if;
  perform public.rate_limit(actor,'mobile_device',60,3600);
  -- A new sign-in on the same phone cancels any undelivered alerts for the previous account.
  delete from split_private.mobile_devices where (session_id=sid and token<>device) or (session_id<>sid and token=device);
  insert into split_private.mobile_devices(session_id,user_id,token) values(sid,actor,device)
    on conflict(session_id) do update set refreshed_at=now() where split_private.mobile_devices.token=excluded.token;
  if not found then raise exception 'Device registration changed. Please retry.'; end if;
  if not exists (select 1 from cron.job where jobname='dealationship-notifications' and username=current_user) then
    perform cron.schedule('dealationship-notifications','15 seconds','select split_private.send_mobile_alerts()');
  end if;
  return 'null'::jsonb;
end $$;
revoke all on function split_private.dispatch(text,jsonb) from public,anon;
grant execute on function split_private.dispatch(text,jsonb) to authenticated,service_role;

-- Queue references only. Delivery and retries run outside the transaction creating a notice.
create table split_private.mobile_queue (
  id bigint generated always as identity primary key,
  session_id uuid not null references split_private.mobile_devices(session_id) on delete cascade,
  notice_id uuid not null references public.notifications(id) on delete cascade,
  ticket text,
  attempts integer not null default 0,
  due_at timestamptz not null default now(),
  unique (notice_id,session_id)
);
create index mobile_queue_session on split_private.mobile_queue(session_id);
create index mobile_queue_due on split_private.mobile_queue(due_at);
alter table split_private.mobile_queue enable row level security;
revoke all on split_private.mobile_queue from public,anon,authenticated,service_role;

create function split_private.queue_mobile_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.read and new.title <> 'Room interest accepted' and coalesce(new.link,'') not like '/dashboard/rooms%' then
    insert into split_private.mobile_queue(session_id,notice_id)
      select session_id,new.id from split_private.mobile_devices
      where user_id=new."userId" and refreshed_at>now()-interval '45 days'
      order by refreshed_at desc limit 10;
  end if;
  return new;
exception when others then
  raise warning 'Could not queue a mobile alert (%)',sqlstate;
  return new;
end $$;
revoke all on function split_private.queue_mobile_alert() from public,anon,authenticated,service_role;
create trigger queue_mobile_alert after insert on public.notifications
  for each row execute function split_private.queue_mobile_alert();

-- Separate the HTTP transport from delivery logic so transactional tests can use a local stub.
create function split_private.expo_request(receipts boolean, payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare response extensions.http_response;
begin
  select * into response from extensions.http_post(
    ('https://exp.host/--/api/v2/push/' || case when receipts then 'getReceipts' else 'send' end)::varchar,
    payload::text::varchar,'application/json'::varchar);
  if response.status=200 then return (response.content::jsonb)->'data'; end if;
  raise warning 'Expo returned HTTP %',response.status;
  return null;
exception when others then
  raise warning 'Expo delivery unavailable (%)',sqlstate;
  return null;
end $$;
revoke all on function split_private.expo_request(boolean,jsonb) from public,anon,authenticated,service_role;

-- Called by the first registration's fixed cron job. One batch per phase, serialized across workers.
create function split_private.send_mobile_alerts()
returns void language plpgsql set search_path = '' as $$
declare
  receipts boolean; batch bigint[]; messages jsonb; answer jsonb; item jsonb;
  delivery split_private.mobile_queue%rowtype; i int;
begin
  if not pg_try_advisory_xact_lock(hashtext('dealationship-mobile-delivery')) then return; end if;
  delete from split_private.mobile_devices where refreshed_at<=now()-interval '45 days';
  if not exists(select from split_private.mobile_queue where due_at<=now()) then return; end if;
  delete from split_private.mobile_queue q where due_at<=now() and not exists (
    select from split_private.mobile_devices d join public.notifications n on n."userId"=d.user_id
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
    join public.profiles p on p.id=d.user_id and p.status='active'
    where d.session_id=q.session_id and n.id=q.notice_id
      and d.refreshed_at>now()-interval '45 days'
      and n."createdAt">now()-interval '24 hours' and (not n.read or q.ticket is not null)
      and (s.not_after is null or s.not_after>now())
      and not exists (select from public.user_preferences u where u."userId"=d.user_id
        and u.preferences->'notifications'='false'::jsonb)
  );
  foreach receipts in array array[false,true] loop
    select array_agg(b.id order by b.id),jsonb_agg(b.message order by b.id) into batch,messages from (
      select q.id,case when receipts then to_jsonb(q.ticket) else jsonb_build_object(
        'to',d.token,'title','Dealationship',
        'body',case
          when n.title='Split offer updated' then 'A split offer you joined has changed. Review the latest details.'
          when n.title='New message' then 'You have a new message.'
          else 'You have a new notification.' end,
        'channelId','marketplace','sound','default','ttl',3600,
        'data',jsonb_build_object('noticeId',n.id)
      ) end as message
      from split_private.mobile_queue q join split_private.mobile_devices d using(session_id)
      join public.notifications n on n.id=q.notice_id and n."userId"=d.user_id
      where (q.ticket is not null)=receipts and q.due_at<=now()
      order by q.due_at,q.id limit 100
    ) b;
    if batch is null then continue; end if;
    answer:=split_private.expo_request(receipts,case when receipts then jsonb_build_object('ids',messages) else messages end);
    for i in 1..cardinality(batch) loop
      select * into delivery from split_private.mobile_queue where id=batch[i];
      if not found then continue; end if;
      item:=case when receipts then answer->delivery.ticket else answer->(i-1) end;
      if item#>>'{details,error}'='DeviceNotRegistered' then
        delete from split_private.mobile_devices where session_id=delivery.session_id;
      elsif item->>'status'='ok' and not receipts and item->>'id' is not null then
        update split_private.mobile_queue set ticket=item->>'id', attempts=0, due_at=now()+interval '15 minutes'
          where id=delivery.id;
      elsif item->>'status'='ok' or delivery.attempts>=4
        or (item->>'status'='error' and coalesce(item#>>'{details,error}','')<>'MessageRateExceeded') then
        if item->>'status' is distinct from 'ok' then raise warning 'Mobile notification delivery failed'; end if;
        delete from split_private.mobile_queue where id=delivery.id;
      else
        update split_private.mobile_queue set attempts=attempts+1,
          ticket=case when item#>>'{details,error}'='MessageRateExceeded' then null else ticket end,
          due_at=now()+interval '30 seconds' * power(2,attempts) where id=delivery.id;
      end if;
    end loop;
  end loop;
end $$;
revoke all on function split_private.send_mobile_alerts() from public,anon,authenticated,service_role;
commit;
