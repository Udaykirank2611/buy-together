import { useState, type FormEvent } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { Dialog } from "../components/ui/Dialog";
import { cities } from "../data/domain";
import { lookupPublicArea } from "../services/geocoding";
import type { RoomFilters } from "./api";
import {
  approximateCoordinate,
  bhkOptions,
  furnishingOptions,
  occupationOptions,
  propertyTypes,
  roomAmenities,
  roommateOptions,
  typeLabels,
} from "./model";

const textFields = [
  "q",
  "city",
  "locality",
  "type",
  "gender",
  "occupation",
  "roomType",
  "propertyType",
  "bhk",
  "furnishing",
  "availableFrom",
  "sort",
] as const;
const numericFields = [
  "minRent",
  "maxRent",
  "minDeposit",
  "maxDeposit",
  "maxMonthly",
  "radiusKm",
  "lat",
  "lng",
] as const;
export function parseRoomFilters(params: URLSearchParams): RoomFilters {
  const f: RoomFilters = {};
  for (const k of textFields) {
    const v = params.get(k)?.trim();
    if (v) f[k] = v.slice(0, 160);
  }
  for (const k of numericFields) {
    const v = params.get(k);
    if (v && Number.isFinite(Number(v))) f[k] = Number(v);
  }
  const a = params.getAll("amenities").flatMap((value) => {
    if (!value.startsWith("[")) return value ? [value] : [];
    try {
      const list: unknown = JSON.parse(value);
      return Array.isArray(list)
        ? list.filter((item): item is string => typeof item === "string" && !!item)
        : [];
    } catch {
      return [];
    }
  });
  if (a.length) f.amenities = a;
  if (f.lat == null || f.lng == null || Math.abs(f.lat) > 90 || Math.abs(f.lng) > 180) {
    delete f.lat;
    delete f.lng;
    delete f.radiusKm;
  } else {
    f.lat = approximateCoordinate(f.lat);
    f.lng = approximateCoordinate(f.lng);
  }
  return f;
}
export function serializeRoomFilters(filters: RoomFilters) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (Array.isArray(v)) v.forEach((a) => params.append(k, a));
    else if (v != null && v !== "") params.set(k, String(v));
  }
  return params;
}
export function getRoomLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location is unavailable. Enter a city and locality instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: approximateCoordinate(p.coords.latitude),
          lng: approximateCoordinate(p.coords.longitude),
        }),
      () =>
        reject(new Error("Could not access your location. Enter your city and locality below.")),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
    );
  });
}
function Select({
  label,
  value,
  options,
  update,
}: {
  label: string;
  value?: string;
  options: readonly string[];
  update: (s: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value || ""} onChange={(e) => update(e.target.value)}>
        <option value="">All</option>
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
}
export function RoomFilterDialog({
  initial,
  apply,
  close,
  initialNotice = "",
  amenities = roomAmenities,
  properties = propertyTypes,
}: {
  initial: RoomFilters;
  apply: (f: RoomFilters) => void;
  close: () => void;
  initialNotice?: string;
  amenities?: string[];
  properties?: string[];
}) {
  const [draft, setDraft] = useState<RoomFilters>(initial),
    [notice, setNotice] = useState(initialNotice),
    [busy, setBusy] = useState(false);
  function field<K extends keyof RoomFilters>(k: K, v: RoomFilters[K]) {
    setDraft((d) => ({ ...d, [k]: v }));
  }
  function area(k: "city" | "locality", v: string) {
    setDraft((d) => ({ ...d, [k]: v, lat: undefined, lng: undefined }));
  }
  async function locate() {
    setBusy(true);
    setNotice("");
    try {
      const p = await getRoomLocation();
      setDraft((d) => ({ ...d, ...p, city: "", locality: "" }));
      setNotice("Approximate device location selected.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setNotice("");
    if (
      (draft.maxRent != null && draft.maxRent < (draft.minRent || 0)) ||
      (draft.maxDeposit != null && draft.maxDeposit < (draft.minDeposit || 0))
    ) {
      setNotice("Maximum amounts must be at least the corresponding minimum.");
      return;
    }
    if ((draft.radiusKm || draft.sort === "nearest") && draft.lat == null) {
      setBusy(true);
      try {
        const city =
          cities.find((c) => c.toLowerCase() === draft.city?.trim().toLowerCase()) ||
          draft.city?.trim() ||
          "";
        const p = await lookupPublicArea(city, draft.locality?.trim() || city);
        if (!p) {
          setNotice(
            "A map point is needed for distance sorting or a radius. Use device location, choose a supported city centre, or clear distance filters to search by name.",
          );
          return;
        }
        apply({
          ...draft,
          city,
          lat: approximateCoordinate(p.lat),
          lng: approximateCoordinate(p.lng),
        });
      } catch {
        setNotice(
          "Could not locate this area. Use device location or clear distance filters to search by name.",
        );
      } finally {
        setBusy(false);
      }
    } else apply(draft);
  }
  const costs = [
    ["minRent", "Minimum monthly rent"],
    ["maxRent", "Maximum monthly rent"],
    ["maxMonthly", "Maximum monthly total"],
    ["minDeposit", "Minimum deposit"],
    ["maxDeposit", "Maximum deposit"],
  ] as const;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="Room filters"
    >
      <form onSubmit={submit} className="rs-dialog-form rs-filter-form">
        <fieldset>
          <legend>
            <MapPin size={16} /> Search area
          </legend>
          <button
            className="rs-button subtle"
            type="button"
            disabled={busy}
            onClick={() => void locate()}
          >
            <LocateFixed size={16} />
            {draft.lat != null ? "Update approximate location" : "Use my location"}
          </button>
          <div className="rs-form-grid">
            <label>
              City
              <input
                list="rs-city-options"
                value={draft.city || ""}
                onChange={(e) => area("city", e.target.value)}
                placeholder="Choose or enter a city"
              />
            </label>
            <datalist id="rs-city-options">
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </datalist>
            <label>
              Locality
              <input
                value={draft.locality || ""}
                onChange={(e) => area("locality", e.target.value)}
                placeholder="Neighbourhood"
              />
            </label>
            <label>
              Distance radius
              <select
                value={draft.radiusKm || ""}
                onChange={(e) =>
                  field("radiusKm", e.target.value ? Number(e.target.value) : undefined)
                }
              >
                <option value="">Any distance</option>
                {[1, 3, 5, 10, 20, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Available by
              <input
                type="date"
                value={draft.availableFrom || ""}
                onChange={(e) => field("availableFrom", e.target.value)}
              />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Room and roommate</legend>
          <div className="rs-form-grid">
            <label>
              Listing type
              <select value={draft.type || ""} onChange={(e) => field("type", e.target.value)}>
                <option value="">All types</option>
                {Object.entries(typeLabels).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Select
              label="Room type"
              options={["Shared", "Private"]}
              value={draft.roomType}
              update={(v) => field("roomType", v)}
            />
            <Select
              label="Property type"
              options={properties}
              value={draft.propertyType}
              update={(v) => field("propertyType", v)}
            />
            <Select
              label="Configuration"
              options={bhkOptions}
              value={draft.bhk}
              update={(v) => field("bhk", v)}
            />
            <Select
              label="Roommate preference"
              options={roommateOptions}
              value={draft.gender}
              update={(v) => field("gender", v)}
            />
            <Select
              label="Occupation preference"
              options={occupationOptions}
              value={draft.occupation}
              update={(v) => field("occupation", v)}
            />
            <Select
              label="Furnishing"
              options={furnishingOptions}
              value={draft.furnishing}
              update={(v) => field("furnishing", v)}
            />
          </div>
        </fieldset>
        <fieldset>
          <legend>Individual costs (₹)</legend>
          <div className="rs-form-grid">
            {costs.map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  step="0.01"
                  value={draft[k] == null ? "" : draft[k]! / 100}
                  onChange={(e) =>
                    field(
                      k,
                      e.target.value === "" ? undefined : Math.round(Number(e.target.value) * 100),
                    )
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Amenities</legend>
          <div className="rs-options">
            {amenities
              .filter((a) => !furnishingOptions.includes(a))
              .map((a) => (
                <label key={a}>
                  <input
                    type="checkbox"
                    checked={draft.amenities?.includes(a) || false}
                    onChange={(e) =>
                      field(
                        "amenities",
                        e.target.checked
                          ? [...(draft.amenities || []), a]
                          : (draft.amenities || []).filter((x) => x !== a),
                      )
                    }
                  />
                  {a}
                </label>
              ))}
          </div>
        </fieldset>
        {notice && (
          <p role="status" className="rs-callout">
            {notice}
          </p>
        )}
        <div className="rs-dialog-footer">
          <button
            type="button"
            className="rs-button subtle"
            onClick={() => {
              setDraft({ q: draft.q });
              setNotice("");
            }}
          >
            Clear filters
          </button>
          <button className="rs-button primary" disabled={busy}>
            {busy ? "Finding location…" : "Show results"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
