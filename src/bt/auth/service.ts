import { api, client, demoLogin, demoSignup, refresh } from '../data/core'
import { safeNext, onboardingSchema } from './validation'
import { googleOptions, oauthReturnKey, oauthInitializer } from './oauth'
// import { assertSafePayload } from '../data/moderation'

type Channel = 'sms' | 'whatsapp'
function liveClient() {
  if (!client)
    throw new Error(
      'This authentication provider needs a configured Supabase project. Use the local demo or sign in with a demo email account.',
    )
  return client
}
function redirect(path: string) {
  return new URL(path, window.location.origin).href
}
export async function signIn(
  email: string,
  password: string,
  remember: boolean,
) {
  if (!client) return demoLogin(email.trim(), password, remember)
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) throw error
  await refresh()
}
type Signup = {
  name: string
  email: string
  phone: string
  city: string
  state: string
  interests: string[]
  password: string
}
export async function signUp(input: Signup, next: string) {
//   assertSafePayload({
//     name: input.name,
//     city: input.city,
//     state: input.state,
//     interests: input.interests,
//   })
  if (!client) {
    const { password, ...profile } = input
    await demoSignup(profile, password)
    return true
  }
  const { email, password, name, phone, city, state, interests } = input
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        name,
        city,
        state,
        interests,
        contact_phone: phone,
        onboarding_complete: true,
      },
      emailRedirectTo: redirect(
        '/auth/callback?next=' + encodeURIComponent(safeNext(next)),
      ),
    },
  })
  if (error) throw error
  if (data.session) await refresh()
  return Boolean(data.session)
}
export async function googleLogin(next: string) {
  // Carry the destination separately, never inside the provider redirect URL.
  window.sessionStorage.setItem(oauthReturnKey, next ? safeNext(next) : '')
  const { error } = await liveClient().auth.signInWithOAuth(googleOptions(window.location.origin))
  if (error) {
    window.sessionStorage.removeItem(oauthReturnKey)
    throw new Error('Google sign-in is unavailable. Please try again or sign in with email.')
  }
}
export const initializeOAuth = client ? oauthInitializer(client.auth) : null
export async function requestOtp(channel: Channel, phone: string) {
  const { data, error } = await liveClient().functions.invoke('phone-auth', {
    body: { action: 'send', channel, phone },
  })
  if (error)
    throw new Error(
      await edgeError(
        error,
        'Code delivery is unavailable. Check the phone provider setup or try email sign-in.',
      ),
    )
  return Number(data?.expiresIn) || 300
}
export async function verifyOtp(channel: Channel, phone: string, code: string) {
  const app = liveClient()
  const { data, error } = await app.functions.invoke('phone-auth', {
    body: { action: 'verify', channel, phone, code },
  })
  if (error)
    throw new Error(
      await edgeError(
        error,
        'The code could not be verified. Check it or request a new code.',
      ),
    )
  if (!data?.access_token || !data?.refresh_token)
    throw new Error('Verification did not return an authenticated session.')
  const result = await app.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  })
  if (result.error) throw result.error
  await refresh()
}
async function edgeError(error: unknown, fallback: string) {
  try {
    const response = (error as { context?: Response })?.context
    if (response instanceof Response)
      return (await response.clone().json()).error || fallback
  } catch {
    /* A gateway error may have no JSON body. */
  }
  return fallback
}
export async function requestRecovery(email: string) {
  if (!client)
    throw new Error(
      'Password recovery email requires a configured mail provider. You can use the sample buyer account to explore the demo.',
    )
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: redirect('/auth/reset'),
  })
  if (error) throw error
}
export async function resetPassword(password: string) {
  const { error } = await liveClient().auth.updateUser({ password })
  if (error) throw error
}
export async function resendSignup(email: string, next: string) {
  const { error } = await liveClient().auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: redirect(
        '/auth/callback?next=' + encodeURIComponent(safeNext(next)),
      ),
    },
  })
  if (error) throw error
}
export async function finishOnboarding(input: {
  name: string
  city: string
  state: string
  interests: string[]
  phone: string
  locality: string
}) {
  const { phone, locality, ...profile } = onboardingSchema.parse(input)
  // user_preferences is owner-only. Never put contact data in public profiles,
  // and never set profiles.verified or a phone verification flag here.
  await api.updateProfile({ ...profile, preferences: {
    contact_phone: phone,
    locality,
    onboarding_complete: true,
  } })
  await refresh()
}
