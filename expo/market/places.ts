import { areaCentre, cityName, distanceKm, point, supportedCities, type Point } from "./geo";

export type Place = { city: string; area: string; description: string; point: Point };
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

// Photon sometimes returns only a ward and a mandal, even in central Hyderabad.
function nearbyCity(position: Point) {
  return supportedCities.find(name => distanceKm(position, areaCentre(name)!) <= 25) ?? "";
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

  // A nearby building may identify the neighbourhood. Never copy its address or residential name.
  const neighbourhood = p.type === "locality" || p.type === "district";
  const landmark = ["tourism", "leisure", "railway", "public_transport", "amenity"].includes(text(p.osm_key));
  const publicName = neighbourhood || landmark || (mode === "area" && p.type !== "house");
  const locality = text(p.locality) || text(p.neighbourhood);
  const candidates = mode === "pin" ? [locality, publicName && name, district] : [publicName && name, locality, district];
  const area = mode === "city" || cityLayer ? "" : candidates.find(value =>
    value && cityName(value).toLowerCase() !== city.toLowerCase() && value.toLowerCase() !== state.toLowerCase()) || "";
  const description = [...new Set([area, city, state].filter(Boolean))].join(", ");
  return { city, area, description, point: position };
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
  const layers = mode === "area" ? "&layer=district&layer=locality&layer=street&layer=other" : "&layer=city";
  const features = await request("/api/?q=" + encodeURIComponent(q) + "&countrycode=IN&limit=8" + layers + bias, signal);
  const results = new Map<string, Place>();
  for (const feature of features) {
    const place = asPlace(feature, mode, hint);
    if (!place || (mode === "area" && !place.area)) continue;
    const key = place.description.toLowerCase();
    if (!results.has(key)) results.set(key, place);
  }
  return [...results.values()];
}

export async function reversePlace(position: Point, signal: AbortSignal): Promise<Place | null> {
  if (signal.aborted || !point(position.lat, position.lng)) return null;
  const features = await request(`/reverse?lat=${position.lat}&lon=${position.lng}&radius=1&limit=5`, signal);
  for (const feature of features) {
    const place = asPlace(feature, "pin");
    if (place) return { ...place, point: position };
  }
  return null;
}
