// @vitest-environment node
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const owner = '10000000-0000-4000-8000-000000000001'
const buyer = '10000000-0000-4000-8000-000000000002'
const admin = '10000000-0000-4000-8000-000000000003'
const path = `${owner}/10000000-0000-4000-8000-000000000004.jpeg`
const migration = readFileSync('supabase/migrations/20261129040714_7ac06348-3609-4c58-93b7-32aa007efa7a.sql', 'utf8')
const timestampFix = readFileSync('supabase/migrations/20261129132705_a423609c-59ce-43b5-bbef-9da141cbed05.sql', 'utf8')
let db: PGlite
let id: string
const actor = (who: string) => db.query("select set_config('test.actor',$1,false)", [who])
const moderate = (action: string, reason = '') => db.query('select public.moderate($1,$2::jsonb)', [action, JSON.stringify({ id, reason })])
async function current() {
  const rows = await db.query<{ status: string; imageReview: string; reviewReason: string }>('select status,"imageReview","reviewReason" from offers where id=$1', [id])
  return rows.rows[0]
}

describe('applied split-offer image review migration', () => {
  beforeEach(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema storage;
      grant usage on schema auth to anon,authenticated;
      create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
      create function is_active() returns boolean language sql as $$select auth.uid() is not null$$;
      create function is_admin() returns boolean language sql as $$select auth.uid()='${admin}'::uuid$$;
      create function is_member(kind text,target uuid) returns boolean language sql as $$select false$$;
      create function rate_limit(who uuid,op text,max_hits integer,seconds integer) returns void language plpgsql as $$begin return; end$$;
      -- Match the live legacy helper; review rows use a different column name.
      create function updated_at() returns trigger language plpgsql as $$begin new."updatedAt"=now(); return new; end$$;
      create table profiles(id uuid primary key,status text default 'active',city text default 'Hyderabad');
      insert into profiles(id) values('${owner}'),('${buyer}'),('${admin}');
      create table user_preferences("userId" uuid,interests text[]);
      insert into user_preferences values('${buyer}',array['Fashion']);
      create table offers(id uuid primary key default gen_random_uuid(),"ownerId" uuid,title text,image text default '',city text default 'Hyderabad',category text default 'Fashion',joined int default 0,"claimedPieces" int default 0,quantity int default 3,capacity int default 3,status text default 'Open' constraint offers_status_check check(status in('Open','Full','Closed','Cancelled')),"expiresAt" timestamptz default '2099-01-01');
      grant select on offers to anon,authenticated;
      alter table offers enable row level security;
      create policy offer_read on offers for select using(true);
      create table offer_participants("offerId" uuid,"userId" uuid);
      create table activity_logs("userId" uuid,body text);
      create table admin_audit_logs("actorId" uuid,action text,"targetId" uuid);
      create table notifications("userId" uuid,title text,body text,link text);
      create table storage.objects(bucket_id text,name text);
      insert into storage.objects values('listing-images','${path}');
      create function deliver_notice(who uuid,heading text,detail text,route text) returns void language sql set search_path=public as $$insert into notifications values(who,heading,detail,route)$$;
      create function market_action_unmoderated(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
      declare actor uuid=auth.uid(); target uuid; member_id uuid; listing_title text; begin
        if action='create_offer' then
          insert into offers("ownerId",title,image) values(actor,payload->>'title',payload->>'image') returning id into target;
          insert into offer_participants values(target,actor);
          listing_title=payload->>'title';
          insert into activity_logs values(actor,'Published '||listing_title);
          for member_id in select p.id from profiles p join user_preferences pref on pref."userId"=p.id where p.id<>actor and p.status='active' and p.city=payload->>'city' and (payload->>'category')=any(pref.interests) loop
            perform deliver_notice(member_id,'New compatible offer',listing_title,'/dashboard/offers/'||target);
          end loop;
          return to_jsonb(target);
        elsif action='join' then insert into offer_participants values((payload->>'id')::uuid,actor);
        end if;
        return 'null'::jsonb;
      end$$;
      create function market_action(action text,payload jsonb) returns jsonb language sql security definer set search_path=public,pg_temp as $$select market_action_unmoderated(action,payload)$$;
      create function moderate(action text,payload jsonb) returns void language plpgsql security definer set search_path=public,pg_temp as $$begin update offers set status='Open' where id=(payload->>'id')::uuid; end$$;
    `)
    await db.exec(migration)
    await db.exec(timestampFix)
    await actor(owner)
    await db.query('insert into offer_image_reviews(path,owner_id) values($1,$2)', [path, owner])
    const created = await db.query<{ id: string }>("select market_action('create_offer',$1::jsonb)#>>'{}' as id", [JSON.stringify({ title: 'Dress', image: '/api/public/media/listing-images/' + path, city: 'Hyderabad', category: 'Fashion' })])
    const result = created.rows[0]?.id
    if (!result) throw new Error('Offer not created')
    id = result
  }, 20000)
  afterEach(async () => { await db.close() })

  it('stores processing and keeps announcements back until approval', async () => {
    expect((await current())?.status).toBe('Processing')
    expect((await db.query('select * from notifications')).rows).toHaveLength(0)
  })
  it('hides processing and rejected offers from other buyers but lets owners read them', async () => {
    await actor(buyer)
    await db.exec('set role authenticated')
    expect((await db.query('select id from offers')).rows).toHaveLength(0)
    expect((await db.query('select path from offer_image_reviews')).rows).toHaveLength(0)
    await actor(owner)
    expect((await db.query('select id from offers')).rows).toHaveLength(1)
    expect((await db.query('select path from offer_image_reviews')).rows).toHaveLength(1)
    await db.exec('reset role')
    await actor(admin)
    await moderate('rejectOffer', 'The product photo is inappropriate.')
    await actor(buyer)
    await db.exec('set role authenticated')
    expect((await db.query('select id from offers')).rows).toHaveLength(0)
  })
  it('rejects non-admin decisions and pending joins through alternate entry points', async () => {
    await actor(buyer)
    await expect(moderate('approveOffer')).rejects.toThrow('Administrator')
    await expect(db.query("select market_action_unmoderated('join',$1::jsonb)", [JSON.stringify({ id })])).rejects.toThrow('awaiting image approval')
    await expect(db.query("select market_action('open_offer_chat',$1::jsonb)", [JSON.stringify({ id })])).rejects.toThrow('awaiting image approval')
    expect((await current())?.status).toBe('Processing')
  })
  it('requires an admin rejection reason and returns that reason to the owner', async () => {
    await actor(admin)
    await expect(moderate('rejectOffer')).rejects.toThrow('rejection reason')
    await moderate('rejectOffer', 'Please upload a clear product photo.')
    expect(await current()).toEqual({ status: 'Rejected', imageReview: 'rejected', reviewReason: 'Please upload a clear product photo.' })
    const notices = await db.query<{ body: string; userId: string }>('select body,"userId" from notifications')
    expect(notices.rows[0]).toEqual({ userId: owner, body: 'Please upload a clear product photo.' })
  })
  it('publishes only after approval', async () => {
    await actor(admin)
    await moderate('approveOffer')
    expect((await current())?.imageReview).toBe('approved')
    expect((await current())?.status).toBe('Open')
    await actor(buyer)
    await db.exec('set role authenticated')
    expect((await db.query('select id from offers')).rows).toHaveLength(1)
  })
  it('blocks a bypass attempting to reopen without the admin decision path', async () => {
    await expect(db.query("update offers set status='Open' where id=$1", [id])).rejects.toThrow('Admin image approval')
  })
  it('keeps privileged implementation wrappers inaccessible to customers', async () => {
    const rows = await db.query<{ allowed: boolean }>("select has_function_privilege('authenticated','public.moderate_before_image_review(text,jsonb)','execute') as allowed union all select has_function_privilege('authenticated','public.market_action_before_image_review(text,jsonb)','execute')")
    expect(rows.rows.map((row) => row.allowed)).toEqual([false, false])
  })
})