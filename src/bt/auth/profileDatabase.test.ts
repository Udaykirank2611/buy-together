import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('existing signup trigger and customer permissions', () => {
  it('creates one profile, keeps phone unverified, ignores admin metadata, and preserves existing profile data', async () => {
    const migration = readFileSync('supabase/migrations/20261123095332_735c44f7-0ae5-4bb7-9127-d29fd9cc5066.sql', 'utf8')
    const bootstrap = migration.match(/create function public\.bootstrap_profile\(\)[\s\S]*?\$\$;/i)?.[0]
    if (!bootstrap) throw new Error('The original signup trigger is missing.')
    const db = new PGlite()
    try {
      await db.exec(`
        create schema auth;
        create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
        create table public.profiles(id uuid primary key references auth.users, name text, city text, avatar text, verified boolean default false);
        create table public.user_preferences("userId" uuid primary key references profiles, state text, interests text[]);
        create table public.user_roles("userId" uuid primary key references profiles, role text check(role='admin'));
        ${bootstrap}
        create trigger auth_user_profile after insert on auth.users for each row execute function public.bootstrap_profile();
      `)
      const id = '00000000-0000-0000-0000-000000000123'
      await db.query(`insert into auth.users values($1, $2::jsonb)`, [id, JSON.stringify({
        full_name: 'Google Buyer', avatar_url: 'https://example.com/google-avatar.jpg', email_verified: true,
        role: 'admin', phone_verified: true, contact_phone: '+919876543210',
      })])
      const created = await db.query<{ name: string; avatar: string; verified: boolean }>('select name,avatar,verified from profiles where id=$1', [id])
      expect(created.rows).toEqual([{ name: 'Google Buyer', avatar: 'https://example.com/google-avatar.jpg', verified: false }])
      expect((await db.query('select * from user_roles')).rows).toHaveLength(0)
      expect((await db.query('select * from user_preferences')).rows).toHaveLength(1)
      await db.query(`update profiles set name='Existing Buyer',city='Pune' where id=$1`, [id])
      await db.query(`update auth.users set raw_user_meta_data='{"full_name":"Different Google Name"}' where id=$1`, [id])
      expect((await db.query('select name,city from profiles')).rows).toEqual([{ name: 'Existing Buyer', city: 'Pune' }])
      expect((await db.query('select id from profiles')).rows).toHaveLength(1)
      await expect(db.query('insert into auth.users values($1,$2::jsonb)', [id, '{}'])).rejects.toThrow()
      expect((await db.query('select id from profiles')).rows).toHaveLength(1)
    } finally { await db.close() }
  }, 30000)
})