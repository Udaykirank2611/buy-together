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
 if payload ? 'image' and coalesce(payload->>'image','') !~ '^/api/public/media/listing-images/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpeg|png|webp)$' then raise exception 'Upload a new car photo.'; end if;
 bud=(payload->>'budget')::numeric; disc=(payload->>'targetDiscount')::numeric;
 if bud<=0 or bud>1e12 then raise exception 'Budget must be greater than zero.'; end if;
 if disc<0 or disc>bud then raise exception 'Discount must be between zero and the budget.'; end if;
 update buying_groups set title=t,brand=b,variant=trim(coalesce(payload->>'variant','')),fuel=trim(coalesce(payload->>'fuel','')),
  transmission=trim(coalesce(payload->>'transmission','')),city=c,area=trim(coalesce(payload->>'area','')),
  description=coalesce(payload->>'description',''),budget=bud,"targetDiscount"=disc,
  image=case when payload ? 'image' then payload->>'image' else image end
 where id=target and category='Cars';
 if not found then raise exception 'Car unavailable.'; end if;
 insert into admin_audit_logs("actorId",action,"targetId") values(auth.uid(),'editCar',target);
end $$;
revoke all on function public.moderate(text,jsonb) from public, anon;
grant execute on function public.moderate(text,jsonb) to authenticated;