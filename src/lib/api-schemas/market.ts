// Shapes the phone app receives for group buys, split offers and rooms. Installed phone builds depend on them:
// add fields freely, but never rename or remove one without keeping the old shape answering.
import { z } from "zod/v4";

const when = z.iso.datetime({ offset: true });

export const Group = z.object({
  id: z.uuid(),
  title: z.string(),
  brand: z.string(),
  category: z.string(),
  image: z.string(),
  description: z.string(),
  city: z.string(),
  area: z.string(),
  variant: z.string(),
  fuel: z.string(),
  transmission: z.string(),
  budget: z.number(),
  targetDiscount: z.number(),
  capacity: z.number(),
  joined: z.number(),
  status: z.string(),
  createdAt: when,
});

export const GROUP_COLUMNS =
  "id,title,brand,category,image,description,city,area,variant,fuel,transmission,budget,targetDiscount,capacity,joined,status,createdAt" as const;

interface GroupRow {
  id: string; title: string; brand: string; category: string; image: string; description: string; city: string
  area: string; variant: string; fuel: string; transmission: string; budget: number; targetDiscount: number
  capacity: number; joined: number; status: string; createdAt: string
}

export const toGroup = (row: GroupRow): z.input<typeof Group> => ({
  ...row,
  budget: Number(row.budget),
  targetDiscount: Number(row.targetDiscount),
  createdAt: new Date(row.createdAt).toISOString(),
});

export const Offer = z.object({
  id: z.uuid(),
  title: z.string(),
  brand: z.string(),
  category: z.string(),
  image: z.string(),
  description: z.string(),
  city: z.string(),
  area: z.string(),
  meetingArea: z.string(),
  store: z.string(),
  offerType: z.string(),
  // Shop price of one piece, and what one piece costs after the split.
  originalPrice: z.number(),
  piecePrice: z.number(),
  pieces: z.number(),
  piecesClaimed: z.number(),
  status: z.string(),
  expiresAt: when,
  createdAt: when,
});

export const OFFER_COLUMNS =
  "id,title,brand,category,image,description,city,area,meetingArea,store,offerType,originalPrice,totalPrice,quantity,claimedPieces,joined,capacity,status,expiresAt,createdAt" as const;

interface OfferRow {
  id: string; title: string; brand: string; category: string; image: string; description: string; city: string
  area: string; meetingArea: string; store: string; offerType: string; originalPrice: number; totalPrice: number
  quantity: number; claimedPieces: number; status: string; expiresAt: string; createdAt: string
}

export const toOffer = (row: OfferRow): z.input<typeof Offer> => {
  const pieces = Math.max(1, Number(row.quantity));
  return {
    id: row.id,
    title: row.title,
    brand: row.brand,
    category: row.category,
    // Split-offer photos are real uploads; an old stock path is not the product.
    image: row.image.startsWith("/images/") ? "" : row.image,
    description: row.description,
    city: row.city,
    area: row.area,
    meetingArea: row.meetingArea,
    store: row.store,
    offerType: row.offerType,
    originalPrice: Number(row.originalPrice),
    piecePrice: Math.round((Number(row.totalPrice) * 100) / pieces) / 100,
    pieces,
    piecesClaimed: Math.min(pieces, Math.max(0, Number(row.claimedPieces))),
    status: row.status,
    expiresAt: new Date(row.expiresAt).toISOString(),
    createdAt: new Date(row.createdAt).toISOString(),
  };
};

export const Room = z.object({
  id: z.uuid(),
  // "have_room" for someone offering a place, "need_room" for someone looking.
  kind: z.string(),
  title: z.string(),
  description: z.string(),
  houseRules: z.string(),
  city: z.string(),
  locality: z.string(),
  propertyType: z.string(),
  bhk: z.string(),
  roomType: z.string(),
  availableFrom: z.string(),
  // Rupees a month: the rent for a room on offer, the top of the budget for someone looking.
  monthly: z.number(),
  deposit: z.number(),
  photos: z.array(z.string()),
  amenities: z.array(z.string()),
  ownerName: z.string(),
});

const text = z.string().catch("");
const amount = z.number().catch(0);
const RoomRow = z.object({
  id: z.uuid(),
  owner_name: text,
  data: z.object({
    basic: z.object({ type: text, title: text, description: text, houseRules: text, propertyType: text, bhk: text, roomType: text, availableFrom: text }),
    location: z.object({ city: text, locality: text }),
    costs: z.object({ rentPaise: amount, depositPaise: amount, maxBudgetPaise: amount, maxDepositPaise: amount }),
    photos: z.array(z.string()).catch([]),
    amenities: z.array(z.string()).catch([]),
  }),
});

export function toRoom(value: unknown): z.input<typeof Room> | null {
  const parsed = RoomRow.safeParse(value);
  if (!parsed.success) return null;
  const { id, owner_name, data } = parsed.data;
  const looking = data.basic.type === "need_room";
  return {
    id,
    kind: data.basic.type,
    title: data.basic.title,
    description: data.basic.description,
    houseRules: data.basic.houseRules,
    city: data.location.city,
    locality: data.location.locality,
    propertyType: data.basic.propertyType,
    bhk: data.basic.bhk,
    roomType: data.basic.roomType,
    availableFrom: data.basic.availableFrom,
    monthly: (looking ? data.costs.maxBudgetPaise : data.costs.rentPaise) / 100,
    deposit: (looking ? data.costs.maxDepositPaise : data.costs.depositPaise) / 100,
    photos: data.photos,
    amenities: data.amenities,
    ownerName: owner_name,
  };
}
