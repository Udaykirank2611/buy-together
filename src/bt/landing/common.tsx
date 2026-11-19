import { ArrowRight, MapPin, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from '@/bt/router'
export const image = (name: string) => '/images/' + name + '.webp'
export const catalog = (
  kind: 'offers' | 'groups',
  city?: string,
  category?: string,
) => {
  const p = new URLSearchParams()
  if (city) p.set('city', city)
  if (category) p.set('category', category)
  return '/dashboard/' + kind + (p.size ? '?' + p : '')
}
export function SectionHead({
  eyebrow,
  title,
  children,
  action,
}: {
  eyebrow?: string
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="bt-section-head">
      <div>
        {eyebrow && <p className="bt-home-kicker">{eyebrow}</p>}
        <h2>{title}</h2>
        {children && <p className="bt-home-sub">{children}</p>}
      </div>
      {action}
    </div>
  )
}
export function TextLink({
  to,
  children,
}: {
  to: string
  children: ReactNode
}) {
  return (
    <Link className="bt-text-link" to={to}>
      {children}
      <ArrowRight size={16} />
    </Link>
  )
}
export function Avatars({
  start = 1,
  count = 3,
}: {
  start?: number
  count?: number
}) {
  return (
    <span className="bt-avatars" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <img
          key={i}
          loading="lazy"
          fetchPriority="low"
          width="30"
          height="30"
          src={image('avatar-' + (1 + ((start + i - 1) % 8)))}
          alt=""
        />
      ))}
    </span>
  )
}
export function Progress({ value, total }: { value: number; total: number }) {
  return (
    <div
      className="bt-progress"
      role="progressbar"
      aria-label="Buyer participation"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={total}
    >
      <i style={{ width: Math.min(100, (value / total) * 100) + '%' }} />
    </div>
  )
}
export function ListingMeta({
  city,
  joined,
  capacity,
}: {
  city: string
  joined: number
  capacity: number
}) {
  return (
    <div className="bt-list-meta">
      <span>
        <MapPin size={13} />
        {city}
      </span>
      <span>
        <Users size={13} />
        {joined}/{capacity} buyers
      </span>
    </div>
  )
}
