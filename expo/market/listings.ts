import { supabase } from "@/integrations/supabase/client";
import type { GetGroupOutput, GetOfferOutput, GetRoomOutput } from "@/lib/api.gen";
import { roomsEnabled, vehicleType } from "./features";
import { loadHistory, loadRatings } from "./splitData";
import {
  addSummaryRow, after, constraints, containsText, memberIds, missingIds, nextCursor,
  pageSize, summaryColumns, type Cursor, type Kind, type Scope, type Summary, type SummaryRow,
} from "./discovery";
import { cityName } from "./geo";

type ListingCoordinates = { lat: number | null; lng: number | null };
type Group = GetGroupOutput & ListingCoordinates & { type: "group"; ownerId: string | null };
type Offer = GetOfferOutput & ListingCoordinates & { type: "offer"; ownerId: string | null; joined: number; capacity: number; completedAt?: string | null; imageReview?: string | null };
type Room = GetRoomOutput & { type: "room"; ownerId: string | null; status: string; expiresAt: string | null };
export type Listing = Group | Offer | Room;
export const listingKey = (item: Listing) => item.type + ":" + item.id;

export function available(item: Listing) {
  if (item.type === "room") return item.status === "published" && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now());
  if (item.type === "offer") {
    return item.status === "Open" && item.joined < item.capacity &&
      item.piecesClaimed < item.pieces && Date.parse(item.expiresAt) > Date.now();
  }
  return item.joined < item.capacity && !["Closed", "Cancelled", "Full", "Processing", "Rejected"].includes(item.status);
}

type OfferRow = Omit<Offer, "type" | "piecePrice" | "pieces" | "piecesClaimed"> & {
  totalPrice: number; quantity: number; claimedPieces: number;
};

function offerFromRow({ totalPrice, quantity, claimedPieces, ...row }: OfferRow): Offer {
  const pieces = Math.max(1, quantity);
  return {
    ...row, type: "offer",
    // Legacy stock pictures are unrelated to the actual seller's item.
    image: row.image?.startsWith("/images/") ? "" : row.image,
    pieces, piecesClaimed: Math.min(pieces, Math.max(0, claimedPieces ?? row.joined * (pieces / row.capacity))),
    piecePrice: Math.round(totalPrice * 100 / pieces) / 100,
  };
}

type RoomRow = {
  id: string; owner_id: string; owner_name: string; status: string; expires_at: string | null;
  data: {
    basic: { type: string; title: string; description: string; houseRules: string; propertyType: string; bhk: string; roomType: string; availableFrom: string };
    location: { city: string; locality: string };
    costs: { maxBudgetPaise: number; rentPaise: number; maxDepositPaise: number; depositPaise: number };
    photos?: string[]; amenities?: string[];
  };
};

function roomFromRow(row: RoomRow): Room {
  const { basic, location, costs, photos, amenities } = row.data;
  const looking = basic.type === "need_room";
  return {
    type: "room", id: row.id, ownerId: row.owner_id, ownerName: row.owner_name || "",
    status: row.status, expiresAt: row.expires_at,
    kind: basic.type, title: basic.title, description: basic.description || "", houseRules: basic.houseRules || "",
    propertyType: basic.propertyType || "", bhk: basic.bhk || "", roomType: basic.roomType || "",
    availableFrom: basic.availableFrom || "", city: location.city, locality: location.locality || "",
    monthly: ((looking ? costs.maxBudgetPaise : costs.rentPaise) || 0) / 100,
    deposit: ((looking ? costs.maxDepositPaise : costs.depositPaise) || 0) / 100,
    photos: photos ?? [], amenities: amenities ?? [],
  };
}

// Use the same RLS-scoped client for guests and members. The public API shape
// alone omits owner IDs needed for chat, membership and room request controls.
async function groups(ids?: string[], cursor?: Cursor, scope?: Scope) {
  const query = supabase.from("buying_groups")
    .select("id,ownerId,title,brand,category,image,description,city,area,lat,lng,variant,fuel,transmission,budget,targetDiscount,capacity,joined,status,createdAt")
    .order("createdAt", { ascending: false }).order("id");
  if (cursor) query.or(after(cursor));
  if (scope) {
    if (scope.vehicle) query.in("category", scope.vehicle === "Cars" ? ["Cars"] : ["Bikes", "Bikes and Scooters"]);
    for (const clause of constraints("group", scope)) query.or(clause);
  }
  const { data, error } = await (ids ? query.in("id", ids) : query.limit(pageSize));
  if (error) throw error;
  return data.map((row): Group => ({ ...row, type: "group" }));
}

