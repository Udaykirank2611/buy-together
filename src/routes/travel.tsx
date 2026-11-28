import { createFileRoute } from '@tanstack/react-router'
import { Shell } from '@/bt/Shell'
import { TravelPage } from '@/bt/travel/TravelPage'

export const Route = createFileRoute('/travel')({
  ssr: false,
  head: () => ({ meta: [
    { title: 'Travel & Tourism · Coming soon | Dealationship' },
    { name: 'description', content: 'Join the Dealationship Travel & Tourism waitlist for shared travel opportunities.' },
    { property: 'og:title', content: 'Travel & Tourism · Coming soon | Dealationship' },
    { property: 'og:description', content: 'Join the Dealationship Travel & Tourism waitlist for shared travel opportunities.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: () => (
    <Shell>
      <TravelPage />
    </Shell>
  ),
})
