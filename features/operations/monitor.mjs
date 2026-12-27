import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const day = 86_400_000
const limits = { database: 500e6, storage: 1e9, cached: 5e9, uncached: 5e9 }

export function checkQuota(name, bytes) {
  if (!Object.hasOwn(limits, name) || !Number.isFinite(bytes) || bytes < 0) {
    throw new Error('Invalid quota measurement')
  }
  const ratio = bytes / limits[name]
  return { label: name + ' ' + (ratio * 100).toFixed(1) + '%', alert: ratio >= 0.8 }
}

function sizes() {
  // Fail if row policies would silently undercount objects. This does not grant access.
  const data = execFileSync('psql', ['-XAtq', '--no-password', '-v', 'ON_ERROR_STOP=1',
    '-c', 'set default_transaction_read_only=on; set row_security=off; set statement_timeout=15000;', '-f', '-'], {
    input: readFileSync(new URL('usage.sql', import.meta.url)),
    timeout: 25_000, stdio: ['pipe', 'pipe', 'ignore'], encoding: 'utf8',
  })
  const { database, storage, unmeasured } = JSON.parse(data)
  if (unmeasured !== 0) throw new Error('Incomplete object sizes')
  return [checkQuota('database', database), checkQuota('storage', storage)]
}

async function read(url, headers) {
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error('Request failed')
  return response
}

export function egressChecks(catalog, meter) {
  const unit = catalog.data.find(item => item.id === 'egress')?.attributes.unit
  const factor = { byte: 1, gigabyte: 1e9 }[unit]
  if (!Number.isFinite(factor) || meter.data.id !== 'egress') throw new Error('Unknown meter')
  const { variants, quantity } = meter.data.attributes.summary
  const totals = { cached: 0, uncached: 0 }
  for (const entry of variants) {
    if (!Object.hasOwn(totals, entry.variant) || !Number.isFinite(entry.quantity) || entry.quantity < 0) {
      throw new Error('Unknown egress variant')
    }
    totals[entry.variant] += entry.quantity
  }
  if (!Number.isFinite(quantity) || Math.abs(totals.cached + totals.uncached - quantity) > 1e-6) {
    throw new Error('Incomplete egress data')
  }
  return Object.entries(totals).map(([key, value]) => checkQuota(key, value * factor))
}

async function egress() {
  const { SUPABASE_ORG, SUPABASE_USAGE_TOKEN } = process.env
  if (!SUPABASE_USAGE_TOKEN || !/^[a-z0-9-]+$/.test(SUPABASE_ORG || '')) throw new Error('Missing organization')
  const end = new Date()
  end.setUTCMinutes(0, 0, 0)
  const window = new URLSearchParams({ start_at: new Date(+end - 30 * day).toISOString(), end_at: end.toISOString() })
  const headers = { Authorization: 'Bearer ' + SUPABASE_USAGE_TOKEN }
  const base = 'https://api.supabase.com/v2/'
  const catalog = await read(base + 'public/usage-meter-catalog', headers)
  const meter = await read(base + 'organizations/' + SUPABASE_ORG + '/usage/meters/egress?' + window, headers)
  return egressChecks(await catalog.json(), await meter.json())
}

export async function probe(name, sample) {
  const times = []
  for (let i = 0; i < 3; i++) {
    const start = performance.now()
    await sample()
    times.push(performance.now() - start)
  }
  const median = Math.round(times.sort((a, b) => a - b)[1])
  return [{ label: name + ' median ' + median + ' ms', alert: median > 3000 }]
}

async function web() {
  const url = new URL(process.env.OPERATIONS_WEB_URL)
  if (url.protocol !== 'https:' || url.href !== url.origin + '/') throw new Error('Expected HTTPS origin')
  const res = await read(url)
  if (!res.headers.get('content-type')?.includes('text/html') || !(await res.text()).includes('<html')) {
    throw new Error('Expected website HTML')
  }
}

async function listings() {
  const apikey = process.env.OPERATIONS_PUBLISHABLE_KEY
  if (!apikey?.startsWith('sb_publishable_')) throw new Error('Expected publishable key')
  const res = await read('https://vvehwbwmcorsudyscmri.supabase.co/rest/v1/offers?select=id&status=eq.Open&limit=1', { apikey })
  const rows = await res.json()
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Unexpected offer response')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checks = { database: sizes, egress, website: () => probe('Homepage', web), listings: () => probe('Shared offers API', listings) }
  if (process.argv.length < 3) throw new Error('Select one or more checks')
  for (const name of process.argv.slice(2)) {
    try {
      for (const { label, alert } of await checks[name]()) {
        console.log((alert ? '::error::' : '') + label)
        if (alert) process.exitCode = 1
      }
    } catch {
      // Never log server bodies, request URLs, credentials or command errors.
      console.error('::error::' + name + ' check unavailable. Check service, credentials and meter format.')
      process.exitCode = 1
    }
  }
}
