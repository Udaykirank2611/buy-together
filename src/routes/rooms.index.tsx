import { createFileRoute } from '@tanstack/react-router'
import { Shell } from '@/bt/Shell'
import { RoomExplore } from '@/bt/rooms/discovery'

export const Route = createFileRoute('/rooms/')({
  ssr: false,
  head: () => ({ meta: [
    { title: 'Find a room or roommate | BuyTogether' },
    { name: 'description', content: 'Find shared rooms and compatible roommates near you on BuyTogether.' },
    { property: 'og:title', content: 'Find a room or roommate | BuyTogether' },
    { property: 'og:description', content: 'Find shared rooms and compatible roommates near you on BuyTogether.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: () => (
    <Shell>
      <RoomExplore />
    </Shell>
  ),
})