async function offers(userId?: string, ids?: string[], cursor?: Cursor, scope?: Scope) {
  const query = supabase.from("offers")
    .select("id,ownerId,title,brand,category,image,description,city,area,lat,lng,meetingArea,store,offerType,originalPrice,totalPrice,quantity,claimedPieces,joined,capacity,status,expiresAt,createdAt,completedAt,imageReview");
  // Participants can still return to an existing discussion after reserving the final piece.
  const visible = ids ? query.in("id", ids) :
    (userId ? query.in("status", ["Open", "Full"]) : query.eq("status", "Open")).gt("expiresAt", new Date().toISOString());
  if (cursor) visible.or(after(cursor));
  if (scope) {
    if (scope.vehicle) visible.in("category", scope.vehicle === "Cars" ? ["Cars"] : ["Bikes", "Bikes and Scooters"]);
    for (const clause of constraints("offer", scope)) visible.or(clause);
  }
  const { data, error } = await visible.order("createdAt", { ascending: false }).order("id").limit(ids?.length ?? pageSize);
  if (error) throw error;
  return data.map(offerFromRow);
}

export async function discoveryPage(kind: Kind, cursor: Cursor, scope: Scope) {
  const rows = kind === "group" ? await groups(undefined, cursor, scope) : await offers(undefined, undefined, cursor, scope);
  const items = rows.filter(available);
  const summaries = await loadRatings(supabase, items.map(item => item.ownerId));
  return { items, next: nextCursor(rows), ...summaries };
}

// The city picker should include cities outside the loaded cards. Each page
// advances past the last city, skipping any remaining copies of that label.
export async function otherCities(kind: Kind, signal: AbortSignal) {
  const cities = new Set<string>();
  let last: string | undefined;
  do {
    const query = supabase.from(kind === "offer" ? "offers" : "buying_groups")
      .select("city").neq("city", "").order("city").limit(250);
    if (kind === "offer") query.eq("status", "Open").gt("expiresAt", new Date().toISOString());
    if (last) query.gt("city", last);
    const { data, error } = await query.abortSignal(signal);
    if (error) throw error;
    for (const row of data) cities.add(cityName(row.city));
    if (last && data[data.length - 1]?.city === last) throw new Error("City cursor did not advance");
    last = data.length === 250 ? data[249].city : undefined;
  } while (last && !signal.aborted);
  return [...cities].filter(Boolean);
}

// Group availability compares two columns. Read just the fields required for
// the current scope, independently of the card cursor, for exact totals.
export async function discoverySummary(kind: Kind, scope: Scope, userId: string | undefined, signal: AbortSignal) {
  const result: Summary = { count: 0, offers: [] };
  const columns = summaryColumns(kind, scope);
  const now = new Date().toISOString();
  let last: string | undefined;
  do {
    const page = supabase.from(kind === "offer" ? "offers" : "buying_groups")
      .select(columns).order("id").limit(250);
    if (kind === "offer") page.eq("status", "Open").gt("expiresAt", now);
    else page.not("status", "in", "(Closed,Cancelled,Full,Processing,Rejected)");
    if (scope.vehicle) page.in("category", scope.vehicle === "Cars" ? ["Cars"] : ["Bikes", "Bikes and Scooters"]);
    else page.not("category", "in", '(Cars,Bikes,"Bikes and Scooters")');
    if (last) page.gt("id", last);
    for (const clause of constraints(kind, scope)) page.or(clause);
    const { data, error } = await page.abortSignal(signal).overrideTypes<SummaryRow[], { merge: false }>();
    if (error) throw error;
    for (const row of data) {
      if (vehicleType(row.category) !== (scope.vehicle ?? null)) continue;
      if (scope.city && cityName(row.city ?? "") !== scope.city) continue;
      if (!containsText(kind, row, scope.query)) continue;
      addSummaryRow(result, kind, row, userId);
    }
    if (last && data[data.length - 1]?.id === last) throw new Error("Catalog cursor did not advance");
    last = data.length === 250 ? data[249].id : undefined;
  } while (last && !signal.aborted);
  return result;
}

export async function similarGroups(city: string, category: string, title: string, signal: AbortSignal) {
  const escaped = title.trim().replace(/[\\%_]/g, "\\$&");
  const { data, error } = await supabase.from("buying_groups")
    .select("id,title,joined,capacity").eq("city", city).eq("category", category)
    .in("status", ["Recruiting", "Ready for Quotations"]).ilike("title", escaped)
    .order("createdAt", { ascending: false }).order("id").limit(3).abortSignal(signal);
  if (error) throw error;
  return data.filter(row => row.title.trim().toLowerCase() === title.trim().toLowerCase())
    .map(row => ({ ...row, type: "group" as const }));
}

// Chat links may point outside discovery's date, capacity and current page.
// Use the session-scoped client so removed ads and private receipts stay protected.
export async function linkedListing(kind: string, id: string, userId?: string): Promise<Listing | undefined> {
  if (!id || !["offer", "group"].includes(kind)) return;
  const rows = kind === "group" ? await groups([id]) : await offers(userId, [id]);
  return rows.find(row => row.id === id && (userId || available(row)));
}

