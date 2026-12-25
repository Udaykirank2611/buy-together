import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { deviceLocation, withTimeout, type Origin, type Issue } from "./deviceLocation";
import { areaCentre, cityName, distanceKm, distanceLabel, isCityCentre, isPublicCentre, listingArea, nearbyCity, point, type Point } from "./geo";
import { searchPlaces } from "./places";
import type { Listing } from "./listings";

const cityKey = "dealationship.discovery.city";
type DiscoveryLocation = {
  city: string;
  detectedCity: string;
  current: boolean;
  origin: Origin | null;
  locating: boolean;
  issue: Issue | null;
  locate: () => Promise<boolean>;
  choose: (city: string) => void;
};

const Context = createContext<DiscoveryLocation | null>(null);

export function useDiscoveryLocation() {
  const location = useContext(Context);
  if (!location) throw new Error("LocationProvider is missing");
  return location;
}

// Web and Android devices without foreground access can still estimate a public
// listing area. Only use results for the same locality and city, never the first fuzzy match.
async function publicArea(city: string, area: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const rows = await searchPlaces(area || city, area ? city : "", controller.signal);
    const centre = areaCentre(city);
    return rows.find(place => place.city.toLowerCase() === city.toLowerCase() &&
      (!area || place.area.toLowerCase() === area.toLowerCase()) &&
      (!centre || distanceKm(centre, place.point) <= 75))?.point ?? null;
  } finally {
    clearTimeout(timeout);
  }
}

// Cache only public place names. Serialize native geocoding across cards and detail screens.
const places = new Map<string, Promise<Point | null>>();
let lastLookup: Promise<unknown> = Promise.resolve();
function lookup(city: string, area: string) {
  const address = [area, city, "India"].filter(Boolean).join(", ");
  const key = address.toLowerCase();
  const cached = places.get(key);
  if (cached) return cached;
  const request = lastLookup.then(async () => {
    if (Platform.OS === "web" || (Platform.OS === "android" && !(await Location.getForegroundPermissionsAsync()).granted)) {
      return publicArea(city, area);
    }
    const results = await withTimeout(Location.geocodeAsync(address), 4500).catch(() => null);
    const centre = areaCentre(city);
    for (const result of results ?? []) {
      const found = point(result.latitude, result.longitude);
      if (found && (!centre || distanceKm(centre, found) <= 75)) return found;
    }
    return publicArea(city, area);
  }).catch(() => null);
  places.set(key, request);
  lastLookup = request;
  if (places.size > 200) places.delete(places.keys().next().value!);
  void request.then(value => { if (!value && places.get(key) === request) places.delete(key); });
  return request;
}

function useAreaPoint(city: string, area: string, enabled: boolean) {
  const [resolved, setResolved] = useState<{ city: string; area: string; position: Point | null } | null>(null);
  const fallback = areaCentre(city, area);
  const needsLookup = enabled && city !== "" && (!fallback || (!!area && isCityCentre(city, fallback)));
  useEffect(() => {
    if (!needsLookup) return;
    let active = true;
    void lookup(city, area).then(position => {
      if (active) setResolved({ city, area, position });
    });
    return () => { active = false; };
  }, [needsLookup, city, area]);
  if (resolved?.city === city && resolved.area === area) return resolved.position ?? fallback;
  // Don't show a distance to the wrong part of town while a more specific result is pending.
  if (needsLookup && area && fallback && isCityCentre(city, fallback)) return null;
  return fallback;
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [city, setCity] = useState("");
  const [detectedCity, setDetectedCity] = useState("");
  const [gps, setGps] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(true);
  const [issue, setIssue] = useState<Issue | null>(null);
  const request = useRef(0);
  const automatic = useRef(false);
  const manual = useAreaPoint(city, "", !!city);

  // Only the manual choice is persisted. An empty string means the user chose All cities.
  const choose = useCallback((name: string) => {
    ++request.current;
    automatic.current = false;
    setCity(cityName(name));
    setDetectedCity("");
    setGps(null);
    setLocating(false);
    setIssue(null);
    void AsyncStorage.setItem(cityKey, name).catch(() => {});
  }, []);

  const locate = useCallback(async (explicit = true) => {
    const id = ++request.current;
    automatic.current = true;
    setLocating(true);
    setIssue(null);
    const result = await deviceLocation(Location, Platform.OS, explicit).catch(() => "unavailable" as const);
    if (request.current !== id) return false;
    setLocating(false);
    if (typeof result === "string") {
      setIssue(result);
      setGps(null);
      setDetectedCity("");
      return false;
    }
    setCity("");
    setGps(result);
    setDetectedCity(nearbyCity(result.position));
    if (Platform.OS !== "web") {
      const { lat, lng } = result.position;
      // Never persist GPS or delay distances while the platform resolves a city label.
      void withTimeout(Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }), 4500).then(rows => {
        const name = rows?.[0]?.city;
        if (request.current === id && name?.trim()) setDetectedCity(cityName(name));
      }).catch(() => {});
    }
    void AsyncStorage.removeItem(cityKey).catch(() => {});
    return true;
  }, []);

  useEffect(() => {
    const id = ++request.current;
    void AsyncStorage.getItem(cityKey).catch(() => null).then(saved => {
      if (request.current !== id) return;
      if (saved === null) void locate(false);
      else {
        setCity(cityName(saved));
        setLocating(false);
      }
    });
    return () => { ++request.current; };
  }, [locate]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active" && automatic.current && !locating) void locate(false);
    });
    return () => subscription.remove();
  }, [locate, locating]);

  const origin = gps ?? (manual ? { position: manual, approximate: true } : null);
  return <Context.Provider value={{ city, detectedCity, current: !!gps, origin, locating, issue, locate, choose }}>
    {children}
  </Context.Provider>;
}

export function useListingDistance(item: Listing) {
  const { origin, city: manualCity } = useDiscoveryLocation();
  const city = cityName(item.city);
  const stored = item.type === "room" ? null : point(item.lat, item.lng);
  const area = item.type === "room" ? "" : listingArea(city, item.area, item.type === "offer" ? item.meetingArea : undefined);
  const useStored = stored && !(area && isCityCentre(city, stored));
  const estimated = useAreaPoint(city, area, !!origin && !useStored && item.type !== "room");
  const destination = useStored ? stored : estimated;
  if (!origin || !destination || item.type === "room") return null;
  return distanceLabel(origin.position, destination, {
    approximate: origin.approximate || !useStored || isPublicCentre(city, destination),
    manual: !!manualCity,
    toCentre: isCityCentre(city, destination),
  });
}
