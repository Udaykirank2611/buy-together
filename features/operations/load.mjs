// Offline rehearsal. No target argument, URLs, environment secrets or network.
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

if (process.argv.length !== 2) throw new Error('Run without arguments. The benchmark only uses in-memory fixtures.')

const db = new PGlite()
const sessions = 24
const rounds = 5
const paths = {
  offers: { pages: 6, size: 40 },
  buying_groups: { pages: 3, size: 40 },
  messages: { pages: 2, size: 50 },
}
const samples = Object.fromEntries(Object.keys(paths).map(table => [table, []]))

// Each timestamp spans seven or nine records, so cursor boundaries split ties.
// Convert to text before returning timestamps, preserving submillisecond precision.
const fixtures = `
  create table public.offers as
    select lpad(to_hex(i),32,'0')::uuid as id,
      timestamptz '2025-01-01' - (i / 7) * interval '1 microsecond' as "createdAt",
      case when i % 11 = 0 then 'Full' else 'Open' end as status,
      case when i % 13 = 0 then '-infinity' else 'infinity' end::timestamptz as "expiresAt",
      'Offer ' || i as title, repeat('x',180) as description
    from generate_series(0,8191) i;
  create table public.buying_groups as
    select id, "createdAt", 'Open'::text as status, title, description
    from public.offers where id < lpad(to_hex(4096),32,'0')::uuid;
  create table public.messages as
    select lpad(to_hex(c * 256 + n),32,'0')::uuid as id,
      lpad(to_hex(c),32,'0')::uuid as "conversationId",
      timestamptz '2025-01-01' + (n / 9) * interval '1 microsecond' as "createdAt",
      repeat('m',80) as body
    from generate_series(0,127) c cross join generate_series(0,255) n;
  alter table public.offers add primary key (id);
  alter table public.buying_groups add primary key (id);
  alter table public.messages add primary key (id);
`

async function prepare() {
  await db.exec(fixtures)
  const sql = readFileSync(new URL('../performance/indexes.sql', import.meta.url), 'utf8')
  // The index definitions are identical. A single-session engine builds them offline.
  await db.exec(sql.replace(/CREATE INDEX CONCURRENTLY/gi, 'CREATE INDEX'))
  await db.exec('analyze offers; analyze buying_groups; analyze messages')
}

function page(table, user, cursor) {
  const chat = table === 'messages'
  const args = []
  const predicates = []
  if (chat) {
    args.push(user.toString(16).padStart(32, '0'))
    predicates.push('"conversationId" = $1')
  } else if (table === 'offers') {
    predicates.push(`status = 'Open' and "expiresAt" > now()`)
  }
  if (cursor) {
    const stamp = '$' + args.push(cursor.stamp)
    const id = '$' + args.push(cursor.id)
    predicates.push(`("createdAt" < ${stamp} or ("createdAt" = ${stamp} and id ${chat ? '<' : '>'} ${id}))`)
  }
  const sql = `select id, "createdAt"::text as stamp, ${chat ? '"conversationId", body' : 'title, description'}
    from public.${table} ${predicates.length ? 'where ' + predicates.join(' and ') : ''}
    order by "createdAt" desc, id ${chat ? 'desc' : 'asc'} limit ${paths[table].size}`
  return { sql, args }
}

const toNumber = uuid => parseInt(uuid.replaceAll('-', ''), 16)
async function visit(user) {
  // Web and mobile sessions start on different surfaces and issue one page at a time.
  const order = user % 2 ? ['messages', 'offers', 'buying_groups'] : ['offers', 'buying_groups', 'messages']
  for (const table of order) {
    const { size, pages } = paths[table]
    let cursor
    let expected = 0
    for (let p = 0; p < pages; p++) {
      const { sql, args } = page(table, user, cursor)
      const start = performance.now()
      const { rows } = await db.query(sql, args)
      samples[table].push(performance.now() - start)
      assert.equal(rows.length, size)
      for (const row of rows) {
        if (table === 'offers') {
          while (expected % 11 === 0 || expected % 13 === 0) expected++
        }
        if (table === 'messages') assert.equal(toNumber(row.conversationId), user)
        const wanted = table === 'messages' ? user * 256 + 255 - expected : expected
        assert.equal(toNumber(row.id), wanted, table + ' missing, duplicate or misordered record')
        expected++
      }
      cursor = rows.at(-1)
    }
  }
}

try {
  await prepare()
  console.log(`Synthetic PGlite | 8192 offers, 4096 groups, 32768 messages | ${rounds} rounds of ${sessions} concurrent sessions`)
  for (const table of Object.keys(paths)) {
    const { sql, args } = page(table, 0)
    const { rows } = await db.query('explain ' + sql, args)
    const scan = rows.map(row => row['QUERY PLAN'].trim()).find(line => line.includes('Scan'))
    console.log(table, scan)
    assert.match(scan ?? '', /Index Scan using \w+_cursor_idx/, 'Expected an indexed first page')
  }
  const start = performance.now()
  for (let round = 0; round < rounds; round++) {
    await Promise.all(Array.from({ length: sessions }, (_, user) => visit(round * sessions + user)))
  }
  const seconds = (performance.now() - start) / 1000
  const all = Object.values(samples).flat()
  for (const [name, values] of Object.entries({ ...samples, total: all })) {
    values.sort((a,b) => a - b)
    const ms = percentile => values[Math.ceil(percentile * values.length) - 1].toFixed(2)
    console.log(`${name}: ${values.length} requests, p50 ${ms(0.50)} ms, p95 ${ms(0.95)} ms`)
  }
  console.log(`${(all.length / seconds).toFixed(1)} requests/s. All ordering, visibility and conversation assertions passed.`)
} finally {
  await db.close()
}
