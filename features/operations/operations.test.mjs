import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { checkQuota, egressChecks, probe } from './monitor.mjs'

test('free alerts start at 80% and malformed usage cannot pass silently', () => {
  assert.equal(checkQuota('database', 399_999_999).alert, false)
  assert.equal(checkQuota('database', 400_000_000).alert, true)
  assert.equal(checkQuota('storage', 800_000_000).alert, true)
  assert.throws(() => checkQuota('database', null))
})

test('independent cached and uncached thresholds survive unit changes and reject unknown variants', () => {
  const catalog = { data: [{ id: 'egress', attributes: { unit: 'byte' } }] }
  const summary = { quantity: 5e9, variants: [{variant: 'cached', quantity: 4e9}, {variant: 'uncached', quantity: 1e9}] }
  const meter = { data: { id: 'egress', attributes: { summary } } }
  assert.deepEqual(egressChecks(catalog, meter).map(row => row.alert), [true, false])
  catalog.data[0].attributes.unit = 'gigabyte'
  summary.variants = [{ variant: 'uncached', quantity: 4 }]
  assert.throws(() => egressChecks(catalog, meter))
  summary.quantity = 4
  assert.deepEqual(egressChecks(catalog, meter).map(row => row.alert), [false, true])
  summary.variants[0].variant = 'unexpected'
  assert.throws(() => egressChecks(catalog, meter))
})

test('probe takes three readings and reports transport failure', async () => {
  let calls = 0
  await probe('sample', async () => { calls++ })
  assert.equal(calls, 3)
  await assert.rejects(probe('unavailable', async () => { throw new Error('offline') }))
})

test('isolated synthetic PostgreSQL restore retains relations, rows, permissions and usage counters', async () => {
  const source = new PGlite()
  let archive
  try {
    await source.exec(`
      create schema storage;
      create table storage.objects(metadata jsonb);
      insert into storage.objects values ('{"size":123}'), ('{"size":456}');
      create table offers(id int primary key, title text);
      create table messages(id int primary key, offer_id int references offers(id), body text);
      alter table messages enable row level security;
      create policy visible_message on messages for select using (false);
      insert into offers values (1, 'Fixture');
      insert into messages values (7, 1, 'Example');
    `)
    archive = await source.dumpDataDir('gzip')
    await source.exec('delete from messages')
  } finally {
    await source.close()
  }
  const restored = new PGlite({ loadDataDir: archive })
  try {
    const { rows } = await restored.query('select title, body from offers join messages on offers.id = messages.offer_id')
    assert.deepEqual(rows, [{ title: 'Fixture', body: 'Example' }])
    await assert.rejects(restored.exec('insert into messages values (2, 999, null)'), { code: '23503' })
    const policies = await restored.query("select policyname from pg_policies join pg_class on oid = 'messages'::regclass where tablename = 'messages' and relrowsecurity")
    assert.deepEqual(policies.rows, [{ policyname: 'visible_message' }])
    const sql = readFileSync(new URL('usage.sql', import.meta.url), 'utf8')
    const result = await restored.query(sql)
    const usage = result.rows[0].json_build_object
    assert.equal(usage.storage, 579)
    assert.equal(usage.unmeasured, 0)
    assert.ok(usage.database > 0)
  } finally {
    await restored.close()
  }
})
