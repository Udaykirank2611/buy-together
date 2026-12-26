import type { AdLocation } from "./AdLocationField";
import { isVehiclePhoto, listingPhotos, maxPhotos, photoPrefix } from "./gallery";
import { groupQuestions, isVehicleCategory } from "./groupQuestions";

export type AdKind = "offer" | "group";

export const offerTypes = [
  "Buy 1 Get 1", "Buy 1 Get 2", "Multi-buy discount", "Family pack",
  "Bulk discount", "Combo deal", "Bundle offer", "Other",
];

export const radiusOptions = ["2", "5", "10", "25", "50"];

export function stages(kind: AdKind): string[] {
  return kind === "offer"
    ? ["Category", "Product", "Offer terms", "Location", "Review"]
    : ["Category", "Product", "Location", "Buying preferences", "Description", "Review"];
}

export function newDraft(kind: AdKind) {
  const date = new Date();
  date.setDate(date.getDate() + (kind === "offer" ? 7 : 30));
  return {
    title: "", category: "", brand: "", description: "", image: "", extraImages: [] as string[], date,
    store: "", meetingArea: "", offerType: "Buy 1 Get 1", original: "", split: "", quantity: "2", owner: "1",
    variant: "", fuel: "Petrol", transmission: "Automatic", color: "", spec: "", condition: "New",
    radius: "10", flexible: "Flexible", budget: "", discount: "", buyers: "2",
  };
}

export type Draft = ReturnType<typeof newDraft>;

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

function endOfDay(date: Date) {
  const end = new Date(date).setHours(23, 59, 59, 999);
  if (!Number.isFinite(end) || end <= Date.now()) throw new Error("Choose today or a later date.");
  return end;
}

function category(draft: Draft, allowed: readonly string[]) {
  if (!allowed.includes(draft.category)) throw new Error("Choose a product category.");
  return draft.category;
}

function description(draft: Draft) {
  const text = draft.description.trim();
  if (text.length < 5) throw new Error("Describe the product in at least five characters.");
  if (text.length > 2000) throw new Error("Keep the description within 2,000 characters.");
  return text;
}

export type DraftPhotos = Pick<Draft, "image" | "extraImages">;

// Drafts hold original uploads only. The first entry is always the selected cover.
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const listingPhoto = new RegExp("^" + photoPrefix + uuid + "/" + uuid + "\\.(jpeg|png|webp)$");

export function photoFields(images: string[]): DraftPhotos {
  return { image: images[0] ?? "", extraImages: images.slice(1) };
}

export function photoPaths({ image, extraImages }: DraftPhotos, owner?: string, vehicle = false) {
  if (!image && !extraImages.length) return [];
  const images = [image, ...extraImages];
  if (vehicle && images.length <= maxPhotos && new Set(images).size === images.length &&
      images.every(value => typeof value === "string" && isVehiclePhoto(value, owner))) return images;
  if (images.length > maxPhotos || new Set(images).size !== images.length ||
    images.some(value => typeof value !== "string" || !listingPhoto.test(value) || listingPhotos(value).length !== 1 ||
      (owner !== undefined && !value.startsWith(photoPrefix + owner + "/")))) {
    throw new Error("Choose your product images again or remove them.");
  }
  return images.map(value => value.slice(photoPrefix.length));
}

export function uploadedImage(path: unknown, owner: string, expectedCount = 1) {
  if (typeof path !== "string" || !path.startsWith(owner + "/") ||
    !listingPhoto.test(photoPrefix + path) || listingPhotos(photoPrefix + path).length !== expectedCount) {
    throw new Error("Upload incomplete. Please choose the photo again.");
  }
  return photoPrefix + path;
}

function product(draft: Draft) {
  const title = draft.title.trim();
  if (!title) throw new Error("Enter a product name.");
  if (title.length > 180) throw new Error("Keep the product name within 180 characters.");
  photoPaths(draft, undefined, isVehicleCategory(draft.category));
  return { title, brand: draft.brand.trim(), image: draft.image };
}

function storeName(draft: Draft) {
  const store = draft.store.trim();
  if (!store) throw new Error("Enter the name of the store offering this deal.");
  return store;
}

