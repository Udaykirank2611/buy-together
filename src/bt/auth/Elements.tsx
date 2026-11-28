import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import {
  Eye,
  EyeOff,
  LoaderCircle,
  ArrowUpRight,
  UsersRound,
  MapPin,
  MoveLeft,
} from 'lucide-react'
import { Link } from '@/bt/router'
import Brand from '../components/Brand'
import { cityStates, interestOptions } from './validation'

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="bt-auth">
      <aside className="ba-art">
        <img className="ba-photo" src="/images/hero.webp" alt="" />
        <div className="ba-art-inner">
          <Link to="/" aria-label="Dealationship home" className="ba-brand">
            <Brand light />
          </Link>
          <div className="ba-editorial">
            <div className="ba-location">
              <MapPin size={15} /> Community buying in India
            </div>
            <h2>
              Good things
              <br />
              happen <em>together.</em>
            </h2>
            <p className="ba-lead">Your wallet deserves a better relationship.</p>
            <p>
              Find someone nearby who wants the same thing. Share an offer, form
              a group, and make your next purchase count.
            </p>
            <div className="ba-model">
              <UsersRound size={22} />
              <div>
                <strong>One community. Two ways to save.</strong>
                <span>Split an offer or negotiate as a group.</span>
              </div>
              <ArrowUpRight size={18} />
            </div>
          </div>
        </div>
      </aside>
      <section className="ba-form-side">
        <Link className="ba-back" to="/">
          <MoveLeft size={17} /> Back to home
        </Link>
        <div className="ba-panel">{children}</div>
      </section>
    </main>
  )
}
export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId()
  const [show, setShow] = useState(false)
  const password = props.type === 'password'
  return (
    <div className="ba-field">
      <label htmlFor={id}>{label}</label>
      <div className="ba-input-wrap">
        <input
          {...props}
          type={password && show ? 'text' : props.type}
          id={id}
          aria-describedby={hint ? id + '-hint' : undefined}
        />
        {password && (
          <button
            type="button"
            className="ba-eye"
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {hint && <small id={id + '-hint'}>{hint}</small>}
    </div>
  )
}
export function Submit({
  busy,
  children,
}: {
  busy: boolean
  children: ReactNode
}) {
  return (
    <button type="submit" className="ba-primary" disabled={busy}>
      {busy && <LoaderCircle className="ba-spin" size={17} />} {children}
    </button>
  )
}
export function Header({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <header className="ba-head">
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  )
}
export function DemoNote() {
  return (
    <p className="ba-demo">
      <span /> Local demo · fictional marketplace data
    </p>
  )
}
export function Preferences({
  name,
  city,
  state,
  interests,
  onChange,
  includeName = false,
}: {
  name: string
  city: string
  state: string
  interests: string[]
  onChange: (p: {
    name?: string
    city?: string
    state?: string
    interests?: string[]
  }) => void
  includeName?: boolean
}) {
  return (
    <>
      {includeName && (
        <Field
          label="Full name"
          value={name}
          onChange={(e) => onChange({ name: e.target.value })}
          autoComplete="name"
          maxLength={80}
          required
        />
      )}
      <div className="ba-cols">
        <label className="ba-field">
          City
          <select
            value={city}
            onChange={(e) =>
              onChange({
                city: e.target.value,
                state: cityStates[e.target.value],
              })
            }
          >
            {Object.keys(cityStates).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <Field
          label="State"
          value={state}
          onChange={(e) => onChange({ state: e.target.value })}
          autoComplete="address-level1"
          required
        />
      </div>
      <fieldset className="ba-interests">
        <legend>Shopping interests</legend>
        <div>
          {interestOptions.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={interests.includes(item)}
              onClick={() =>
                onChange({
                  interests: interests.includes(item)
                    ? interests.filter((i) => i !== item)
                    : [...interests, item],
                })
              }
            >
              {item}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  )
}
