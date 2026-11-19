import { http, publicClient, serviceClient } from '../_shared/http.ts'
const supported = new Set([
  'Hyderabad',
  'Bengaluru',
  'Chennai',
  'Pune',
  'Mumbai',
  'Delhi',
])
Deno.serve(async (req) => {
  const { early, json } = http(req)
  if (early) return early
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token)
      return json(401, { error: 'Sign in to search public localities.' })
    const {
      data: { user },
      error,
    } = await publicClient().auth.getUser(token)
    if (error || !user)
      return json(401, { error: 'Sign in to search public localities.' })
    const endpoint = Deno.env.get('GEOCODER_SEARCH_URL')
    if (!endpoint)
      return json(503, { error: 'No geocoding provider is configured.' })
    const { city, area } = await req.json()
    if (
      !supported.has(city) ||
      typeof area !== 'string' ||
      area.trim().length < 2 ||
      area.length > 100
    )
      return json(400, { error: 'Enter a supported city and public locality.' })
    const bytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('geocode:' + user.id),
    )
    const rateKey = Array.from(new Uint8Array(bytes), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    const throttle = await serviceClient().rpc('allow_auth_attempt', {
      p_key: rateKey,
      p_seconds: 60,
      p_limit: 6,
    })
    if (throttle.error || throttle.data !== true)
      return json(429, { error: 'Try again in a minute.' })
    const url = new URL(endpoint)
    if (url.protocol !== 'https:')
      return json(503, { error: 'Configure an HTTPS geocoding endpoint.' })
    url.searchParams.set('q', area.trim() + ', ' + city + ', India')
    url.searchParams.set('format', 'jsonv2')
    url.searchParams.set('countrycodes', 'in')
    url.searchParams.set('limit', '1')
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'BuyTogether-PublicAreas/1.0',
    }
    const tokenValue = Deno.env.get('GEOCODER_BEARER_TOKEN')
    if (tokenValue) headers.Authorization = 'Bearer ' + tokenValue
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(4500),
    })
    if (!response.ok)
      return json(503, { error: 'Public locality lookup is unavailable.' })
    const rows = await response.json(),
      first = Array.isArray(rows) ? rows[0] : null
    const lat = Number(first?.lat),
      lng = Number(first?.lon)
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return json(200, { found: false })
    return json(200, {
      lat: Math.round(lat * 1000) / 1000,
      lng: Math.round(lng * 1000) / 1000,
    })
  } catch {
    return json(503, { error: 'Public locality lookup is unavailable.' })
  }
})
