import { supabase } from "@/integrations/supabase/client";
import type { GetGroupOutput, GetOfferOutput, GetRoomOutput } from "@/lib/api.gen";
import { roomsEnabled } from "./features";
import { loadHistory, loadRatings } from "./splitData";

type ListingCoordinates = { lat: number | null; lng: number | null };
type Group = GetGroupOutput & ListingCoordinates & { type: "group"; ownerId: string | null };
type Offer = GetOfferOutput & ListingCoordinates & { type: "offer"; ownerId: string | null; joined: number; capacity: number; completedAt?: string | null };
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
async function groups(ids?: string[]) {
  const query = supabase.from("buying_groups")
    .select("id,ownerId,title,brand,category,image,description,city,area,lat,lng,variant,fuel,transmission,budget,targetDiscount,capacity,joined,status,createdAt")
    .order("createdAt", { ascending: false }).order("id");
  const { data, error } = await (ids ? query.in("id", ids) : query.limit(200));
  if (error) throw error;
  return data.map((row): Group => ({ ...row, type: "group" }));
}

async function offers(userId?: string, ids?: string[]) {
  const query = supabase.from("offers")
    .select("id,ownerId,title,brand,category,image,description,city,area,lat,lng,meetingArea,store,offerType,originalPrice,totalPrice,quantity,claimedPieces,joined,capacity,status,expiresAt,createdAt,completedAt");
  // Participants can still return to an existing discussion after reserving the final piece.
  const visible = ids ? query.in("id", ids) :
    (userId ? query.in("status", ["Open", "Full"]) : query.eq("status", "Open")).gt("expiresAt", new Date().toISOString());
  const { data, error } = await visible.order("createdAt", { ascending: false }).order("id").limit(200);
  if (error) throw error;
  return data.map(offerFromRow);
}

// Chat links may point outside discovery's date, capacity and 200-row window.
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

async function memberData(userId: string) {
  const [savedGroups, savedOffers, joinedGroups, joinedOffers, dashboard] = await Promise.all([
    supabase.from("saved_groups").select("groupId").eq("userId", userId),
    supabase.from("saved_offers").select("offerId").eq("userId", userId),
    supabase.from("buying_group_members").select("groupId").eq("userId", userId),
    supabase.from("offer_participants").select("offerId").eq("userId", userId),
    roomsEnabled ? supabase.rpc("room_dashboard") : null,
  ]);
  for (const query of [savedGroups, savedOffers, joinedGroups, joinedOffers, dashboard]) {
    if (query?.error) throw query.error;
  }
  const savedRooms = (dashboard?.data?.saved as RoomRow[] ?? []).map(roomFromRow);
  return {
    saved: new Set([
      ...(savedGroups.data ?? []).map(row => "group:" + row.groupId),
      ...(savedOffers.data ?? []).map(row => "offer:" + row.offerId),
      ...savedRooms.map(listingKey),
    ]),
    joined: new Set([
      ...(joinedGroups.data ?? []).map(row => "group:" + row.groupId),
      ...(joinedOffers.data ?? []).map(row => "offer:" + row.offerId),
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
  // Group creators are also members. Keep older posts and interests accessible
  // from the account even when they have fallen off the discovery page.
  let missingGroups = false;
  if (member && groupResult.status === "fulfilled") {
    const missing = new Set([...member.joined, ...member.saved].filter(key => key.startsWith("group:")));
    for (const group of visibleGroups) missing.delete(listingKey(group));
    const ids = [...missing].map(key => key.slice("group:".length));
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
  if (userId && splitData.splits.length) {
    const present = new Set(offersForUser.map(o => o.id));
    const ids = splitData.splits.filter(s => !present.has(s.id)).map(s => s.id);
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
    items, saved: member?.saved ?? new Set<string>(), joined: member?.joined ?? new Set<string>(),
    memberReady: Boolean(member), error: failed.length ? "Couldn’t load " + failed.join(", ") + "." : "",
  };
}

export async function changeSave(item: Listing, saved: boolean) {
  const { error } = item.type === "room"
    ? await supabase.rpc("room_action", { action: "save", payload: { id: item.id, saved: !saved } })
    : await supabase.rpc("market_action", { action: "save", payload: { kind: item.type, id: item.id } });
  if (error) throw new Error("Couldn’t update your saved items. Try again.");
}
