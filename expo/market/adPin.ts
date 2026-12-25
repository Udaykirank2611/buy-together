import type { Point } from "./geo";
import type { Place } from "./places";

type Fields = { city: string; area: string; store: string; meetingArea: string };
export type AdLocation = Pick<Fields, "city" | "area"> & {
  point: Point | null;
  source: "pin" | "place" | null;
  suggested?: Partial<Fields>;
};

export function pinFields(place: Place): Fields {
  return {
    city: place.city,
    area: place.area || (place.store || place.landmark || "").slice(0, 100),
    store: place.store || "",
    meetingArea: place.store || place.landmark || place.area,
  };
}

// Replace a previous autofill when the pin moves. Preserve deliberate text,
// including custom meeting instructions, unless the user asks to replace it.
export function applyPin(location: AdLocation, details: Pick<Fields, "store" | "meetingArea">,
  place: Place, source: "pin" | "place", replace = false) {
  const next = pinFields(place);
  const fields = { ...details, city: location.city, area: location.area };
  const suggested: Partial<Fields> = {};
  for (const key of Object.keys(next) as (keyof Fields)[]) {
    const previous = fields[key];
    const auto = !previous.trim() || previous === location.suggested?.[key];
    // Choosing a search result explicitly replaces the search text.
    const selected = source === "place" && (key === "area" || key === "city");
    if (auto || ((replace || selected) && next[key])) {
      fields[key] = next[key];
      suggested[key] = next[key];
    }
  }
  const { city, area, store, meetingArea } = fields;
  return { location: { city, area, source, point: place.point, suggested }, store, meetingArea };
}
