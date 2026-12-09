import { api, client, refresh } from '../data/core'
import { safeNext, onboardingSchema } from './validation'
import { googleOptions, oauthReturnKey, oauthInitializer } from './oauth'

export async function googleLogin(next: string) {
  if (!client) throw new Error('Google sign-in is unavailable. Please try again later.')
  window.sessionStorage.setItem(oauthReturnKey, next ? safeNext(next) : '')
  try {
    const { error } = await client.auth.signInWithOAuth(googleOptions(window.location.origin))
    if (error) throw error
  } catch {
    window.sessionStorage.removeItem(oauthReturnKey)
    throw new Error('Google sign-in is unavailable. Please try again.')
  }
}

export const initializeOAuth = client ? oauthInitializer(client.auth) : null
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
