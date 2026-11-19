import { useEffect } from 'react'
import { Categories, Deals, Vehicles } from './Collections'
import { Guides, Matching, Trust, Stories, FAQ } from './Editorial'
import Calculator from './Calculator'
import DiscoveryMap from './DiscoveryMap'

export default function DiscoverySections({
  city,
  chooseCity,
}: {
  city: string
  chooseCity: () => void
}) {
  useEffect(() => {
    if (location.hash)
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return (
    <>
      <Deals city={city} />
      <Vehicles city={city} />
      <Vehicles city={city} bikes />
      <Guides />
      <Categories city={city} />
      <Matching />
      <DiscoveryMap city={city} chooseCity={chooseCity} />
      <Calculator />
      <Trust />
      <Stories />
      <FAQ />
    </>
  )
}
