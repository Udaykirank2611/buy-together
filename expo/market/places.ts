import { areaCentre, cityName, distanceKm, nearbyCity, point, type Point } from "./geo";

export type Place = { city: string; area: string; description: string; point: Point; store?: string; landmark?: string };
export type PinPlace = Place & { nearby?: Place[] };
type NativeAddress = { city: string | null; district: string | null; isoCountryCode: string | null };
type Feature = { properties?: Record<string, unknown>; geometry?: { coordinates?: number[] } };
const base = (process.env.EXPO_PUBLIC_PHOTON_URL?.trim() || "https://photon.komoot.io").replace(/\/+$/, "");

async function request(path: string, signal: AbortSignal): Promise<Feature[]> {
  const response = await fetch(base + path + "&lang=en", { signal });
  if (!response.ok) throw new Error("Map search is unavailable.");
  const data = await response.json();
  return Array.isArray(data?.features) ? data.features : [];
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asPlace(feature: Feature, mode: "city" | "area" | "pin", hint = ""): Place | null {
  const p = feature?.properties;
  const coords = feature?.geometry?.coordinates;
  if (!p || !Array.isArray(coords) || text(p.countrycode).toUpperCase() !== "IN") return null;
  const position = point(coords[1], coords[0]);
  if (!position || p.type === "state" || p.type === "country") return null;

  const cityLayer = p.type === "city" || p.osm_value === "city" || p.osm_value === "town";
  const district = text(p.district).replace(/^ward\s+\d+\s+/i, "");
  const state = text(p.state);
  const name = text(p.name);
  const centre = areaCentre(hint);
  const fallback = hint && (!centre || distanceKm(position, centre) <= 75) ? hint : nearbyCity(position);
  const city = cityName(text(p.city) || (cityLayer ? name : "") || fallback || district || text(p.county));
  if (!city || (mode === "city" && !cityLayer && !text(p.city))) return null;

  // Photon classifies both residences and shops as houses. Only use a
  // business name if the map explicitly identifies a retail/food venue.
  const kind = text(p.osm_key);
  const category = text(p.osm_value);
  const business = (kind === "shop" && !["no", "vacant", "closed"].includes(category))
    || (kind === "amenity" && ["cafe", "restaurant", "fast_food", "ice_cream", "pharmacy", "marketplace"].includes(category));
  const store = mode !== "city" && business ? name.slice(0, 180) : "";
  const neighbourhood = p.type === "locality" || p.type === "district";
  const landmark = ["railway", "public_transport", "tourism", "leisure"].includes(kind) && name ? name.slice(0, 180) : "";
  const publicName = neighbourhood || landmark || (mode === "area" && p.type !== "house" && !business);
  const locality = text(p.locality) || text(p.neighbourhood);
  const candidates = mode === "pin" || store
    ? [locality, neighbourhood && name, district, p.type === "street" && name]
    : [publicName && name, locality, district];
  const area = mode === "city" || cityLayer ? "" : candidates.find((value): value is string =>
    !!value && cityName(value).toLowerCase() !== city.toLowerCase() && value.toLowerCase() !== state.toLowerCase()) || "";
  const description = [...new Set([store || landmark, area, city, state].filter(Boolean))].join(", ");
  return { city, area: area.slice(0, 100), description, point: position,
    ...(store ? { store } : {}), ...(landmark ? { landmark } : {}) };
}

export async function searchPlaces(
  query: string, city: string, signal: AbortSignal, mode: "city" | "area" = city.trim() ? "area" : "city",
): Promise<Place[]> {
  const term = query.trim();
  if (term.length < 2 || signal.aborted) return [];
  const hint = mode === "area" ? cityName(city) : "";
  const centre = areaCentre(hint);
  const q = hint && !centre ? term + " " + hint : term;
  const bias = centre ? `&lat=${centre.lat}&lon=${centre.lng}` : "";
  const layers = mode === "area" ? "&layer=district&layer=locality&layer=street&layer=other&layer=house" : "&layer=city";
  const features = await request("/api/?q=" + encodeURIComponent(q) + "&countrycode=IN&limit=8" + layers + bias, signal);
  const results = new Map<string, Place>();
  for (const feature of features) {
    const place = asPlace(feature, mode, hint);
    if (!place || (mode === "area" && !place.area && !place.store && !place.landmark)) continue;
    if (feature.properties?.type === "house" && !place.store && !place.landmark) continue;
    const key = place.description.toLowerCase();
    if (!results.has(key)) results.set(key, place);
  }
  return [...results.values()];
}

export async function reversePlace(
  position: Point, signal: AbortSignal, native?: () => Promise<NativeAddress | undefined>,
): Promise<PinPlace | null> {
  if (signal.aborted || !point(position.lat, position.lng)) return null;
  const features = await request(`/reverse?lat=${position.lat}&lon=${position.lng}&radius=1&limit=15`, signal)
    .catch(() => []);
  if (signal.aborted) return null;
  const matches = features.map(feature => asPlace(feature, "pin"))
    .filter((place): place is Place => !!place)
    .map(place => ({ place, metres: distanceKm(position, place.point) * 1000 }))
    .filter(match => match.metres <= 1000)
    .sort((a, b) => a.metres - b.metres);
  const closest = matches[0]?.place;
  let city = closest?.city || "";
  let area = matches.find(m => m.place.city === city && m.place.area)?.place.area ?? "";
  if ((!area || !city) && native) {
    const address = await native().catch(() => undefined);
    if (signal.aborted) return null;
    if (address?.isoCountryCode === "IN") {
      const nativeCity = cityName(address.city || "");
      city ||= nativeCity;
      if (nativeCity === city && address.district && cityName(address.district) !== city)
        area ||= address.district.trim().slice(0, 100);
    }
  }
  if (!city) return null;
  // Never guess between adjacent shops in a mall. Offer them for explicit
  // selection and always preserve the actual pin when filling automatically.
  const venues = matches.filter(({ place, metres }) => metres <= 150 && place.city === city && place.store);
  const nearest = venues[0];
  const ambiguous = nearest && venues.some(({ place, metres }) =>
    place.store !== nearest.place.store && metres - nearest.metres < 12);
  const store = nearest && nearest.metres <= 30 && !ambiguous ? nearest.place.store : undefined;
  const landmark = !store && matches.find(m => m.metres <= 25 && m.place.landmark)?.place.landmark;
  const nearby = [...new Map(venues.map(({ place }) => [place.store, place])).values()].slice(0, 4);
  const description = [store || landmark, area, city].filter(Boolean).join(", ");
  return {
    city, area, point: position, description: closest && !closest.store && !closest.landmark && !store && !landmark
      && area === closest.area ? closest.description : description,
    ...(store ? { store } : {}), ...(landmark ? { landmark } : {}),
    ...(nearby.length ? { nearby } : {}),
  };
}