async function rooms() {
  const { data, error } = await supabase.rpc("room_search", { filters: {}, page_number: 0, page_size: 50 });
  if (error) throw error;
  return (data as RoomRow[]).map(roomFromRow);
}

async function membership(table: "saved_groups" | "saved_offers" | "buying_group_members" | "offer_participants", key: "groupId" | "offerId", userId: string) {
  const size = 250;
  return memberIds(async cursor => {
    const query = supabase.from(table).select(key).eq("userId", userId).order(key).limit(size);
    if (cursor) query.gt(key, cursor);
    const { data, error } = await query;
    if (error) throw error;
    return data.map(row => (row as Record<string, string>)[key]);
  }, size);
}

async function memberData(userId: string) {
  const [savedGroups, savedOffers, joinedGroups, joinedOffers, dashboard] = await Promise.all([
    membership("saved_groups", "groupId", userId),
    membership("saved_offers", "offerId", userId),
    membership("buying_group_members", "groupId", userId),
    membership("offer_participants", "offerId", userId),
    roomsEnabled ? supabase.rpc("room_dashboard") : null,
  ]);
  if (dashboard?.error) throw dashboard.error;
  const savedRooms = (dashboard?.data?.saved as RoomRow[] ?? []).map(roomFromRow);
  return {
    saved: new Set([
      ...savedGroups.map(id => "group:" + id),
      ...savedOffers.map(id => "offer:" + id),
      ...savedRooms.map(listingKey),
    ]),
    joined: new Set([
      ...joinedGroups.map(id => "group:" + id),
      ...joinedOffers.map(id => "offer:" + id),
    ]),
    savedRooms,
  };
}

export async function loadListings(userId?: string) {
  const history = loadHistory(supabase, userId);
  const [groupResult, offerResult, roomResult, memberResult] = await Promise.allSettled([
    groups(), offers(userId), roomsEnabled ? rooms() : [], userId ? memberData(userId) : null,
  ]);
  const member = memberResult.status === "fulfilled" ? memberResult.value : null;
  const visibleGroups = groupResult.status === "fulfilled" ? groupResult.value : [];
  const cursors = {
    group: nextCursor(visibleGroups),
    offer: offerResult.status === "fulfilled" ? nextCursor(offerResult.value) : undefined,
  };
  // Group creators are also members. Keep older posts and interests accessible
  // from the account even when they have fallen off the discovery page.
  let missingGroups = false;
  if (member && groupResult.status === "fulfilled") {
    const ids = missingIds("group", visibleGroups, [...member.joined, ...member.saved]);
    try {
      for (let i = 0; i < ids.length; i += 75) visibleGroups.push(...await groups(ids.slice(i, i + 75)));
    } catch {
      missingGroups = true;
    }
  }
  const allRooms = roomResult.status === "fulfilled" ? roomResult.value : [];
  const roomIds = new Set(allRooms.map(room => room.id));
  const offersForUser = offerResult.status === "fulfilled" ? offerResult.value.filter(item =>
    available(item) || (userId && (item.ownerId === userId || member?.joined.has(listingKey(item))))
  ) : [];
  const splitData = await history;
  let missingOffers = false;
  if (userId) {
    const ids = missingIds("offer", offersForUser, [...(member?.saved ?? []), ...(member?.joined ?? [])], splitData.splits);
    try {
      for (let i = 0; i < ids.length; i += 75) {
        const batch = ids.slice(i, i + 75);
        const older = await offers(userId, batch);
        offersForUser.push(...older.filter(o => batch.includes(o.id)));
      }
    } catch {
      missingOffers = true;
    }
  }
  const items: Listing[] = [
    ...offersForUser,
    ...visibleGroups,
    ...allRooms, ...(member?.savedRooms ?? []).filter(room => !roomIds.has(room.id)),
  ];
  const failed = [
    groupResult.status === "rejected" && "group buys",
    missingGroups && "older group buys",
    offerResult.status === "rejected" && "split offers",
    missingOffers && "older split offers",
    roomResult.status === "rejected" && "rooms",
    memberResult.status === "rejected" && "your saved items and memberships",
  ].filter(Boolean);
  const partnerIds = splitData.splits.flatMap(row => row.partners.map(partner => partner.id));
  return {
    ...splitData,
    ...await loadRatings(supabase, [userId, ...items.map(item => item.ownerId), ...partnerIds]),
    items, cursors, saved: member?.saved ?? new Set<string>(), joined: member?.joined ?? new Set<string>(),
    memberReady: Boolean(member), error: failed.length ? "Couldn’t load " + failed.join(", ") + "." : "",
  };
}

export async function changeSave(item: Listing, saved: boolean) {
  const { error } = item.type === "room"
    ? await supabase.rpc("room_action", { action: "save", payload: { id: item.id, saved: !saved } })
    : await supabase.rpc("market_action", { action: "save", payload: { kind: item.type, id: item.id } });
  if (error) throw new Error("Couldn’t update your saved items. Try again.");
}
