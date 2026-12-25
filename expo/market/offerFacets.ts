export const fields = ["category", "store", "brand"] as const;
export type Field = typeof fields[number];
export type OfferValues = Record<Field, string>;
export type Filters = Record<Field, string[]>;
export const emptyFilters: Filters = { category: [], store: [], brand: [] };

const clean = (value: string) => (value || "").trim().replace(/\s+/g, " ");
export const normalized = (value: string) => clean(value).toLowerCase();

// Keep the poster’s original spelling but combine case and spacing variations.
export function uniqueChoices(values: string[]) {
  const choices = new Map<string, string>();
  for (const value of values) {
    const key = normalized(value);
    if (key && !choices.has(key)) choices.set(key, clean(value));
  }
  return [...choices.values()].sort((a, b) => a.localeCompare(b));
}

// Multiple choices within a field are alternatives, different fields narrow each other.
export function selectOffers<T extends OfferValues>(offers: T[], filters: Filters) {
  const active = fields.filter(field => filters[field].length)
    .map(field => ({ field, choices: new Set(filters[field].map(normalized)) }));
  return offers.filter(offer => active.every(({ field, choices }) => choices.has(normalized(offer[field]))));
}

export function isOtherPoster(ownerId: string | null, viewerId?: string) {
  return !viewerId || ownerId !== viewerId;
}

export function visibleJoinedOffer(status: string, ownerId: string | null, viewerId?: string) {
  return isOtherPoster(ownerId, viewerId) && ["Open", "Full", "Closed"].includes(status);
}
