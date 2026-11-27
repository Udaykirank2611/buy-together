import { useEffect, useRef, useState } from 'react'
import { Map, Marker, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { cityCoordinates } from '../data/domain'
import { approximateCoordinate, type RoomData } from './model'

export default function LocationMap({
  location,
  onPick,
}: {
  location: RoomData['location']
  onPick: (lat: number, lng: number) => void
}) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<Map | null>(null),
    marker = useRef<Marker | null>(null)
  const pick = useRef(onPick)
  const start = useRef(location)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    pick.current = onPick
  }, [onPick])
  useEffect(() => {
    if (!el.current) return
    try {
      const l = start.current,
        city = cityCoordinates[l.city]
      const lat = l.lat ?? city?.[0] ?? 22,
        lng = l.lng ?? city?.[1] ?? 79
      const view = new Map({
        container: el.current,
        center: [lng, lat],
        zoom: l.lat !== null || city ? 11 : 4,
        scrollZoom: false,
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
      })
      map.current = view
      view.addControl(new NavigationControl({ showCompass: false }))
      view.on('click', (event) =>
        pick.current(
          approximateCoordinate(event.lngLat.lat),
          approximateCoordinate(event.lngLat.wrap().lng),
        ),
      )
      view.on('error', () => setFailed(true))
    } catch {
      setFailed(true)
    }
    return () => {
      marker.current?.remove()
      marker.current = null
      map.current?.remove()
      map.current = null
    }
  }, [])
  useEffect(() => {
    if (!map.current || location.lat === null || location.lng === null) return
    const point: [number, number] = [location.lng, location.lat]
    const pin = marker.current ?? new Marker({ color: '#166756' })
    pin.setLngLat(point).addTo(map.current)
    marker.current = pin
    map.current.panTo(point, { duration: 0 })
  }, [location.lat, location.lng])
  return (
    <div className="room-map-picker">
      <div
        ref={el}
        aria-label="Choose an approximate locality on the map"
        className="room-map-canvas"
      />
      <button
        type="button"
        className="bt-btn"
        disabled={failed}
        onClick={() => {
          const center = map.current?.getCenter()
          if (center)
            onPick(approximateCoordinate(center.lat), approximateCoordinate(center.wrap().lng))
        }}
      >
        Use map centre
      </button>
      <small>
        {failed
          ? 'Map tiles could not load. Enter your city and locality below.'
          : 'Choose a point near the property, or move the map and use its centre.'}
      </small>
    </div>
  )
}
