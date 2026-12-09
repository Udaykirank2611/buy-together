import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  Navigate,
  useLocation,
  useNavigate,
  Link,
  useSearchParams,
} from '@/bt/router'
import {
  ArrowRight,
  KeyRound,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react'
import { client, refresh, snapshot, useMarket } from '../data/core'
import { AuthFrame, Field, Header, Preferences, Submit } from './Elements'
import { interestsRequirePhone, onboardingSchema, safeNext } from './validation'
import { finishOnboarding, googleLogin, initializeOAuth } from './service'
import { authDestination, callbackProblem, oauthReturnKey, profileComplete } from './oauth'
import './auth.css'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { ready, user, error } = useMarket()
  const location = useLocation()
  if (!ready || (error && !user)) return <AccessState error={error} />
  // The protected screen can render again while the login route is loading.
  if (!user && location.pathname === '/login') return null
  if (!user)
    return (
      <Navigate
        replace
        to={
          '/login?next=' +
          encodeURIComponent(
            safeNext(location.pathname + location.search + location.hash),
          )
        }
      />
    )
  if (user.status === 'suspended') return <AccessState suspended />
  return <>{children}</>
}
function AccessState({
  error,
  suspended,
}: {
  error?: string
  suspended?: boolean
}) {
  return (
    <section className="ba-access" aria-live="polite">
      {suspended ? (
        <ShieldCheck size={30} />
      ) : error ? (
        <KeyRound size={30} />
      ) : (
        <LoaderCircle className="ba-spin" size={30} />
      )}
      <h1>
        {suspended
          ? 'Account suspended'
          : error
            ? 'Unable to load your account'
            : 'Opening your workspace…'}
      </h1>
      {suspended ? (
        <>
          <p>
            Your account is currently suspended. Contact the marketplace
            operator for a review.
          </p>
          <Link to="/">Return home</Link>
        </>
      ) : error ? (
        <>
          <p>{error}</p>
          <button className="ba-secondary" onClick={() => void refresh()}>
            Try again
          </button>
        </>
      ) : null}
    </section>
  )
}
function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const locked = useRef(false)
  async function run(fn: () => Promise<unknown>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Please try again.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const feedback = error ? <div className="ba-error" role="alert">{error}</div> : null
  return { busy, run, setError, feedback }
}
function GoogleMark() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
  )
}
function GoogleEntry({ next, signup }: { next: string; signup: boolean }) {
  const action = useAction()
  const admin = /^\/admin(?:[/?#]|$)/.test(next)
  const title = admin ? 'Administrator sign-in' : signup ? 'Join Dealationship.' : 'Welcome back.'
  return (
    <>
      <Header title={title}>
        {admin
          ? 'Continue with the Google account linked to your administrator profile.'
          : signup
            ? 'Use your Google account to create your marketplace profile.'
            : 'Use your Google account to open your marketplace profile.'}
      </Header>
      <div className="ba-providers ba-providers-single">
        <Button
          type="button"
          variant="outline"
          className="ba-google-button"
          disabled={action.busy}
          aria-busy={action.busy}
          onClick={() => void action.run(() => googleLogin(next))}
        >
          {action.busy ? <LoaderCircle className="ba-spin" aria-hidden="true" /> : <GoogleMark />}
          {action.busy ? 'Opening Google…' : 'Continue with Google'}
        </Button>
      </div>
      {action.feedback}
    </>
  )
}
function Onboarding({ next }: { next: string }) {
  const { user } = useMarket()
  const navigate = useNavigate()
  const action = useAction()
  const [details, setDetails] = useState(() => ({
    name: user?.name || '',
    city: user?.city || 'Hyderabad',
    state: user?.state || 'Telangana',
    interests: user?.interests || [],
    phone: typeof user?.preferences.contact_phone === 'string' ? user.preferences.contact_phone : '',
    locality: typeof user?.preferences.locality === 'string' ? user.preferences.locality : '',
  }))
  const [terms, setTerms] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const phoneEdited = useRef(false)
  const requiresPhone = interestsRequirePhone(details.interests)

  useEffect(() => {
    if (!client || !user || Object.hasOwn(user.preferences, 'contact_phone')) return
    let active = true
    void client.auth.getUser().then(({ data }) => {
      const phone = data.user?.user_metadata.contact_phone
      if (active && !phoneEdited.current && data.user?.id === user.id && typeof phone === 'string' && phone !== '+91') {
        setDetails((value) => ({ ...value, phone }))
      }
    }).catch(() => { /* The private contact field can still be completed manually. */ })
    return () => { active = false }
  }, [user])

  function edit(fields: Partial<typeof details>) {
    setDetails((value) => ({ ...value, ...fields }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void action.run(async () => {
      const result = onboardingSchema.safeParse(details)
      if (!result.success) throw new Error(result.error.issues[0].message)
      if (!terms) throw new Error('Review and accept the community terms to continue.')
      await finishOnboarding(result.data)
      navigate(next, { replace: true })
    })
  }

  return (
    <>
      <Header title="Make yourself at home.">
        Choose your city and interests to discover relevant buying groups and offers.
      </Header>
      <form className="ba-form" onSubmit={submit}>
        <Preferences {...details} includeName onChange={edit} />
        <Field
          label={requiresPhone ? 'Mobile number (required)' : 'Mobile number (optional)'}
          hint="Your number stays private. It’s required for car, bike and scooter interests."
          type="tel" autoComplete="tel" placeholder="e.g. 98765 43210"
          value={details.phone} required={requiresPhone}
          onChange={(e) => { phoneEdited.current = true; edit({ phone: e.target.value }) }}
        />
        <Field label="Locality" autoComplete="address-level3" maxLength={120}
          value={details.locality} onChange={(e) => edit({ locality: e.target.value })} required />
        <div className="ba-consent">
          <label>
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
            I accept the community terms.
          </label>
          <button type="button" className="ba-text" onClick={() => dialog.current?.showModal()}>
            Read terms
          </button>
        </div>
        {action.feedback}
        <Submit busy={action.busy}>Save profile <ArrowRight size={16} /></Submit>
      </form>
      <dialog className="ba-dialog" ref={dialog}>
        <h2>Community terms</h2>
        <p>
          Share accurate listings, communicate respectfully, and report
          misleading offers. Use public meeting places and keep personal details private.
        </p>
        <p>
          Joining a group expresses interest. Buyers agree on prices directly
          with sellers and pay sellers directly. Target discounts are estimates.
        </p>
        <button className="ba-primary" onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </>
  )
}
function Callback({ next }: { next: string }) {
  const router = useRouter(),
    [error, setError] = useState(''),
    [retryPath, setRetryPath] = useState('/login')
  const intendedRef = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    let active = true
    async function complete() {
      if (!client || !initializeOAuth)
        throw new Error('Provider sign-in needs a configured Supabase project.')
      const query = new URLSearchParams(window.location.search)
      if (intendedRef.current === undefined)
        intendedRef.current = query.get('next') || window.sessionStorage.getItem(oauthReturnKey)
      const intended = intendedRef.current
      window.sessionStorage.removeItem(oauthReturnKey)
      const problem = callbackProblem(window.location.search, window.location.hash)
      if (problem) throw new Error(problem)
      const user = await initializeOAuth()
      // A code still present after SDK initialization was not successfully exchanged.
      if (new URLSearchParams(window.location.search).has('code'))
        throw new Error('This sign-in link has expired. Start sign-in again in the same browser.')
      await refresh()
      const market = snapshot()
      if (market.error) throw new Error(market.error)
      if (!market.user || market.user.id !== user.id)
        throw new Error('Your profile is unavailable. Please try again or contact Dealationship.')
      const target = authDestination(intended, market.isAdmin)
      if (active) await router.navigate({
        href: profileComplete(market.user, user) ? target : '/auth/onboarding?next=' + encodeURIComponent(target),
        replace: true,
      })
    }
    void complete().catch((e) => {
      if (active) {
        const intended = intendedRef.current
        setRetryPath(intended ? '/login?next=' + encodeURIComponent(safeNext(intended)) : '/login')
        setError(e instanceof Error ? e.message : 'Google sign-in could not be completed. Please try again.')
      }
    })
    return () => {
      active = false
    }
  }, [next, router])
  return (
    <>
      <Header title={error ? 'Check your sign-in link' : 'Finishing sign-in…'}>
        {error || 'We’re opening your buyer workspace.'}
      </Header>
      {error && (
        <Link
          className="ba-secondary"
          to={retryPath}
        >
          Return to sign in
        </Link>
      )}
    </>
  )
}
export default function Auth() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const requested = params.get('next')
  const next = safeNext(requested)
  if (pathname === '/auth/reset') {
    return <Navigate replace to={requested ? '/login?next=' + encodeURIComponent(next) : '/login'} />
  }
  return (
    <AuthFrame>
      {pathname === '/auth/onboarding' ? (
        <RequireAuth><Onboarding next={next} /></RequireAuth>
      ) : pathname === '/auth/callback' ? (
        <Callback next={next} />
      ) : (
        <GoogleEntry next={requested ? next : ''} signup={pathname === '/signup'} />
      )}
    </AuthFrame>
  )
}
