import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { cityCoordinates } from '../data/domain'
import type { Place } from './DiscoveryMap'
export default function StreetMap({
  city,
  places,
  select,
}: {
  city: string
  places: Place[]
  select: (area: string) => void
}) {
  const container = useRef<HTMLDivElement>(null),
    [error, setError] = useState('')
  useEffect(() => {
    if (!container.current) return
    let map: maplibregl.Map | undefined
    try {
      const [lat, lng] = cityCoordinates[city] || cityCoordinates.Hyderabad
      map = new maplibregl.Map({
        container: container.current,
        style: import.meta.env.VITE_MAP_STYLE_URL || {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution:
                '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            },
          },
          layers: [{ id: 'streets', type: 'raster', source: 'osm' }],
        },
        center: [lng, lat],
        zoom: 10,
        scrollZoom: false,
      })
      map.on('error', () =>
        setError(
          'Street tiles are unavailable. You can select a locality below.',
        ),
      )
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        'top-right',
      )
      const bounds = new maplibregl.LngLatBounds()
      for (const p of places) {
        const button = document.createElement('button')
        button.className = 'bt-street-pin'
        button.title = p.name
        button.setAttribute('aria-label', p.name)
        button.addEventListener('click', () => select(p.name))
        new maplibregl.Marker({ element: button })
          .setLngLat([p.lng, p.lat])
          .addTo(map)
        bounds.extend([p.lng, p.lat])
      }
      if (places.length)
        map.fitBounds(bounds, { padding: 38, maxZoom: 13, duration: 0 })
    } catch {
      setError(
        'Your browser could not open the street map. Use the locality list below.',
      )
    }
    return () => map?.remove()
  }, [city, places, select])
  return (
    <div className="bt-street">
      <div className="bt-street-canvas" ref={container} />
      {error && <p role="status">{error}</p>}
    </div>
  )
}
