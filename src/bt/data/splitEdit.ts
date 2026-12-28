import type { Offer } from "./types";

// Exclude owner, status, review fields and photo paths from every edit.
export type SplitEdit = Pick<
  Offer,
  | "id"
  | "title"
  | "brand"
  | "category"
  | "description"
  | "store"
  | "city"
  | "area"
  | "meetingArea"
  | "lat"
  | "lng"
  | "offerType"
  | "originalPrice"
  | "totalPrice"
  | "expiresAt"
  | "quantity"
  | "capacity"
  | "minParticipants"
> & { ownerPieces: number };

export function canEditSplit(
  offer: Offer & { deletedAt?: string | null },
  userId: string | undefined,
) {
  return Boolean(
    userId &&
    userId === offer.ownerId &&
    !offer.deletedAt &&
    !offer.completedAt &&
    (offer.status === "Open" || offer.status === "Full") &&
    offer.imageReview !== "processing" &&
    offer.imageReview !== "rejected",
  );
}

export function hasSplitChanges(offer: Offer, ownerPieces: number, edit: SplitEdit) {
  return (Object.keys(edit) as (keyof SplitEdit)[]).some(
    (key) => edit[key] !== (key === "ownerPieces" ? ownerPieces : offer[key]),
  );
}
