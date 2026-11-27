import { createFileRoute } from '@tanstack/react-router'
import { Shell } from '@/bt/Shell'
import { TravelPage } from '@/bt/travel/TravelPage'

export const Route = createFileRoute('/travel')({
  ssr: false,
  head: () => ({ meta: [
    { title: 'Travel & Tourism · Coming soon | BuyTogether' },
    { name: 'description', content: 'Join the BuyTogether Travel & Tourism waitlist for shared travel opportunities.' },
    { property: 'og:title', content: 'Travel & Tourism · Coming soon | BuyTogether' },
    { property: 'og:description', content: 'Join the BuyTogether Travel & Tourism waitlist for shared travel opportunities.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: () => (
    <Shell>
      <TravelPage />
    </Shell>
  ),
})
