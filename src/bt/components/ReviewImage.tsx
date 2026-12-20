import { useQuery } from '@tanstack/react-query'
import { reviewImagePreview } from '../data/offerReview.functions'
import { ZoomImage } from './ZoomImage'

export function ReviewImage({ image, alt, className }: { image: string; alt: string; className?: string }) {
  const prefix = '/api/public/media/listing-images/'
  const { data } = useQuery({
    queryKey: ['review-image', image],
    queryFn: () => reviewImagePreview({ data: { path: image.slice(prefix.length) } }),
    enabled: image.startsWith(prefix),
    staleTime: 60_000,
    retry: false,
  })
  return data ? <ZoomImage src={data} alt={alt} className={className} /> : <span role="status">Processing image…</span>
}
