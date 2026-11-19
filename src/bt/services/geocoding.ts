import { client } from '../data/store'
import { cityCoordinates, distanceKm, localities } from '../data/domain'
import { queryClient } from './queryClient'
export type PublicPoint = { lat: number; lng: number }
/** Resolve only a public shopping locality. Exact device positions never leave the browser. */
export async function lookupPublicArea(
  city: string,
  area: string,
): Promise<PublicPoint | null> {
  const normalize = (s: string) => s.trim().toLocaleLowerCase('en-IN')
  const known =
    city === 'Hyderabad' &&
    localities.find((p) => normalize(p.name) === normalize(area))
  if (known) return { lat: known.lat, lng: known.lng }
  if (!area.trim() || !cityCoordinates[city]) return null
  if (
    normalize(area) === normalize(city) ||
    normalize(area) === normalize(city + ' centre')
  ) {
    const [lat, lng] = cityCoordinates[city]
    return { lat, lng }
  }
  if (!client || import.meta.env.VITE_GEOCODING_ENABLED !== 'true') return null
  const service = client
  return queryClient.fetchQuery({
    queryKey: ['public-locality', city, normalize(area)],
    staleTime: 86_400_000,
    queryFn: async () => {
      const { data, error } = await service.functions.invoke(
        'geocode-public-area',
        { body: { city, area: area.trim() } },
      )
      if (
        error ||
        !data ||
        typeof data.lat !== 'number' ||
        typeof data.lng !== 'number'
      )
        return null
      return distanceKm(...cityCoordinates[city], data.lat, data.lng) <= 75
        ? { lat: data.lat, lng: data.lng }
        : null
    },
  })
}
