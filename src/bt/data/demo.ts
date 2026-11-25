import type { DemoStore } from './seed'
import { demoId, makeSeed } from './seed'
import type { Profile } from './types'

export const STORE = 'buytogether.market.v1'
const SESSION = STORE + '.user'
let cache: DemoStore | undefined
export const demoCurrent = () =>
  sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION)
export const storedDemo = (): DemoStore => {
  const raw = localStorage.getItem(STORE)
  if (raw) {
    const store = JSON.parse(raw) as DemoStore
    store.carInterestContacts ??= []
    return store
  }
  if (!cache) cache = makeSeed()
  localStorage.setItem(STORE, JSON.stringify(cache))
  return cache
}
export function setDemoSession(id: string | null, remember = true) {
  sessionStorage.removeItem(SESSION)
  localStorage.removeItem(SESSION)
  if (id) (remember ? localStorage : sessionStorage).setItem(SESSION, id)
}
export async function transact<T>(
  update: (store: DemoStore) => T | Promise<T>,
) {
  const run = async () => {
    const current = storedDemo(),
      result = await update(current)
    localStorage.setItem(STORE, JSON.stringify(current))
    return result
  }
  return navigator.locks ? navigator.locks.request(STORE, run) : run()
}
const encode = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
async function derive(password: string, salt: string) {
  const utf = new TextEncoder(),
    key = await crypto.subtle.importKey(
      'raw',
      utf.encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    )
  return encode(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: utf.encode(salt),
        iterations: 120000,
        hash: 'SHA-256',
      },
      key,
      256,
    ),
  )
}
export async function registerDemo(
  input: Partial<Profile> & { email?: string; phone?: string },
  password: string,
) {
  const email = input.email?.trim().toLowerCase()
  if (
    !email ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    !input.name?.trim() ||
    password.length < 8
  )
    throw new Error(
      'Enter a name, valid email and at least 8 password characters.',
    )
  const name = input.name.trim()
  return transact(async (s) => {
    if (
      s.accounts.some((a) => a.email === email) ||
      ['demo@buytogether.local', 'admin@buytogether.local'].includes(email)
    )
      throw new Error('An account already uses that email.')
    const id = crypto.randomUUID(),
      salt = crypto.randomUUID(),
      hash = await derive(password, salt)
    const p: Profile = {
      id,
      name,
      city: input.city || 'Hyderabad',
      state: input.state || '',
      interests: input.interests || [],
      avatar: '',
      createdAt: new Date().toISOString(),
      status: 'active',
      verified: false,
      completed: 0,
      preferences: input.preferences || {},
    }
    s.accounts.push({ id, email, phone: input.phone, salt, hash })
    s.profiles.push(p)
    return p
  })
}
export async function checkDemo(email: string, password: string) {
  const normalized = email.trim().toLowerCase(),
    db = storedDemo()
  let id: string | undefined
  if (
    password === 'BuyTogether123!' &&
    ['demo@buytogether.local', 'admin@buytogether.local'].includes(normalized)
  ) {
    id = demoId(1, normalized.startsWith('admin') ? 1 : 0)
  } else {
    const account = db.accounts.find((a) => a.email === normalized)
    if (account && (await derive(password, account.salt)) === account.hash)
      id = account.id
  }
  if (!id || db.profiles.find((p) => p.id === id)?.status !== 'active')
    throw new Error('Unable to sign in with those credentials.')
  return id
}
export const uuid = () => crypto.randomUUID()
export const now = () => new Date().toISOString()
export function notify(
  s: DemoStore,
  userId: string,
  title: string,
  body: string,
  link: string,
) {
  if (
    s.profiles.find((p) => p.id === userId)?.preferences.notifications === false
  )
    return
  s.notifications.unshift({
    id: uuid(),
    title,
    body,
    link,
    userId,
    read: false,
    createdAt: now(),
  })
}
export function activity(s: DemoStore, userId: string, body: string) {
  s.activities.unshift({ id: uuid(), userId, body, createdAt: now() })
}
export function demoActor(s: DemoStore) {
  const id = demoCurrent()
  if (!id || !s.profiles.some((p) => p.id === id && p.status === 'active'))
    throw new Error('Sign in to continue.')
  return id
}
export const demoAdmin = (id: string | null) => id === demoId(1, 1)
