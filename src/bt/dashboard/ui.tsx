import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { CheckCircle2, CircleAlert, Inbox, LoaderCircle, X } from 'lucide-react'

const NoticeContext = createContext<(text: string, error?: boolean) => void>(
  () => undefined,
)
export function Feedback({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{
    text: string
    error: boolean
    stamp: number
  } | null>(null)
  const notify = useCallback(
    (text: string, error = false) =>
      setNotice({ text, error, stamp: Date.now() }),
    [],
  )
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(null), 5500)
      return () => clearTimeout(timer)
    }
  }, [notice])
  return (
    <NoticeContext.Provider value={notify}>
      {children}
      {notice && (
        <div
          className={'bt-toast ' + (notice.error ? 'bad' : '')}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.error ? (
            <CircleAlert size={20} />
          ) : (
            <CheckCircle2 size={20} />
          )}
          <span>{notice.text}</span>
          <button
            type="button"
            className="bt-icon"
            aria-label="Dismiss message"
            onClick={() => setNotice(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </NoticeContext.Provider>
  )
}
export const useNotice = () => useContext(NoticeContext)
export function useTask() {
  const notify = useNotice(),
    lock = useRef(false)
  const [busy, setBusy] = useState(false)
  async function run(fn: () => Promise<unknown>, success?: string) {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    try {
      await fn()
      if (success) notify(success)
      return true
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : 'The change could not be saved. Please try again.',
        true,
      )
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { run, busy }
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null),
    label = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="bt-dialog"
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const rect = ref.current!.getBoundingClientRect()
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            close()
        }
      }}
    >
      <header>
        <h2 id={label}>{title}</h2>
        <button
          className="bt-icon"
          type="button"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function Empty({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="bt-empty">
      <span className="bt-empty-icon">
        <Inbox size={26} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}
export function Heading({
  kicker,
  title,
  sub,
  action,
}: {
  kicker?: string
  title: string
  sub?: string
  action?: ReactNode
}) {
  return (
    <header className="bt-heading">
      <div>
        {kicker && <span className="bt-kicker">{kicker}</span>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </header>
  )
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="bt-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Busy({
  busy,
  children,
}: {
  busy: boolean
  children: ReactNode
}) {
  return (
    <>
      {busy && <LoaderCircle className="bt-spin" size={16} />} {children}
    </>
  )
}
export function Initials({
  name,
  small = false,
}: {
  name: string
  small?: boolean
}) {
  return (
    <span aria-hidden className={'bt-avatar ' + (small ? 'small' : '')}>
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join('')
        .toUpperCase() || 'B'}
    </span>
  )
}
export const niceDate = (input: string) => {
  const date = new Date(input)
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Unspecified'
}
export const askShare = async (title: string) => {
  if (navigator.share) {
    try {
      await navigator.share({ title, url: location.href })
      return 'Share sheet opened'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError')
        return ''
      throw error
    }
  }
  await navigator.clipboard.writeText(location.href)
  return 'Link copied'
}
