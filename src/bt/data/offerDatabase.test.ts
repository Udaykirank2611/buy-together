import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SplitHistory } from './types'

const owner = '10000000-0000-4000-8000-000000000001'
const buyer = '10000000-0000-4000-8000-000000000002'
const outsider = '10000000-0000-4000-8000-000000000003'
const ratingsMigration = readFileSync('features/split-offers/db/20261225044939_split_ratings.sql', 'utf8')
const deleteMigration = readFileSync('features/split-offers/db/20261225154814_owner_delete_split.sql', 'utf8')
const migration = readFileSync('supabase/migrations/20261127140254_9641c512-fe72-422f-af3e-fe5b935da070.sql', 'utf8')
const approvalMigration = readFileSync('supabase/migrations/20261127141350_55f98dda-1b6d-4288-9812-3f80e0c3d69d.sql', 'utf8')
let db: PGlite
let id: string

async function actor(user: string) {
  await db.query("select set_config('test.actor',$1,false)", [user])
}
async function action(name: string, payload: Record<string, unknown>) {
  const result = await db.query<{ value: unknown }>('select public.market_action($1,$2::jsonb) as value', [name, JSON.stringify(payload)])
  return result.rows[0]?.value
}
async function offer() {
  const result = await db.query<{ joined: number; claimedPieces: number; status: string }>('select joined,"claimedPieces",status from offers where id=$1', [id])
  return result.rows[0]
}
async function members() {
  const result = await db.query<{ userId: string }>('select cm."userId" from conversation_members cm join conversations c on c.id=cm."conversationId" where c.kind=\'offer\' and c."targetId"=$1 order by cm."userId"', [id])
  return result.rows.map((row) => row.userId)
}

async function enableRatings() {
  await db.exec(`
    alter table profiles add column completed integer default 0,
      add column name text default 'Member', add column avatar text default '';
    alter table offers add column "createdAt" timestamptz default now(), add column store text,
      add column city text, add column "imageReview" text default '';
  `)
  await db.exec(ratingsMigration)
  await db.exec(`
    alter table offers enable row level security;
    grant select on offers to anon, authenticated;
    create policy offer_read on offers for select using (true);
    create table notices(recipient uuid, title text);
    create or replace function deliver_notice(who uuid,heading text,detail text,route text)
      returns void language sql as $$insert into public.notices values(who,heading)$$;
  `)
  await db.exec(deleteMigration)
  await db.exec('set role authenticated')
}
async function history() {
  return (await db.query<{ value: SplitHistory[] }>('select public.my_split_history() as value')).rows[0].value
}

