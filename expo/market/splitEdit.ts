import type { GetOfferOutput } from "@/lib/api.gen";
import { adPlace, newDraft, offerDetails, type Draft } from "./adPayload";
import type { AdLocation } from "./adPin";

type OfferStatus = {
  id: string; status: string; completedAt?: string | null; expiresAt: string;
  deletedAt?: string | null; imageReview?: string | null;
};

export function canEditSplit(offer: OfferStatus, owner: boolean) {
  return owner && !offer.completedAt && !offer.deletedAt &&
    (offer.status === "Open" || offer.status === "Full") &&
    offer.imageReview !== "processing" && offer.imageReview !== "rejected";
}

export type OwnedSplit = OfferStatus & Pick<GetOfferOutput,
  "title" | "brand" | "category" | "description" | "city" | "area" | "meetingArea" | "store" | "offerType" | "originalPrice"
> & {
  ownerId: string; updatedAt: string; lat: number | null; lng: number | null;
  quantity: number; ownerPieces: number; joined: number; capacity: number; minParticipants: number; totalPrice: number;
};

function unitPrice(offer: OwnedSplit) {
  return Math.round(offer.totalPrice * 100 / offer.quantity) / 100;
}

export function splitDraft(offer: OwnedSplit): { draft: Draft; location: AdLocation } {
  const { title, brand, category, description, city, area, meetingArea, store, offerType, lat, lng } = offer;
  const point = lat == null || lng == null ? null : { lat, lng };
  return {
    draft: {
      ...newDraft("offer"), title, brand, category, description, meetingArea, store, offerType,
      date: new Date(offer.expiresAt), original: String(offer.originalPrice), split: String(unitPrice(offer)),
      quantity: String(offer.quantity), owner: String(offer.ownerPieces),
    },
    location: { city, area, point, source: point ? "pin" : null },
  };
}

export function splitEditPayload(offer: OwnedSplit, draft: Draft, location: AdLocation, categories: readonly string[]) {
  const details = offerDetails(draft, categories, offer.offerType);
  const { title, brand, category, description, store, meetingArea, offerType, originalPrice, quantity, ownerPieces } = details;
  const resized = quantity !== offer.quantity;
  if (offer.joined > 1 && (resized || ownerPieces !== offer.ownerPieces)) {
    throw new Error("Other buyers have reservations. Keep the original quantities.");
  }
  // Round only a changed price. Older offers may have uneven shares or a specific expiry time.
  const changes = {
    title, brand, category, description, store, meetingArea, offerType, originalPrice, quantity, ownerPieces,
    ...adPlace(location), capacity: resized ? quantity : offer.capacity, minParticipants: offer.minParticipants,
    totalPrice: resized || details.pricePerPiece !== unitPrice(offer) ? details.totalPrice : offer.totalPrice,
    // Only retain a precise legacy time when it is still in the future.
    // An offer which expired earlier today can be renewed through tonight.
    expiresAt: Date.parse(offer.expiresAt) > Date.now() &&
      draft.date.toDateString() === new Date(offer.expiresAt).toDateString() ? offer.expiresAt : details.expiresAt,
  };
  if (!(Object.keys(changes) as (keyof typeof changes)[]).some(key => changes[key] !== offer[key])) {
    throw new Error("Change at least one detail before saving.");
  }
  // Keep the original photo approval and all membership data on the server.
  return { id: offer.id, expectedUpdatedAt: offer.updatedAt, ...changes };
}
