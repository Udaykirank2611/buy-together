export type Point = { lat: number; lng: number };

// Match the marketplace's public area centres, including on devices without a geocoder.
const centres = new Map<string, Point>([
  ["Hyderabad", { lat: 17.385, lng: 78.4867 }],
  ["Bengaluru", { lat: 12.9716, lng: 77.5946 }],
  ["Chennai", { lat: 13.0827, lng: 80.2707 }],
  ["Pune", { lat: 18.5204, lng: 73.8567 }],
  ["Mumbai", { lat: 19.076, lng: 72.8777 }],
  ["Delhi", { lat: 28.6139, lng: 77.209 }],
]);
const neighbourhoods = new Map<string, Point>([
  ["kukatpally", { lat: 17.4849, lng: 78.4138 }],
  ["miyapur", { lat: 17.496, lng: 78.357 }],
  ["gachibowli", { lat: 17.4401, lng: 78.3489 }],
  ["madhapur", { lat: 17.4483, lng: 78.3915 }],
  ["kondapur", { lat: 17.4621, lng: 78.3561 }],
  ["secunderabad", { lat: 17.4399, lng: 78.4983 }],
]);
export const supportedCities = Array.from(centres.keys());

// A coarse city label can be shown offline without uploading device coordinates.
export function nearbyCity(position: Point) {
  return supportedCities.find(name => distanceKm(position, centres.get(name)!) <= 25) ?? "";
}

export function cityName(city: string) {
  const name = city?.trim() || "";
  const lower = name.toLowerCase();
  if (lower === "bangalore") return "Bengaluru";
  if (lower === "new delhi") return "Delhi";
  return supportedCities.find(option => option.toLowerCase() === lower) ?? name;
}

export function areaCentre(city: string, area = "") {
  if (city === "Hyderabad" && area) {
    return neighbourhoods.get(area.trim().toLowerCase()) ?? centres.get(city);
  }
  return centres.get(city);
}

export function listingArea(city: string, area: string, meetingArea?: string) {
  for (const value of [area, meetingArea]) {
    const name = value?.trim();
    if (!name || /^(discuss in chat|anywhere|n\/a)$/i.test(name)) continue;
    if (cityName(name.replace(/ (centre|center)$/i, "")) !== city) return name;
  }
  return "";
}

export function point(lat: number | null, lng: number | null): Point | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)
    || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat, lng };
}

export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Some listings already contain a public centroid in their coordinate fields.
export function isCityCentre(city: string, destination: Point) {
  const centre = centres.get(city);
  return centre?.lat === destination.lat && centre.lng === destination.lng;
}

export function isPublicCentre(city: string, destination: Point) {
  const matches = (p: Point) => p.lat === destination.lat && p.lng === destination.lng;
  return isCityCentre(city, destination) || (city === "Hyderabad" && [...neighbourhoods.values()].some(matches));
}

export function distanceLabel(origin: Point, destination: Point, {
  approximate, manual, toCentre,
}: { approximate: boolean; manual: boolean; toCentre: boolean }) {
  const km = distanceKm(origin, destination);
  // With only a city for both ends, there is no meaningful distance to display.
  if (manual && (km === 0 || (toCentre && km < 0.01))) return null;
  const estimate = approximate || manual || toCentre;
  const value = km < 0.1 ? (estimate ? "100 m or less" : "< 100 m") : (km < 10 ? km.toFixed(1) : Math.round(km)) + " km";
  const reference = manual ? " from city centre" : toCentre ? " to city centre" : "";
  return (estimate ? "≈ " : "") + value + reference;
}
