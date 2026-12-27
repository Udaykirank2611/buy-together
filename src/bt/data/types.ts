import type { SplitData } from '../../../expo/market/splitData'
export type { SplitHistory, RatingSummary, SplitPartner } from '../../../expo/market/splitData'

export type Kind = 'offer' | 'group'
export type GroupStatus =
  | 'Recruiting'
  | 'Ready for Quotations'
  | 'Negotiating'
  | 'Quotes Received'
  | 'Closed'
  | 'Cancelled'
export interface Profile {
  id: string
  name: string
  avatar: string
  city: string
  state: string
  interests: string[]
  createdAt: string
  status: 'active' | 'suspended'
  verified: boolean
  completed: number
  preferences: Record<string, unknown>
}
export interface Listing {
  updatedAt?: string
  photos?: string[]
  id: string
  title: string
  brand: string
  category: string
  image: string
  city: string
  area: string
  description: string
  ownerId: string
  lat: number | null
  lng: number | null
  capacity: number
  joined: number
  createdAt: string
}
export interface Offer extends Listing {
  completedAt?: string | null
  store: string
  offerType: string
  originalPrice: number
  totalPrice: number
  quantity: number
  claimedPieces?: number
  minParticipants: number
  expiresAt: string
  status: 'Open' | 'Full' | 'Closed' | 'Cancelled' | 'Processing' | 'Rejected'
  imageReview?: string
  reviewReason?: string
  meetingArea: string
}
export interface Group extends Listing {
  variant: string
  fuel: string
  transmission: string
  budget: number
  targetDiscount: number
  windowDays: number
  status: GroupStatus
  spec: string
  color: string
  condition: string
  flexible: boolean
  radius: number
}
export interface Dealer {
  id: string
  name: string
  location: string
  status: 'pending' | 'verified' | 'suspended'
  createdAt: string
}
export interface Quote {
  id: string
  groupId: string
  dealerId: string
  dealerName: string
  location: string
  product: string
  basePrice: number
  discount: number
  charges: number
  taxes: number
  insurance: number
  finalAmount: number
  validUntil: string
  minimumBuyers: number
  terms: string
  createdAt: string
}
export interface Report {
  id: string
  userId: string
  kind: string
  targetId: string
  reason: string
  status: string
  createdAt: string
}
export interface Notice {
  id: string
  userId: string
  title: string
  body: string
  link: string
  read: boolean
  createdAt: string
}
export interface Conversation {
  id: string
  kind: 'group' | 'offer' | 'direct' | 'room'
  targetId: string
  offerId?: string | null
  title: string
  createdAt: string
}
export interface Message {
  id: string
  conversationId: string
  senderId: string
  body: string
  attachment: string
  createdAt: string
}
export interface Activity {
  id: string
  userId: string
  body: string
  createdAt: string
}
export interface Market extends SplitData {
  compactCatalog?: boolean
  activeProfileCount?: number
  ready: boolean
  error: string
  mode: 'demo' | 'live'
  user: Profile | null
  isAdmin: boolean
  profiles: Profile[]
  offers: Offer[]
  groups: Group[]
  dealers: Dealer[]
  quotes: Quote[]
  reports: Report[]
  notifications: Notice[]
  conversations: Conversation[]
  messages: Message[]
  unreadByThread?: Record<string, number>
  activities: Activity[]
  savedOffers: string[]
  savedGroups: string[]
  joinedOffers: string[]
  joinedGroups: string[]
  quoteInterests: string[]
  blockedUsers: string[]
  groupMembers: { groupId: string; userId: string }[]
  offerMembers: { offerId: string; userId: string; pieces?: number }[]
  conversationMembers: {
    conversationId: string
    userId: string
    lastRead: string
  }[]
  auditLogs: {
    id: string
    actorId: string
    action: string
    targetId: string
    createdAt: string
  }[]
}
export type OfferInput = Partial<Offer> & { ownerPieces?: number; pricePerPiece?: number } &
  Pick<
    Offer,
    | 'title'
    | 'category'
    | 'city'
    | 'store'
    | 'originalPrice'
    | 'totalPrice'
    | 'quantity'
    | 'capacity'
    | 'expiresAt'
  >
export type GroupInput = Partial<Group> &
  Pick<
    Group,
    | 'title'
    | 'category'
    | 'city'
    | 'capacity'
    | 'budget'
    | 'targetDiscount'
    | 'windowDays'
  >
export interface MatchPreference {
  product?: string
  brand?: string
  variant?: string
  category?: string
  city?: string
  budget?: number
  windowDays?: number
  fuel?: string
  transmission?: string
  quantity?: number
  interests?: string[]
  lat?: number
  lng?: number
  radius?: number
}
