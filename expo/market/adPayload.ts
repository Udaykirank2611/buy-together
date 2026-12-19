import type { AdLocation } from "./AdLocationField";

export type AdKind = "offer" | "group";

export const offerTypes = [
  "Buy 1 Get 1", "Buy 1 Get 2", "Multi-buy discount", "Family pack",
  "Bulk discount", "Combo deal", "Bundle offer", "Other",
];

export function newDraft(kind: AdKind) {
  const date = new Date();
  date.setDate(date.getDate() + (kind === "offer" ? 7 : 30));
  return {
    title: "", category: "", description: "", date,
    store: "", offerType: "Bundle offer", original: "", split: "", quantity: "2", owner: "1",
    budget: "", discount: "0", buyers: "5",
  };
}

type Draft = ReturnType<typeof newDraft>;

function amount(input: string, label: string, allowZero = false) {
  const value = input.trim();
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(value)) {
    throw new Error("Enter " + label + " in rupees with up to two decimal places.");
  }
  if (!allowZero && Number(value) <= 0) throw new Error("Enter " + label + " above ₹0.");
  return Number(value);
}

function count(input: string, minimum: number, maximum: number, message: string) {
  const value = input.trim();
  if (!/^\d+$/.test(value) || Number(value) < minimum || Number(value) > maximum) throw new Error(message);
  return Number(value);
}

export function adDetails(kind: AdKind, draft: Draft, categories: string[]) {
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (!title) throw new Error("Enter a product name.");
  if (!categories.includes(draft.category)) throw new Error("Choose a product category.");
  if (description.length < 5) throw new Error("Describe the product in at least five characters.");
  const base = { title, category: draft.category, description, image: "" };
  const end = new Date(draft.date).setHours(23, 59, 59, 999);
  const now = Date.now();
  if (!Number.isFinite(end) || end <= now) throw new Error("Choose today or a later date.");

  if (kind === "offer") {
    const store = draft.store.trim();
    if (!store) throw new Error("Enter the name of the store offering this deal.");
    const originalPrice = amount(draft.original, "the original price");
    const pricePerPiece = amount(draft.split, "the split price");
    if (pricePerPiece > originalPrice) throw new Error("The split price can’t exceed the original price.");
    const quantity = count(draft.quantity, 2, 1000, "Enter 2 to 1,000 total pieces.");
    const ownerPieces = count(draft.owner, 1, quantity - 1, "Keep at least one piece and leave one for another buyer.");
    const totalPrice = Math.round(pricePerPiece * 100) * quantity / 100;
    if (totalPrice >= 1e12) throw new Error("The total is too high. Check the split price and quantity.");
    return {
      ...base, store, offerType: draft.offerType, originalPrice, pricePerPiece, ownerPieces,
      quantity, totalPrice, capacity: quantity, minParticipants: 1, expiresAt: new Date(end).toISOString(),
    };
  }

  const budget = amount(draft.budget, "a budget per buyer");
  const targetDiscount = amount(draft.discount, "a target discount", true);
  if (targetDiscount > budget) throw new Error("The target discount can’t exceed the budget per buyer.");
  const capacity = count(draft.buyers, 2, 1000, "Choose a group size of 2 to 1,000 buyers.");
  const windowDays = Math.ceil((end - now) / 86400000);
  if (windowDays > 3650) throw new Error("Choose a purchase date within 3,650 days.");
  return { ...base, budget, targetDiscount, capacity, windowDays };
}

export function adPlace(location: AdLocation) {
  const city = location.city.trim();
  const area = location.area.trim();
  if (!city || city.length > 100) throw new Error("Enter a city of up to 100 characters.");
  if (!area) throw new Error("Enter a place or neighbourhood. You can type your own.");
  // Device coordinates never belong in an ad without an explicit selection.
  const point = location.source ? location.point : null;
  if (point && (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)
    || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180)) {
    throw new Error("Choose the location again or enter it manually.");
  }
  return { city, area, lat: point?.lat ?? null, lng: point?.lng ?? null };
}
