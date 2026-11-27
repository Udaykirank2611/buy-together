import { client } from '../data/store'
import type { RoomData } from './model'

export interface RoomListing {
  id: string
  owner_id: string
  owner_name: string
  status: string
  created_at: string
  updated_at: string
  expires_at: string | null
  data: RoomData
  distance_km?: number | null
  is_saved: boolean
  interest_status?: string | null
  match_reasons: string[]
  match_label: string | null
  review_note?: string
  views?: number
  requests?: number
}
export interface RoomFilters {
  q?: string
  city?: string
  locality?: string
  type?: string
  gender?: string
  occupation?: string
  roomType?: string
  propertyType?: string
  bhk?: string
  furnishing?: string
  amenities?: string[]
  minRent?: number
  maxRent?: number
  maxMonthly?: number
  minDeposit?: number
  maxDeposit?: number
  availableFrom?: string
  lat?: number
  lng?: number
  radiusKm?: number
  sort?: string
  excludeId?: string
}
export interface RoomRequest {
  id: string
  listing_id: string
  title: string
  owner_id: string
  requester_id: string
  name: string
  status: string
  move_in: string
  duration: string
  occupation: string
  introduction: string
  message: string
  conversation_id: string | null
  shared_preferences?: Record<string, unknown>
  created_at: string
}
export interface RoomAccount {
  listings: RoomListing[]
  saved: RoomListing[]
  recent: RoomListing[]
  received: RoomRequest[]
  sent: RoomRequest[]
  preferences: Record<string, unknown>
}
export interface RoomAdminData {
  counts: Record<string, number>
  cities: Record<string, number>
  categories: Record<string, number>
  rents: Record<string, number>
  listings: RoomListing[]
  reports: { id: string; targetId: string; reason: string; status: string }[]
  settings: { expiryDays: number; categories: string[]; amenities: string[] }
  audit: { id: string; action: string; createdAt: string }[]
}
async function read<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!client) throw new Error('Room Sharing requires a connection to the marketplace.')
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error(error.message)
  return data as T
}
export const roomSearch = (filters: RoomFilters = {}, page = 0, limit = 12) =>
  read<RoomListing[]>('room_search', { filters, page_number: page, page_size: limit })
export const roomGet = (id: string) => read<RoomListing | null>('room_get', { listing_id: id })
export const roomDashboard = () => read<RoomAccount>('room_dashboard')
export const roomChatContext = (id: string) =>
  read<{
    id: string
    title: string
    photo: string | null
    locality: string
    rent: number
    status: string
    connection: string
  } | null>('room_chat_context', { thread_id: id })
export const roomAdmin = (page = 0) =>
  read<RoomAdminData>('room_admin_dashboard', { page_number: page })
export const roomCatalog = () => read<{ categories: string[]; amenities: string[] }>('room_catalog')
export const roomAction = <T = string>(action: string, payload: Record<string, unknown> = {}) =>
  read<T>('room_action', { action, payload })
export const roomModerate = <T = void>(action: string, payload: Record<string, unknown> = {}) =>
  read<T>('room_moderate', { action, payload })
