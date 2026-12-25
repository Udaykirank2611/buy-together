import { useQuery } from '@tanstack/react-query'
import { reviewImagePreview } from '../data/offerReview.functions'
import { ZoomImage } from './ZoomImage'
import { photoPrefix } from '../data/gallery'

export function ReviewImage({ image, alt, className }: { image: string; alt: string; className?: string }) {
  const [path, index] = image.slice(photoPrefix.length).split('?photo=')
  const { data, isError } = useQuery({
    queryKey: ['review-image', image],
    queryFn: () => reviewImagePreview({ data: { path, index: Number(index || 0) } }),
    enabled: image.startsWith(photoPrefix),
    staleTime: 60_000,
    refetchInterval: 90_000,
    retry: false,
  })
  return data ? <ZoomImage src={data} alt={alt} className={className} /> : <span role="status">{isError ? 'Preview unavailable' : 'Processing image…'}</span>
}
