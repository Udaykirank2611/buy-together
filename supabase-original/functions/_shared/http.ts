import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

export function setting(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error('Service configuration is incomplete.')
  return value
}
export function publicClient() {
  return createClient(setting('SUPABASE_URL'), setting('SUPABASE_ANON_KEY'), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}
export function serviceClient() {
  return createClient(
    setting('SUPABASE_URL'),
    setting('SUPABASE_SERVICE_ROLE_KEY'),
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  )
}
export function http(req: Request) {
  const origin = req.headers.get('Origin') || ''
  const allowed = (Deno.env.get('APP_ORIGINS') || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  const trusted = !origin || allowed.includes(origin)
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
  if (trusted && origin) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Headers'] =
      'authorization, apikey, x-client-info, content-type, x-supabase-api-version'
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
  }
  const json = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), { status, headers })
  const early = !trusted
    ? json(403, { error: 'This app origin is not configured.' })
    : req.method === 'OPTIONS'
      ? new Response(null, { status: 204, headers })
      : req.method !== 'POST'
        ? json(405, { error: 'POST required.' })
        : null
  return { early, json }
}
