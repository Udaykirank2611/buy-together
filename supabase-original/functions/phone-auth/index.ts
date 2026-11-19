import { http, publicClient, serviceClient, setting } from '../_shared/http.ts'

async function digest(value: string) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(setting('OTP_RATE_SECRET')),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const hash = await crypto.subtle.sign('HMAC', key, enc.encode(value))
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
Deno.serve(async (req) => {
  const { early, json } = http(req)
  if (early) return early
  if (Deno.env.get('PHONE_AUTH_ENABLED') !== 'true')
    return json(503, {
      error:
        'Phone authentication needs a configured Twilio sender and Supabase phone provider.',
    })
  try {
    const raw = await req.text()
    if (raw.length > 1024) return json(400, { error: 'Invalid request.' })
    let body: Record<string, unknown>
    try {
      body = JSON.parse(raw)
    } catch {
      return json(400, { error: 'Invalid request.' })
    }
    if (!body || typeof body !== 'object')
      return json(400, { error: 'Invalid request.' })
    const { action, channel, phone, code } = body
    if (
      (action !== 'send' && action !== 'verify') ||
      (channel !== 'sms' && channel !== 'whatsapp') ||
      typeof phone !== 'string' ||
      !/^\+[1-9]\d{7,14}$/.test(phone)
    )
      return json(400, { error: 'Enter a valid international phone number.' })
    if (
      action === 'verify' &&
      (typeof code !== 'string' || !/^\d{6}$/.test(code))
    )
      return json(400, { error: 'Enter the six-digit code.' })
    const admin = serviceClient(),
      auth = publicClient().auth
    async function allow(key: string, seconds: number, limit: number) {
      const { data, error } = await admin.rpc('allow_auth_attempt', {
        p_key: await digest(key),
        p_seconds: seconds,
        p_limit: limit,
      })
      if (error) throw new Error('Rate limit unavailable.')
      return data === true
    }
    const forwarded = req.headers
      .get('x-forwarded-for')
      ?.split(',')
      .map((v) => v.trim())
      .filter(Boolean)
    const ip = req.headers.get('x-real-ip') || forwarded?.at(-1) || 'unknown'
    if (
      !(await allow(
        'ip:' + action + ':' + ip,
        3600,
        action === 'send' ? 25 : 100,
      ))
    )
      return json(429, { error: 'Too many requests. Try again later.' })
    if (action === 'send') {
      if (
        !(await allow('cooldown:' + phone, 60, 1)) ||
        !(await allow('request:' + phone, 3600, 5))
      )
        return json(429, {
          error: 'Please wait before requesting another code.',
        })
      const { error } = await auth.signInWithOtp({
        phone,
        options: { channel, shouldCreateUser: true },
      })
      if (error)
        return json(error.status === 429 ? 429 : 503, {
          error:
            error.status === 429
              ? 'Please wait before requesting another code.'
              : 'The phone provider could not deliver the code. Try email or contact the operator.',
        })
      const expires = Number(Deno.env.get('OTP_TTL_SECONDS') || '300')
      return json(200, {
        sent: true,
        expiresIn: Number.isFinite(expires)
          ? Math.max(30, Math.min(3600, expires))
          : 300,
      })
    }
    if (!(await allow('verify:' + phone, 300, 6)))
      return json(429, {
        error: 'Too many verification attempts. Try again later.',
      })
    const { data, error } = await auth.verifyOtp({
      phone,
      token: code as string,
      type: 'sms',
    })
    if (error || !data.session)
      return json(400, {
        error: 'The verification code is invalid or expired.',
      })
    return json(200, {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    })
  } catch {
    return json(503, {
      error:
        'Phone verification is temporarily unavailable. Check the provider and Edge Function configuration.',
    })
  }
})
