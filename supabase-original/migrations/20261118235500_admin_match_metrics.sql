create or replace function public.admin_match_metrics()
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
