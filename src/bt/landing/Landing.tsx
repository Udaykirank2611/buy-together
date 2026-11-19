import { useState, useSyncExternalStore, lazy, Suspense } from 'react'
import { Navigation, Hero, Stats, TwoWays } from './Opening'
import { CityDialog, initialCity } from './Location'
import { Closing } from './Closing'
import { refresh, useMarket } from '../data'
import './landing.css'
const DiscoverySections = lazy(() => import('./DiscoverySections'))
const subscribeToMount = () => () => {}
const inBrowser = () => true
const atBuild = () => false
export default function Landing() {
  const { error } = useMarket()
  const interactive = useSyncExternalStore(subscribeToMount, inBrowser, atBuild)
  const [preferredCity, setCity] = useState(initialCity),
    [cityOpen, setCityOpen] = useState(false)
  const city = interactive ? preferredCity : 'Hyderabad'
  function changeCity(v: string) {
    setCity(v)
    try {
      localStorage.setItem('buytogether.discovery.city', v)
    } catch {
      /* City selection still works for this visit. */
    }
  }
  return (
    <div
      id="top"
      className="bt-landing"
      data-build-preview={interactive ? undefined : ''}
    >
      <a className="bt-skip" href="#main-content">
        Skip to content
      </a>
      <Navigation />
      {error && (
        <div className="bt-service-status" role="alert">
          <span>{error}</span>
          <button onClick={() => void refresh()}>Try again</button>
        </div>
      )}
      <main id="main-content">
        <Hero city={city} chooseCity={() => setCityOpen(true)} />
        <Stats />
        <TwoWays city={city} />
        {interactive && (
          <Suspense
            fallback={
              <div
                className="bt-loading"
                role="status"
                aria-label="Loading local listings"
              />
            }
          >
            <DiscoverySections
              city={city}
              chooseCity={() => setCityOpen(true)}
            />
          </Suspense>
        )}
      </main>
      {interactive && <Closing city={city} />}
      <CityDialog
        open={cityOpen}
        close={() => setCityOpen(false)}
        city={city}
        select={changeCity}
      />
    </div>
  )
}
