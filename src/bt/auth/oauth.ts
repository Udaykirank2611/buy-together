import type { SupabaseClient, User } from '@supabase/supabase-js'
import { interestsRequirePhone, profileContactSchema, safeNext } from './validation'
import type { Profile } from '../data/types'

export const oauthReturnKey = 'buytogether.oauth.return'

export function googleOptions(origin: string) {
  return {
    provider: 'google' as const,
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: { prompt: 'select_account' },
    },
  }
}

export function callbackProblem(search: string, hash: string) {
  const query = new URLSearchParams(search)
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const code = query.get('error') || fragment.get('error')
  if (code === 'access_denied') return 'Google sign-in was cancelled. You can try again.'
  // Do not render provider-supplied descriptions, which can contain sensitive data.
  if (code || query.has('error_description') || fragment.has('error_description') || query.has('error_code') || fragment.has('error_code'))
    return 'Google sign-in could not be completed. Please try again.'
  return ''
}

export function profileComplete(profile: Profile, user: User) {
  if (interestsRequirePhone(profile.interests) && !profileContactSchema.safeParse({
    interests: profile.interests, phone: profile.preferences.contact_phone,
  }).success) return false
  return Boolean(
    profile.name.trim() && profile.city.trim() && profile.state.trim() &&
    (profile.preferences['onboarding_complete'] === true || user.user_metadata['onboarding_complete'] === true),
  )
}

export function authDestination(next: string | null, isAdmin: boolean) {
  if (!next) return isAdmin ? '/admin/cars' : '/dashboard'
  const target = safeNext(next)
  return /^\/admin(?:[/?#]|$)/.test(target) && !isAdmin ? '/dashboard' : target
}

// The shared SDK initializes its session from the URL exactly once. getSession()
// awaits that initialization (including automatic PKCE exchange when configured).
// Never call exchangeCodeForSession again from a mounting callback component.
export function oauthInitializer(auth: SupabaseClient['auth']) {
  let pending: Promise<User> | undefined
  return () => {
    if (!pending) pending = (async () => {
      const { data, error } = await auth.getSession()
      if (error) throw new Error('This sign-in link could not be processed. Please sign in again.')
      if (!data.session) throw new Error('This sign-in link has expired. Please sign in again.')
      const verified = await auth.getUser()
      if (verified.error || !verified.data.user || verified.data.user.id !== data.session.user.id)
        throw new Error('Your session could not be verified. Please sign in again.')
      return verified.data.user
    })().finally(() => { pending = undefined })
    return pending
  }
}