describe('live offer migration rules in isolated PostgreSQL', () => {
  beforeEach(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.actor',true),'')::uuid $$;
      create table profiles(id uuid primary key, status text default 'active');
      insert into profiles(id) values ('${owner}'),('${buyer}'),('${outsider}');
      create function public.is_active() returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists(select 1 from profiles where id=auth.uid() and status='active') $$;
      create table offers(id uuid primary key default gen_random_uuid(), "ownerId" uuid references profiles(id) on delete cascade, title text, category text default 'Fashion', image text default '', "originalPrice" numeric, "totalPrice" numeric, quantity integer, capacity integer, "minParticipants" integer, joined integer not null default 0, status text not null default 'Open', "expiresAt" timestamptz);
      create table offer_participants("offerId" uuid references offers(id) on delete cascade, "userId" uuid references profiles(id) on delete cascade, primary key("offerId","userId"));
      create table conversations(id uuid primary key default gen_random_uuid(), kind text, "targetId" uuid, "directKey" text, title text);
      create unique index group_thread on conversations(kind,"targetId") where kind<>'direct';
      create unique index direct_thread on conversations("directKey") where kind='direct';
      create table conversation_members("conversationId" uuid references conversations(id) on delete cascade, "userId" uuid references profiles(id) on delete cascade, primary key("conversationId","userId"));
      create table user_blocks("userId" uuid,"targetId" uuid);
      create table activity_logs("userId" uuid,body text);
      create function deliver_notice(who uuid,heading text,detail text,route text) returns void language plpgsql as $$ begin return; end $$;
      create function membership_counts() returns trigger language plpgsql as $$ begin if tg_op='DELETE' then return old; else return new; end if; end $$;
      create trigger offer_counts before insert or delete on offer_participants for each row execute function membership_counts();
      create function market_action_unmoderated(action text,payload jsonb) returns jsonb language sql as $$ select to_jsonb(action) $$;
      create function moderate_unmoderated(action text,payload jsonb) returns void language plpgsql as $$ begin
        update offers set status=case when action='closeOffer' then 'Closed' when joined=capacity then 'Full' else 'Open' end where id=(payload->>'id')::uuid;
      end $$;
      create function market_action(action text,payload jsonb) returns jsonb language plpgsql as $$ declare target uuid; begin
        if action='create_offer' then
          insert into offers("ownerId",title,"originalPrice","totalPrice",quantity,capacity,"minParticipants","expiresAt") values(auth.uid(),payload->>'title',(payload->>'originalPrice')::numeric,(payload->>'totalPrice')::numeric,(payload->>'quantity')::integer,(payload->>'capacity')::integer,(payload->>'minParticipants')::integer,(payload->>'expiresAt')::timestamptz) returning id into target;
          insert into offer_participants("offerId","userId") values(target,auth.uid());
          return to_jsonb(target);
        end if;
        return to_jsonb(action);
      end $$;
    `)
    await db.exec(migration)
    await db.exec(approvalMigration)
    await actor(owner)
    const created = await action('create_offer', { title: 'Dress', originalPrice: 1500, pricePerPiece: 500, quantity: 3, ownerPieces: 2, expiresAt: '2099-01-01' })
    if (typeof created !== 'string') throw new Error('Offer not created')
    id = created
  }, 20000)
  afterEach(async () => { await db.close() })

  it('lets only the poster remove a split, preserves messages and prevents reopening', async () => {
    await enableRatings()
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    const thread = await action('open_offer_chat', { id })
    await expect(action('delete_split', { id, ownerId: owner })).rejects.toThrow('Only the person')
    expect(await history()).toHaveLength(1)
    await actor(owner)
    await action('delete_split', { id })
    expect(await history()).toEqual([])
    await expect(action('delete_split', { id })).rejects.toThrow('unavailable')
    await expect(action('complete_split', { id })).rejects.toThrow('open or full')
    await actor(buyer)
    expect(await history()).toEqual([])
    for (const name of ['join', 'save', 'open_offer_chat', 'open_thread']) {
      await expect(action(name, { kind: 'offer', id, pieces: 1 })).rejects.toThrow('unavailable')
    }
    expect((await db.query('select id from offers')).rows).toEqual([])
    await expect(db.query("select split_private.dispatch_before_owner_delete('join', '{}'::jsonb)")).rejects.toThrow('permission denied')
    await db.exec('reset role; set role anon')
    expect((await db.query('select id from offers')).rows).toEqual([])
    await db.exec('reset role')
    expect((await db.query('select id from conversations where id=$1', [thread])).rows).toEqual([{ id: thread }])
    expect((await db.query("select recipient from notices where title='Split offer removed'")).rows).toEqual([{ recipient: buyer }])
    await expect(db.exec("update offers set status='Open'")).rejects.toThrow('removed_splits_stay_cancelled')
  })

  it('restricts completion to the owner with a buyer and freezes membership at completion', async () => {
    await enableRatings()
    await expect(action('complete_split', { id })).rejects.toThrow('buyer must join')
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await expect(action('complete_split', { id })).rejects.toThrow('person who posted')
    await expect(action('rate_split', { id, partnerId: owner, stars: 5 })).rejects.toThrow('before rating')
    await actor(owner)
    expect((await history())[0]).toMatchObject({ role: 'posted', pieces: 2, canComplete: true, completedAt: null })
    await action('complete_split', { id })
    await expect(action('delete_split', { id })).rejects.toThrow('Completed purchases')
    await expect(action('complete_split', { id })).rejects.toThrow('already completed')
    await expect(action('remove_offer_member', { id, userId: buyer })).rejects.toThrow('already completed')
    await actor(buyer)
    await expect(action('leave', { id, kind: 'offer' })).rejects.toThrow('already completed')
    expect((await history())[0]).toMatchObject({ role: 'joined', status: 'Closed', pieces: 1, canComplete: false, completedAt: expect.any(String) })
    await actor(outsider)
    expect(await history()).toEqual([])
    await expect(action('join', { kind: 'offer', id, pieces: 1 })).rejects.toThrow()
    await db.exec('reset role')
    expect((await db.query('select completed from profiles order by id')).rows).toEqual([{ completed: 1 }, { completed: 1 }, { completed: 0 }])
    await expect(db.exec("update offers set status = 'Open'")).rejects.toThrow('completed_splits_stay_closed')
  })

  it('accepts one rating each way, hides private votes and exposes only public aggregates', async () => {
    await enableRatings()
    const vote = (partnerId: string, stars: unknown) => action('rate_split', { id, partnerId, stars })
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await actor(owner)
    await action('complete_split', { id })
    for (const invalid of [0, 6, 2.5, '4', null]) await expect(vote(buyer, invalid)).rejects.toThrow('1 to 5')
    await expect(vote(owner, 5)).rejects.toThrow('only rate')
    await expect(vote(outsider, 5)).rejects.toThrow('only rate')
    await vote(buyer, 4)
    await expect(vote(buyer, 1)).rejects.toThrow('already rated')
    expect((await history())[0].partners).toMatchObject([{ id: buyer, stars: 4 }])
    await actor(outsider)
    await expect(vote(owner, 3)).rejects.toThrow('only rate')
    await actor(buyer)
    expect((await history())[0].partners).toMatchObject([{ id: owner, stars: null }])
    await vote(owner, 5)
    await expect(db.query('select * from split_private.ratings')).rejects.toThrow('permission denied')
    await expect(db.query("select split_private.market_action('leave', '{}'::jsonb)")).rejects.toThrow('permission denied')
    await db.exec('reset role; set role anon')
    await expect(history()).rejects.toThrow('permission denied')
    await expect(action('complete_split', { id })).rejects.toThrow('permission denied')
    const result = await db.query('select split_rating_summaries($1::uuid[]) as summary', [[owner, buyer, outsider]])
    expect(result.rows[0]).toEqual({ summary: { [owner]: { average: 5, count: 1 }, [buyer]: { average: 4, count: 1 } } })
  })

  it('separates buyers on multi-person splits and leaves administrator closures unrated', async () => {
    await enableRatings()
    const second = await action('create_offer', { title: 'Shirt', originalPrice: 600, pricePerPiece: 400, quantity: 3, ownerPieces: 1, expiresAt: '2099-01-01' })
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await action('join', { kind: 'offer', id: second, pieces: 1 })
    await actor(outsider)
    await action('join', { kind: 'offer', id: second, pieces: 1 })
    await db.exec(`reset role; update offers set status='Closed' where id='${id}'; set role authenticated;`)
    await actor(owner)
    await expect(action('complete_split', { id })).rejects.toThrow('open or full')
    await expect(action('rate_split', { id, partnerId: buyer, stars: 3 })).rejects.toThrow('before rating')
    await action('complete_split', { id: second })
    expect((await history())[0].partners).toHaveLength(2)
    for (const [member, stars] of [[buyer, 4], [outsider, 5]] as const) {
      await actor(member)
      expect((await history())[0].partners).toMatchObject([{ id: owner }])
      await expect(action('rate_split', { id: second, partnerId: member === buyer ? outsider : buyer, stars })).rejects.toThrow('only rate')
      await action('rate_split', { id: second, partnerId: owner, stars })
    }
    const result = await db.query('select split_rating_summaries($1::uuid[]) as summary', [[owner]])
    expect(result.rows[0]).toEqual({ summary: { [owner]: { average: 4.5, count: 2 } } })
  })

  it('stores ₹500 per piece as a ₹1500 bundle and reserves the owner’s two pieces', async () => {
    const rows = await db.query<{ totalPrice: string; pieces: number }>('select o."totalPrice",p.pieces from offers o join offer_participants p on p."offerId"=o.id where o.id=$1', [id])
    expect(Number(rows.rows[0]?.totalPrice)).toBe(1500)
    expect(rows.rows[0]?.pieces).toBe(2)
    expect(await offer()).toEqual({ joined: 1, claimedPieces: 2, status: 'Open' })
    expect(await members()).toEqual([owner])
  })
  it('rejects overselling and invalid quantities atomically', async () => {
    await actor(buyer)
    for (const pieces of [2, 0, -1, 1.5]) await expect(action('join', { kind: 'offer', id, pieces })).rejects.toThrow()
    expect(await offer()).toEqual({ joined: 1, claimedPieces: 2, status: 'Open' })
    expect(await members()).toEqual([owner])
  })
  it('keeps repeat joins idempotent and a single group thread', async () => {
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await action('join', { kind: 'offer', id, pieces: 1 })
    expect(await offer()).toEqual({ joined: 2, claimedPieces: 3, status: 'Full' })
    expect(await members()).toEqual([owner, buyer])
    const rows = await db.query<{ n: number }>("select count(*)::integer as n from conversations where kind='offer' and \"targetId\"=$1", [id])
    expect(rows.rows[0]?.n).toBe(1)
  })
  it('permits only the owner to remove buyers and revokes discussion membership', async () => {
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await actor(outsider)
    await expect(action('remove_offer_member', { id, userId: buyer })).rejects.toThrow('Only the offer owner')
    await actor(owner)
    await expect(action('remove_offer_member', { id, userId: owner })).rejects.toThrow('organizer')
    await action('remove_offer_member', { id, userId: buyer })
    expect(await offer()).toEqual({ joined: 1, claimedPieces: 2, status: 'Open' })
    expect(await members()).toEqual([owner])
  })
  it('removes discussion membership when a buyer leaves', async () => {
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await action('leave', { kind: 'offer', id })
    expect(await members()).toEqual([owner])
    expect((await offer())?.claimedPieces).toBe(2)
  })

  it('keeps all three reserved pieces full on reapproval with only two buyers', async () => {
    await actor(buyer)
    await action('join', { kind: 'offer', id, pieces: 1 })
    await db.query("select moderate_unmoderated('approveOffer',jsonb_build_object('id',$1::text))", [id])
    expect(await offer()).toEqual({ joined: 2, claimedPieces: 3, status: 'Full' })
  })
  it('keys private chats by offer and buyer, while hiding alternate write functions', async () => {
    await actor(buyer)
    const first = await action('open_offer_chat', { id })
    expect(await action('open_offer_chat', { id })).toBe(first)
    await actor(outsider)
    expect(await action('open_offer_chat', { id })).not.toBe(first)
    await actor(owner)
    const second = await action('create_offer', { title: 'Another dress', originalPrice: 1500, pricePerPiece: 500, quantity: 3, ownerPieces: 2, expiresAt: '2099-01-01' })
    await actor(buyer)
    expect(await action('open_offer_chat', { id: second })).not.toBe(first)
    const permissions = await db.query<{ allowed: boolean }>("select has_function_privilege('authenticated','public.market_action_before_piece_sharing(text,jsonb)','execute') as allowed")
    expect(permissions.rows[0]?.allowed).toBe(false)
  })
})
