import type { Filters, OfferValues } from "./offerFacets";

export const pageSize = 40;
export type Kind = "group" | "offer";
export type Cursor = { createdAt: string; id: string };
export type Scope = { city: string; query: string; vehicle?: "Cars" | "Bikes"; filters?: Filters };
export type SearchFields = {
  title?: string; city?: string; brand?: string; area?: string; category?: string; store?: string; variant?: string;
};

export function containsText(kind: Kind, row: SearchFields, query: string) {
  return !query || [row.title, row.city, row.brand, row.area, row.category, kind === "group" ? row.variant : row.store]
    .join(" ").toLowerCase().includes(query);
}

export type SummaryRow = SearchFields & {
  id: string; category: string; joined: number; capacity: number;
  ownerId?: string | null; quantity?: number; claimedPieces?: number;
};
export type Summary = { count: number; offers: OfferValues[] };

// Counts and filter choices use a narrow projection. Read title and area only
// when doing a text search. Never fetch descriptions or photo galleries here.
export function summaryColumns(kind: Kind, scope: Scope) {
  const names = ["id", "category", "joined", "capacity"];
  if (kind === "offer") names.push("ownerId", "quantity", "claimedPieces");
  if (scope.city || scope.query) names.push("city");
  if (scope.query) names.push("title", "area", "brand", kind === "group" ? "variant" : "store");
  else if (kind === "offer" && !scope.vehicle) names.push("brand", "store");
  return names.join(",");
}

export function addSummaryRow(result: Summary, kind: Kind, row: SummaryRow, userId?: string) {
  if (!(row.joined < row.capacity)) return;
  if (kind === "offer") {
    if (userId && row.ownerId === userId) return;
    if ((row.claimedPieces ?? 0) >= Math.max(1, row.quantity ?? 1)) return;
    result.offers.push({ category: row.category, store: row.store ?? "", brand: row.brand ?? "" });
  }
  result.count++;
}

export function missingIds(kind: Kind, known: { id: string }[], keys: string[], history: { id: string }[] = []) {
  const wanted = new Set(history.map(item => item.id));
  for (const key of keys) if (key.startsWith(kind + ":")) wanted.add(key.slice(kind.length + 1));
  for (const item of known) wanted.delete(item.id);
  return [...wanted];
}

export function nextCursor(rows: Cursor[]): Cursor | undefined {
  if (rows.length < pageSize) return;
  const { createdAt, id } = rows[rows.length - 1];
  return { createdAt, id };
}

// Keep Postgres timestamp precision (including microseconds) for tied rows.
export function after(cursor: Cursor) {
  return `createdAt.lt.${cursor.createdAt},and(createdAt.eq.${cursor.createdAt},id.gt.${cursor.id})`;
}

// Supabase's .or() accepts raw PostgREST syntax. Use only safe literal tokens
// from text here. The exact checks still run locally, including city aliases,
// case/whitespace differences and a search spanning more than one field.
const token = (text: string) => text.match(/[a-z0-9]+/gi)?.sort((a, b) => b.length - a.length)[0]?.slice(0, 60);
export function constraints(kind: Kind, scope: Scope) {
  const clauses: string[] = [];
  if (scope.city) {
    const cities = [scope.city, ...(scope.city === "Bengaluru" ? ["Bangalore"] : scope.city === "Delhi" ? ["New Delhi"] : [])];
    const words = cities.map(token);
    if (words.every(Boolean)) clauses.push(words.map(word => "city.ilike.*" + word + "*").join(","));
  }
  const term = token(scope.query);
  if (term) {
    clauses.push(["title", "city", "brand", "area", "category", kind === "offer" ? "store" : "variant"]
      .map(field => field + ".ilike.*" + term + "*").join(","));
  }
  if (kind === "offer" && scope.filters) {
    for (const field of ["category", "brand", "store"] as const) {
      const words = scope.filters[field].map(token);
      if (words.length && words.length <= 10 && words.every(Boolean)) {
        clauses.push(words.map(word => field + ".ilike.*" + word + "*").join(","));
      }
    }
  }
  return clauses;
}

export async function memberIds(read: (after?: string) => Promise<string[]>, size: number) {
  const result: string[] = [];
  for (;;) {
    const batch = await read(result[result.length - 1]);
    if (batch.length && batch[batch.length - 1] === result[result.length - 1]) throw new Error("Invalid member cursor");
    result.push(...batch);
    if (batch.length < size) return result;
  }
}

export function mergeListings<T extends { id: string; type: string; createdAt?: string }>(known: T[], incoming: T[]): T[] {
  const byId = new Map(known.map(item => [item.type + ":" + item.id, item]));
  for (const item of incoming) byId.set(item.type + ":" + item.id, item);
  const rank = (item: T) => item.type === "offer" ? 0 : item.type === "group" ? 1 : 2;
  return [...byId.values()].sort((a, b) => rank(a) - rank(b)
    || (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || a.id.localeCompare(b.id));
}
