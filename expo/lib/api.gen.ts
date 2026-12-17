// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface GetGroupInput {
  id: string;
}
export interface GetGroupOutput {
  id: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  description: string;
  city: string;
  area: string;
  variant: string;
  fuel: string;
  transmission: string;
  budget: number;
  targetDiscount: number;
  capacity: number;
  joined: number;
  status: string;
  createdAt: string;
}
export function getGroup(input: GetGroupInput): Promise<GetGroupOutput> {
  const { id, ...rest } = input;
  return api.get<GetGroupOutput>(`/api/public/groups/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetOfferInput {
  id: string;
}
export interface GetOfferOutput {
  id: string;
  title: string;
  brand: string;
  category: string;
  image: string;
  description: string;
  city: string;
  area: string;
  meetingArea: string;
  store: string;
  offerType: string;
  originalPrice: number;
  piecePrice: number;
  pieces: number;
  piecesClaimed: number;
  status: string;
  expiresAt: string;
  createdAt: string;
}
export function getOffer(input: GetOfferInput): Promise<GetOfferOutput> {
  const { id, ...rest } = input;
  return api.get<GetOfferOutput>(`/api/public/offers/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetRoomInput {
  id: string;
}
export interface GetRoomOutput {
  id: string;
  kind: string;
  title: string;
  description: string;
  houseRules: string;
  city: string;
  locality: string;
  propertyType: string;
  bhk: string;
  roomType: string;
  availableFrom: string;
  monthly: number;
  deposit: number;
  photos: string[];
  amenities: string[];
  ownerName: string;
}
export function getRoom(input: GetRoomInput): Promise<GetRoomOutput> {
  const { id, ...rest } = input;
  return api.get<GetRoomOutput>(`/api/public/rooms/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListGroupsOutput {
  groups: {
    id: string;
    title: string;
    brand: string;
    category: string;
    image: string;
    description: string;
    city: string;
    area: string;
    variant: string;
    fuel: string;
    transmission: string;
    budget: number;
    targetDiscount: number;
    capacity: number;
    joined: number;
    status: string;
    createdAt: string;
  }[];
}
/** Group buys anyone can browse, newest first. */
export function listGroups(): Promise<ListGroupsOutput> {
  return api.get<ListGroupsOutput>(`/api/public/groups`);
}

export interface ListOffersOutput {
  offers: {
    id: string;
    title: string;
    brand: string;
    category: string;
    image: string;
    description: string;
    city: string;
    area: string;
    meetingArea: string;
    store: string;
    offerType: string;
    originalPrice: number;
    piecePrice: number;
    pieces: number;
    piecesClaimed: number;
    status: string;
    expiresAt: string;
    createdAt: string;
  }[];
}
/** Approved split offers, open ones first. */
export function listOffers(): Promise<ListOffersOutput> {
  return api.get<ListOffersOutput>(`/api/public/offers`);
}

export interface ListRoomsOutput {
  rooms: {
    id: string;
    kind: string;
    title: string;
    description: string;
    houseRules: string;
    city: string;
    locality: string;
    propertyType: string;
    bhk: string;
    roomType: string;
    availableFrom: string;
    monthly: number;
    deposit: number;
    photos: string[];
    amenities: string[];
    ownerName: string;
  }[];
}
/** Published room-sharing listings. */
export function listRooms(): Promise<ListRoomsOutput> {
  return api.get<ListRoomsOutput>(`/api/public/rooms`);
}