function offerTerms(draft: Draft, existingType?: string) {
  if (draft.offerType !== existingType && !offerTypes.includes(draft.offerType)) throw new Error("Choose an offer type.");
  const originalPrice = amount(draft.original, "the original price");
  const pricePerPiece = amount(draft.split, "the split price");
  if (pricePerPiece > originalPrice) throw new Error("The split price can’t exceed the original price.");
  const quantity = count(draft.quantity, 2, 1000, "Enter 2 to 1,000 total pieces.");
  const ownerPieces = count(draft.owner, 1, quantity - 1, "Keep at least one piece and leave one for another buyer.");
  const totalPrice = Math.round(pricePerPiece * 100) * quantity / 100;
  if (totalPrice >= 1e12) throw new Error("The total is too high. Check the split price and quantity.");
  return {
    offerType: draft.offerType, originalPrice, pricePerPiece, ownerPieces,
    quantity, totalPrice, capacity: quantity, minParticipants: 1, expiresAt: new Date(endOfDay(draft.date)).toISOString(),
  };
}

function groupProduct(draft: Draft) {
  const budget = amount(draft.budget, "a budget per buyer");
  if (budget < 1) throw new Error("Enter a budget per buyer of at least ₹1.");
  const car = draft.category === "Cars";
  const vehicle = isVehicleCategory(draft.category);
  return {
    budget, variant: draft.variant.trim(), spec: draft.spec.trim(),
    color: groupQuestions(draft.category).colour ? draft.color.trim() : "",
    fuel: vehicle ? draft.fuel : "", transmission: car ? draft.transmission : "",
    condition: vehicle ? draft.condition : "New",
  };
}

function preferences(draft: Draft) {
  const windowDays = Math.ceil((endOfDay(draft.date) - Date.now()) / 86400000);
  if (windowDays > 3650) throw new Error("Choose a purchase date within 3,650 days.");
  const capacity = count(draft.buyers, 2, 1000, "Choose a group size of 2 to 1,000 buyers.");
  const targetDiscount = amount(draft.discount, "a target discount", true);
  if (targetDiscount > Number(draft.budget)) throw new Error("The target discount can’t exceed the budget per buyer.");
  if (!["Flexible", "Strict"].includes(draft.flexible)) throw new Error("Choose a buying preference.");
  return { targetDiscount, capacity, windowDays, flexible: draft.flexible === "Flexible" };
}

function radius(draft: Draft) {
  if (!radiusOptions.includes(draft.radius)) throw new Error("Choose a search radius.");
  return Number(draft.radius);
}

function adProduct(draft: Draft, categories: readonly string[]) {
  return { category: category(draft, categories), ...product(draft), description: description(draft) };
}

export function offerDetails(draft: Draft, categories: readonly string[], existingType?: string) {
  return { ...adProduct(draft, categories), store: storeName(draft), ...offerTerms(draft, existingType), meetingArea: draft.meetingArea.trim() };
}

export function adDetails(kind: AdKind, draft: Draft, categories: readonly string[]) {
  if (kind === "offer") return offerDetails(draft, categories);
  return { ...adProduct(draft, categories), ...groupProduct(draft), ...preferences(draft), radius: radius(draft) };
}

export function adPlace(location: AdLocation) {
  const city = location.city.trim();
  const area = location.area.trim();
  if (!city || city.length > 100) throw new Error("Enter a city of up to 100 characters.");
  if (!area) throw new Error("Enter a place or neighbourhood. You can type your own.");
  if (area.length > 100) throw new Error("Keep the locality within 100 characters.");
  // Device coordinates never belong in an ad without an explicit selection.
  const point = location.source ? location.point : null;
  if (point && (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)
    || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180)) {
    throw new Error("Choose the location again or enter it manually.");
  }
  return { city, area, lat: point?.lat ?? null, lng: point?.lng ?? null };
}

export function validateStep(kind: AdKind, stepIndex: number, draft: Draft, categories: readonly string[], location: AdLocation) {
  switch (stages(kind)[stepIndex]) {
    case "Category":
      category(draft, categories);
      break;
    case "Product":
      product(draft);
      if (kind === "offer") description(draft);
      else groupProduct(draft);
      break;
    case "Offer terms":
      offerTerms(draft);
      break;
    case "Location":
      adPlace(location);
      if (kind === "offer") storeName(draft);
      if (kind === "group") radius(draft);
      break;
    case "Buying preferences":
      preferences(draft);
      break;
    case "Description":
      description(draft);
      break;
    case "Review":
      adDetails(kind, draft, categories);
      adPlace(location);
      break;
    default:
      throw new Error("Choose a listing step.");
  }
}
