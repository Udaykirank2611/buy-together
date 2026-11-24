begin;

create table public.moderation_files (
  sha256 text primary key,
  decision text not null check (decision in ('allow','block')),
  created_at timestamptz not null default now()
);
grant all on public.moderation_files to service_role;
alter table public.moderation_files enable row level security;

create function public.safe_market_text(value text) returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
declare normalized text; squeezed text; term text; pattern text; terms text[]=array[
 'fuck','fucking','shit','bitch','asshole','cunt','dick','cock','porn','nude','nudes','naked','rape','xxx','nigger','nigga','faggot',
 'madarchod','bhenchod','behenchod','chutiya','chutia','gandu','randi','lavada','lauda','loda','puku','sulli','denga','lanja',
 'मादरचोद','बहनचोद','चुतिया','रंडी','गांडू','లావడా','పుకు','సుల్లి','దెంగు','లంజ'
];
begin
 if value is null then return true; end if;
 normalized=lower(translate(value,'@4$5013!|','aassoieil'));
 normalized=regexp_replace(normalized,'[^[:alnum:]]+',' ','g');
 normalized=trim(normalized);
 squeezed=regexp_replace(normalized,'(.)\\1+','\\1','g');
 foreach term in array terms loop
   pattern=regexp_replace(term,'([a-z0-9])','\\1[ ]*','g');
   if normalized ~ ('(^| )'||pattern||'( |$)') or squeezed ~ ('(^| )'||pattern||'( |$)') then return false; end if;
 end loop;
 return true;
end $$;

create function public.assert_safe_market_payload(value jsonb) returns void
language plpgsql immutable set search_path=public,pg_temp as $$
declare k text; item jsonb;
begin
 case jsonb_typeof(value)
 when 'string' then
   if not public.safe_market_text(value #>> '{}') then
     raise exception 'Submission failed. Remove abusive, sexual, hateful or harmful content and try again.';
   end if;
 when 'object' then
   for k in select jsonb_object_keys(value) loop perform public.assert_safe_market_payload(value->k); end loop;
 when 'array' then
   for item in select jsonb_array_elements(value) loop perform public.assert_safe_market_payload(item); end loop;
 else null;
 end case;
end $$;

create function public.enforce_safe_profile_text() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.safe_market_text(new.name);
 if not public.safe_market_text(new.name) or not public.safe_market_text(new.city) then
   raise exception 'Submission failed. Remove abusive, sexual, hateful or harmful content and try again.';
 end if;
 return new;
end $$;
create trigger profiles_safe_text before insert or update of name,city on public.profiles
for each row execute function public.enforce_safe_profile_text();

alter function public.market_action(text,jsonb) rename to market_action_unmoderated;
revoke all on function public.market_action_unmoderated(text,jsonb) from public,anon,authenticated;
create function public.market_action(action text,payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.assert_safe_market_payload(payload);
 return public.market_action_unmoderated(action,payload);
end $$;
revoke all on function public.market_action(text,jsonb) from public,anon;
grant execute on function public.market_action(text,jsonb) to authenticated;

alter function public.moderate(text,jsonb) rename to moderate_unmoderated;
revoke all on function public.moderate_unmoderated(text,jsonb) from public,anon,authenticated;
create function public.moderate(action text,payload jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.assert_safe_market_payload(payload);
 perform public.moderate_unmoderated(action,payload);
end $$;
revoke all on function public.moderate(text,jsonb) from public,anon;
grant execute on function public.moderate(text,jsonb) to authenticated;

revoke all on function public.safe_market_text(text),public.assert_safe_market_payload(jsonb),public.enforce_safe_profile_text() from public,anon,authenticated;
grant execute on function public.rate_limit(uuid,text,integer,integer) to service_role;

-- Signed uploads do not need an objects insert policy; removing this policy
-- prevents clients from skipping the server-side image check.
drop policy buytogether_upload on storage.objects;
commit;