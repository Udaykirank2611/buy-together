import { createFileRoute } from '@tanstack/react-router'
import { Shell } from '@/bt/Shell'
import { TravelPage } from '@/bt/travel/TravelPage'

export const Route = createFileRoute('/travel')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Travel & Tourism · Coming soon | BuyTogether' }] }),
  component: () => (
    <Shell>
      <TravelPage />
    </Shell>
  ),
})
