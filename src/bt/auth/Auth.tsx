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
  Check,
  ChevronLeft,
  Mail,
  MessageCircle,
  Phone,
  KeyRound,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react'
import { client, isDemo, refresh, snapshot, useMarket } from '../data/core'
import {
  AuthFrame,
  DemoNote,
  Field,
  Header,
  Preferences,
  Submit,
} from './Elements'
import {
  emailSchema,
  identitySchema,
  passwordSchema,
  phoneSchema,
  preferenceSchema,
  onboardingSchema,
  safeNext,
  signupPasswordSchema,
} from './validation'
import {
  finishOnboarding,
  googleLogin,
  initializeOAuth,
  requestOtp,
  requestRecovery,
  resendSignup,
  resetPassword,
  signIn,
  signUp,
  verifyOtp,
} from './service'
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
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const locked = useRef(false)
  async function run(fn: () => Promise<unknown>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Please try again.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const feedback = (
    <>
      {error && (
        <div className="ba-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="ba-notice" role="status">
          {notice}
        </div>
      )}
    </>
  )
  return { busy, run, setError, setNotice, feedback }
}
function useCooldown(until: number) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (until <= Date.now()) return
    setNow(Date.now())
    const timer = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= until) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [until])
  return Math.max(0, Math.ceil((until - now) / 1000))
}
function GoogleMark() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
  )
}
function Login({ next, useRoleHome }: { next: string; useRoleHome: boolean }) {
  const navigate = useNavigate(),
    action = useAction()
  const [mode, setMode] = useState<'login' | 'forgot' | 'whatsapp' | 'sms'>(
    'login',
  )
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [remember, setRemember] = useState(true)
  const [phone, setPhone] = useState('+91'),
    [code, setCode] = useState(''),
    [expires, setExpires] = useState(0),
    [resendAt, setResendAt] = useState(0)
  const cooldown = useCooldown(resendAt),
    remaining = useCooldown(expires)
  const adminDestination = /^\/admin(?:[/?#]|$)/.test(next)
  const loginTitle = adminDestination ? 'Administrator sign-in' : 'Welcome back.'
  const loginHelp = adminDestination
    ? 'Sign in with your marketplace administrator account.'
    : 'Sign in to find your next deal and pick up where you left off.'
  function switchMode(value: typeof mode) {
    setMode(value)
    setExpires(0)
    setCode('')
    action.setError('')
    action.setNotice('')
  }
  async function sendCode() {
    if (mode !== 'sms' && mode !== 'whatsapp') return
    const parsed = phoneSchema.safeParse(phone)
    if (!parsed.success) throw new Error(parsed.error.issues[0].message)
    const ttl = await requestOtp(mode, parsed.data)
    setPhone(parsed.data)
    setCode('')
    setExpires(Date.now() + ttl * 1000)
    setResendAt(Date.now() + 60000)
    action.setNotice(
      'A verification code was requested for ' + parsed.data + '.',
    )
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    void action.run(async () => {
      if (mode === 'forgot') {
        await requestRecovery(emailSchema.parse(email))
        action.setNotice(
          'If this address has an account, a password reset link will arrive by email.',
        )
        return
      }
      if (mode === 'login') {
        await signIn(email, password, remember)
        navigate(useRoleHome && snapshot().isAdmin ? '/admin/cars' : next, {
          replace: true,
        })
        return
      }
      if (!expires) {
        await sendCode()
        return
      }
      if (!remaining)
        throw new Error('This code has expired. Request a new code.')
      await verifyOtp(mode, phone, code)
      navigate('/auth/callback?next=' + encodeURIComponent(next), {
        replace: true,
      })
    })
  }
  return (
    <>
      {' '}
      {isDemo && <DemoNote />}
      <Header
        title={
          mode === 'login'
            ? loginTitle
            : mode === 'forgot'
              ? 'Reset your password'
              : expires
                ? 'Check your phone'
                : mode === 'whatsapp'
                  ? 'Continue with WhatsApp'
                  : 'Continue with SMS'
        }
      >
        {mode === 'login'
          ? loginHelp
          : mode === 'forgot'
            ? 'Enter the email address you use with Dealationship.'
            : expires
              ? 'Enter the six-digit verification code to sign in.'
              : 'Enter your phone number with the country code.'}
      </Header>
      {mode === 'login' && (
        <>
          <div className="ba-providers ba-providers-single">
            <Button
              variant="outline"
              className="ba-google-button"
              disabled={action.busy}
              onClick={() => void action.run(() => googleLogin(useRoleHome ? '' : next))}
            >
              <GoogleMark /> Continue with Google
            </Button>
          </div>
          <div className="ba-or">
            <span />
            or continue with email
            <span />
          </div>
        </>
      )}
      <form className="ba-form" onSubmit={submit}>
        {mode === 'login' || mode === 'forgot' ? (
          <Field
            label="Email address"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        ) : (
          <Field
            label="Phone number"
            type="tel"
            autoComplete="tel"
            value={phone}
            disabled={Boolean(expires)}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        )}
        {mode === 'login' && (
          <>
            <Field
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="ba-options">
              {isDemo ? (
                <label>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Remember me
                </label>
              ) : (
                <span />
              )}
              <button
                className="ba-text"
                type="button"
                onClick={() => switchMode('forgot')}
              >
                Forgot password?
              </button>
            </div>
          </>
        )}
        {expires > 0 && (
          <>
            <Field
              label="Verification code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              hint={
                remaining
                  ? 'Expires in ' + Math.ceil(remaining / 60) + ' min.'
                  : 'Code expired. Request another code.'
              }
              required
            />
            <button
              type="button"
              className="ba-text"
              disabled={cooldown > 0 || action.busy}
              onClick={() => void action.run(sendCode)}
            >
              {cooldown ? 'Resend in ' + cooldown + 's' : 'Resend code'}
            </button>
          </>
        )}
        {(mode === 'whatsapp' || mode === 'sms') && isDemo && (
          <div className="ba-notice">
            Phone sign-in requires a connected{' '}
            {mode === 'sms' ? 'SMS' : 'WhatsApp'} provider. Email and the sample
            buyer account are available in this demo.
          </div>
        )}
        {action.feedback}
        <Submit busy={action.busy}>
          {mode === 'login'
            ? 'Sign in'
            : mode === 'forgot'
              ? 'Send reset link'
              : expires
                ? 'Verify and sign in'
                : 'Request verification code'}{' '}
          <ArrowRight size={17} />
        </Submit>
      </form>
      {mode === 'login' ? (
        <>
          {!adminDestination && (
            <p className="ba-signlink">
              New to Dealationship?{' '}
              <Link to={'/signup?next=' + encodeURIComponent(next)}>
                Create an account
              </Link>
            </p>
          )}
          {isDemo && (
            <div className="ba-demo-entry">
              <button
                className="ba-secondary"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await signIn(
                      'demo@buytogether.local',
                      'BuyTogether123!',
                      false,
                    )
                    navigate(next, { replace: true })
                  })
                }
              >
                Explore as a demo buyer <ArrowRight size={15} />
              </button>
              <Link
                to="/login?next=%2Fadmin"
                onClick={(e) => {
                  e.preventDefault()
                  void action.run(async () => {
                    await signIn(
                      'admin@buytogether.local',
                      'BuyTogether123!',
                      false,
                    )
                    navigate('/admin', { replace: true })
                  })
                }}
              >
                Open demo administration
              </Link>
            </div>
          )}
        </>
      ) : (
        <button
          className="ba-text ba-return"
          onClick={() => switchMode('login')}
        >
          <ChevronLeft size={16} /> Back to sign in
        </button>
      )}
    </>
  )
}
const initialProfile = {
  name: '',
  email: '',
  phone: '+91',
  locality: '',
  city: 'Hyderabad',
  state: 'Telangana',
  interests: [] as string[],
}
function Signup({
  next,
  onboarding = false,
}: {
  next: string
  onboarding?: boolean
}) {
  const { user } = useMarket(),
    navigate = useNavigate(),
    action = useAction()
  const [step, setStep] = useState(1),
    [details, setDetails] = useState({
      ...initialProfile,
      ...(onboarding && user
        ? {
            name: user.name,
            city: user.city || 'Hyderabad',
            state: user.state || 'Telangana',
            interests: user.interests,
            phone: typeof user.preferences['contact_phone'] === 'string' ? user.preferences['contact_phone'] : '+91',
            locality: typeof user.preferences['locality'] === 'string' ? user.preferences['locality'] : '',
          }
        : {}),
    })
  const [password, setPassword] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [terms, setTerms] = useState(false),
    [signedIn, setSignedIn] = useState(false),
    [resendAt, setResendAt] = useState(0)
  const cooldown = useCooldown(resendAt),
    dialog = useRef<HTMLDialogElement>(null)
  const edit = (p: Partial<typeof details>) =>
    setDetails((v) => ({ ...v, ...p }))
  useEffect(() => {
    if (!onboarding || !client) return
    let active = true
    void client.auth.getUser().then(({ data }) => {
      if (!active || !data.user) return
      const phone = data.user.user_metadata['contact_phone']
      if (typeof phone === 'string') setDetails((value) => value.phone === '+91' ? { ...value, phone } : value)
    })
    return () => { active = false }
  }, [onboarding])
  function submit(e: FormEvent) {
    e.preventDefault()
    void action.run(async () => {
      const schema =
        onboarding ? onboardingSchema : step === 2
          ? preferenceSchema
          : step === 1
            ? identitySchema
            : signupPasswordSchema
      const validated = schema.safeParse({
        ...details,
        password,
        confirmation,
        terms,
      })
      if (!validated.success) throw new Error(validated.error.issues[0].message)
      if (onboarding) {
        if (!terms)
          throw new Error('Review and accept the community terms to continue.')
        await finishOnboarding({
          name: details.name.trim(),
          city: details.city,
          state: details.state.trim(),
          interests: details.interests,
          phone: details.phone,
          locality: details.locality,
        })
        navigate(next, { replace: true })
        return
      }
      if (step === 3) {
        const active = await signUp(
          { ...details, ...identitySchema.parse(details), password },
          next,
        )
        setSignedIn(active)
        setResendAt(Date.now() + 60000)
      }
      setStep((s) => s + 1)
    })
  }
  if (step === 4)
    return (
      <>
        <div className="ba-success-icon">{signedIn ? <Check /> : <Mail />}</div>
        <Header
          title={signedIn ? 'Welcome to Dealationship.' : 'Check your inbox.'}
        >
          {signedIn
            ? 'Your buyer profile is ready. Explore offers and groups near ' +
              details.city +
              '.'
            : 'Open the verification link sent to ' +
              details.email +
              ' to activate your account.'}
        </Header>
        {action.feedback}
        {signedIn ? (
          <Link className="ba-primary" to={next}>
            Explore my dashboard <ArrowRight size={16} />
          </Link>
        ) : (
          <button
            className="ba-secondary"
            disabled={action.busy || cooldown > 0}
            onClick={() =>
              void action.run(async () => {
                await resendSignup(details.email, next)
                setResendAt(Date.now() + 60000)
                action.setNotice('Verification email requested.')
              })
            }
          >
            {cooldown
              ? 'Resend available in ' + cooldown + 's'
              : 'Resend verification email'}
          </button>
        )}
      </>
    )
  return (
    <>
      {isDemo && <DemoNote />}
      {!onboarding && (
        <div className="ba-steps" aria-label={'Step ' + step + ' of 4'}>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className={i <= step ? 'active' : ''} />
          ))}
          <small>{step} / 4</small>
        </div>
      )}
      <Header
        title={
          onboarding
            ? 'Make yourself at home.'
            : step === 1
              ? 'Join Dealationship.'
              : step === 2
                ? 'Where do you shop?'
                : 'Secure your account.'
        }
      >
        {onboarding || step === 2
          ? 'Choose your city and interests to discover relevant buying groups and offers.'
          : step === 1
            ? 'Start with a few details to create your buyer profile.'
            : 'Choose a strong password to keep your account private.'}
      </Header>
      {!onboarding && step === 1 && (
        <div className="ba-providers ba-providers-single">
          <Button variant="outline" className="ba-google-button" disabled={action.busy} onClick={() => void action.run(() => googleLogin(next))}>
            <GoogleMark /> Continue with Google
          </Button>
        </div>
      )}
      <form className="ba-form" onSubmit={submit}>
        {!onboarding && step === 1 && (
          <>
            <Field
              label="Full name"
              value={details.name}
              onChange={(e) => edit({ name: e.target.value })}
              autoComplete="name"
              required
              maxLength={80}
            />
            <Field
              label="Email address"
              type="email"
              value={details.email}
              onChange={(e) => edit({ email: e.target.value })}
              autoComplete="email"
              required
            />
            <Field
              label="Phone number"
              hint="Only used for your account. Your number stays private."
              value={details.phone}
              onChange={(e) => edit({ phone: e.target.value })}
              type="tel"
              autoComplete="tel"
              required
            />
          </>
        )}
        {(onboarding || step === 2) && (
          <Preferences {...details} includeName={onboarding} onChange={edit} />
        )}
        {onboarding && <>
          <Field label="Mobile number" hint="Private contact number. Adding it does not verify it." type="tel" autoComplete="tel" value={details.phone} onChange={(e) => edit({ phone: e.target.value })} required />
          <Field label="Locality" autoComplete="address-level3" maxLength={120} value={details.locality} onChange={(e) => edit({ locality: e.target.value })} required />
        </>}
        {!onboarding && step === 3 && (
          <>
            <Field
              type="password"
              label="Create password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint="Use at least 10 characters."
              required
            />
            <Field
              type="password"
              label="Confirm password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              required
            />
          </>
        )}
        {(onboarding || step === 3) && (
          <div className="ba-consent">
            <label>
              <input
                type="checkbox"
                checked={terms}
                onChange={(e) => setTerms(e.target.checked)}
                required
              />
              I accept the community terms.
            </label>
            <button
              type="button"
              className="ba-text"
              onClick={() => dialog.current?.showModal()}
            >
              Read terms
            </button>
          </div>
        )}
        {action.feedback}
        <Submit busy={action.busy}>
          {onboarding
            ? 'Save profile'
            : step === 3
              ? 'Create account'
              : 'Continue'}{' '}
          <ArrowRight size={16} />
        </Submit>
      </form>
      {!onboarding && step > 1 && (
        <button
          className="ba-text ba-return"
          onClick={() => {
            setStep(step - 1)
            action.setError('')
          }}
        >
          <ChevronLeft size={15} /> Previous step
        </button>
      )}
      {!onboarding && (
        <p className="ba-signlink">
          Already a member?{' '}
          <Link to={'/login?next=' + encodeURIComponent(next)}>Sign in</Link>
        </p>
      )}
      <dialog className="ba-dialog" ref={dialog}>
        <h2>Community terms</h2>
        <p>
          Share accurate listings, communicate respectfully, and report
          misleading offers. Use public meeting places and keep personal details
          private.
        </p>
        <p>
          Joining a group expresses interest. Buyers agree on prices directly
          with sellers and pay sellers directly. Target discounts are estimates.
        </p>
        <button className="ba-primary" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  )
}
function Callback({ next }: { next: string }) {
  const router = useRouter(),
    [error, setError] = useState('')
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
      if (active) setError(e.message)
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
          to={'/login?next=' + encodeURIComponent(next)}
        >
          Return to sign in
        </Link>
      )}
    </>
  )
}
function Recovery() {
  const action = useAction(),
    [password, setPassword] = useState(''),
    [confirmation, setConfirmation] = useState(''),
    [done, setDone] = useState(false)
  return (
    <>
      <Header title={done ? 'Password updated.' : 'Choose a new password.'}>
        {done
          ? 'Your account is ready to open.'
          : 'Use the recovery link from your email to set your new password.'}
      </Header>
      {done ? (
        <Link className="ba-primary" to="/dashboard">
          Open dashboard
        </Link>
      ) : (
        <form
          className="ba-form"
          onSubmit={(e) => {
            e.preventDefault()
            void action.run(async () => {
              const parsed = passwordSchema.safeParse(password)
              if (!parsed.success)
                throw new Error(parsed.error.issues[0].message)
              if (password !== confirmation)
                throw new Error('The passwords must match.')
              await resetPassword(password)
              setDone(true)
            })
          }}
        >
          <Field
            label="New password"
            type="password"
            value={password}
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Field
            label="Confirm new password"
            type="password"
            value={confirmation}
            autoComplete="new-password"
            onChange={(e) => setConfirmation(e.target.value)}
            required
          />
          {action.feedback}
          <Submit busy={action.busy}>Update password</Submit>
        </form>
      )}
    </>
  )
}
export default function Auth() {
  const { pathname } = useLocation(),
    [params] = useSearchParams(),
    next = safeNext(params.get('next'))
  const content =
    pathname === '/signup' ? (
      <Signup next={next} />
    ) : pathname === '/auth/onboarding' ? (
      <RequireAuth>
        <Signup next={next} onboarding />
      </RequireAuth>
    ) : pathname === '/auth/callback' ? (
      <Callback next={next} />
    ) : pathname === '/auth/reset' ? (
      <Recovery />
    ) : (
      <Login next={next} useRoleHome={!params.get('next')} />
    )
  return <AuthFrame>{content}</AuthFrame>
}
