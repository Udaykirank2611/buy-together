import { createFileRoute } from '@tanstack/react-router'
import { Shell } from '@/bt/Shell'
import { RoomExplore } from '@/bt/rooms/discovery'

export const Route = createFileRoute('/rooms/')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Find a room or roommate | BuyTogether' }] }),
  component: () => (
    <Shell>
      <RoomExplore />
    </Shell>
  ),
})
