import { createFileRoute } from '@tanstack/react-router'
import { lazy } from 'react'
import { Shell } from '@/bt/Shell'
import { Link } from '@/bt/router'
import { RequireAuth } from '@/bt/auth/Auth'
import { RoomDetails, RoomExplore, RoomSafety } from '@/bt/rooms/discovery'

const RoomForm = lazy(() => import('@/bt/rooms/form'))
export const Route = createFileRoute('/rooms/$')({
  ssr: false,
  head: () => ({ meta: [
    { title: 'Room Sharing | Dealationship' },
    { name: 'description', content: 'Explore room details, manage your room listing, and connect safely through Dealationship.' },
    { property: 'og:title', content: 'Room Sharing | Dealationship' },
    { property: 'og:description', content: 'Explore room details, manage your room listing, and connect safely through Dealationship.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: RoomRoute,
})

function RoomRoute() {
  const { _splat = '' } = Route.useParams()
  const [id, action, ...extra] = _splat.replace(/\/$/, '').split('/')
  let content
  if (!id) content = <RoomExplore />
  else if (id === 'safety' && !action) content = <RoomSafety />
  else if (id === 'new' && !action)
    content = (
      <RequireAuth>
        <RoomForm key="new" />
      </RequireAuth>
    )
  else if (
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) &&
    !extra.length &&
    (!action || action === 'edit')
  )
    content = action ? (
      <RequireAuth>
        <RoomForm key={id} listingId={id} />
      </RequireAuth>
    ) : (
      <RoomDetails id={id} />
    )
  else
    content = (
      <main className="bt-status-page">
        <h1>Room page unavailable</h1>
        <Link to="/rooms">Explore rooms</Link>
      </main>
    )
  return <Shell>{content}</Shell>
}
