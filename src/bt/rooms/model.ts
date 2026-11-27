import { money } from '../data/domain'

export const typeLabels = {
  have_room: 'I have a room',
  need_room: 'I need a room',
  rent_together: "Let's rent together",
  replacement: 'Roommate replacement',
} as const
export type RoomType = keyof typeof typeLabels
export const propertyTypes = [
  'Apartment',
  'Independent house',
  'Villa',
  'PG',
  'Hostel',
  'Studio apartment',
  'Other',
]
export const bhkOptions = ['1BHK', '2BHK', '3BHK', '4BHK', 'Other']
export const furnishingOptions = ['Fully furnished', 'Semi-furnished', 'Unfurnished']
export const roomAmenities = [
  ...furnishingOptions,
  'Air conditioning',
  'Wi-Fi',
  'Washing machine',
  'Refrigerator',
  'Geyser',
  'Kitchen',
  'Bed',
  'Wardrobe',
  'Attached bathroom',
  'Balcony',
  'Power backup',
  'Lift',
  'Security',
  'CCTV in common areas',
  'Bike parking',
  'Car parking',
  'Drinking water',
  'Gym',
  'Swimming pool',
]
export const expenseLabels = {
  maintenance: 'Maintenance',
  electricity: 'Electricity',
  water: 'Water',
  wifi: 'Wi-Fi',
  maid: 'Maid',
  cooking: 'Cooking',
  parking: 'Parking',
  otherMonthly: 'Other recurring expenses',
  brokerage: 'Brokerage',
  otherOneTime: 'Other one-time expenses',
} as const
export type ExpenseKey = keyof typeof expenseLabels
export const expenseModes = {
  na: 'Not applicable',
  included: 'Included in rent',
  fixed: 'Fixed per person',
  shared: 'Shared among occupants',
  usage: 'Based on actual usage',
} as const
export type ExpenseMode = keyof typeof expenseModes
export type RoomExpense = {
  key: ExpenseKey
  mode: ExpenseMode
  amountPaise: number
  estimated: boolean
}
export const roommateOptions = ['Any', 'Male', 'Female'] as const
export const occupationOptions = ['Any', 'Working professional', 'Student'] as const
export const lifestyleOptions = {
  food: ['Vegetarian', 'Non-vegetarian', 'Eggetarian'],
  smoking: ['Non-smoking preferred', 'Smoking allowed'],
  alcohol: ['Alcohol allowed', 'Alcohol-free household'],
  pets: ['Pets welcome', 'No pets'],
  cleanliness: ['Shared cleaning rota', 'Professional cleaning', 'Clean as you go'],
  household: ['Quiet household', 'Social household'],
  workFromHome: ['Work from home welcome', 'Shared daytime workspace unavailable'],
  nightShift: ['Night shifts welcome', 'Regular daytime schedule preferred'],
  cooking: ['Shared cooking', 'Separate cooking'],
  guests: ['Guests welcome', 'Guests by agreement', 'No overnight guests'],
} as const
export const lifestyleLabels: Record<keyof typeof lifestyleOptions, string> = {
  food: 'Food preference',
  smoking: 'Smoking',
  alcohol: 'Alcohol',
  pets: 'Pets',
  cleanliness: 'Cleanliness',
  household: 'Household atmosphere',
  workFromHome: 'Work from home',
  nightShift: 'Night shifts',
  cooking: 'Cooking',
  guests: 'Guest policy',
}
export type RoomPreferences = Record<keyof typeof lifestyleOptions, string> & {
  roommate: (typeof roommateOptions)[number]
  occupation: (typeof occupationOptions)[number]
  minAge: number | null
  maxAge: number | null
  required: string[]
  sharedAccommodation: boolean
}
export type RoomCosts = {
  split: 'equal' | 'custom'
  occupants: number
  rentPaise: number
  depositPaise: number
  customRentPaise: number
  customDepositPaise: number
  minBudgetPaise: number
  maxBudgetPaise: number
  maxDepositPaise: number
  targetMonthlyPaise: number
  expenses: RoomExpense[]
}
export type RoomData = {
  basic: {
    type: RoomType
    title: string
    description: string
    propertyType: string
    bhk: string
    roomType: 'Private' | 'Shared'
    vacancies: number
    currentOccupants: number
    roommatesRequired: number
    availableFrom: string
    durationMonths: number
    houseRules: string
  }
  location: {
    state: string
    city: string
    locality: string
    pin: string
    landmark: string
    metro: string
    workplace: string
    lat: number | null
    lng: number | null
  }
  preferences: RoomPreferences
  costs: RoomCosts
  amenities: string[]
  photos: string[]
  confirmed: boolean
}
export function emptyRoomData(): RoomData {
  return {
    basic: {
      type: 'have_room',
      title: '',
      description: '',
      propertyType: 'Apartment',
      bhk: '2BHK',
      roomType: 'Private',
      vacancies: 1,
      currentOccupants: 1,
      roommatesRequired: 1,
      availableFrom: '',
      durationMonths: 6,
      houseRules: '',
    },
    location: {
      state: '',
      city: '',
      locality: '',
      pin: '',
      landmark: '',
      metro: '',
      workplace: '',
      lat: null,
      lng: null,
    },
    preferences: {
      roommate: 'Any',
      occupation: 'Any',
      minAge: null,
      maxAge: null,
      food: '',
      smoking: '',
      alcohol: '',
      pets: '',
      cleanliness: '',
      household: '',
      workFromHome: '',
      nightShift: '',
      cooking: '',
      guests: '',
      required: [],
      sharedAccommodation: false,
    },
    costs: {
      split: 'equal',
      occupants: 2,
      rentPaise: 0,
      depositPaise: 0,
      customRentPaise: 0,
      customDepositPaise: 0,
      minBudgetPaise: 0,
      maxBudgetPaise: 0,
      maxDepositPaise: 0,
      targetMonthlyPaise: 0,
      expenses: (Object.keys(expenseLabels) as ExpenseKey[]).map((key) => ({
        key,
        mode: 'na',
        amountPaise: 0,
        estimated: false,
      })),
    },
    amenities: [],
    photos: [],
    confirmed: false,
  }
}
export const isRoomSeeker = (type: RoomType) => type === 'need_room' || type === 'rent_together'
export function restoreRoomDraft(stored: Partial<RoomData>): RoomData {
  const defaults = emptyRoomData()
  const expenses = Array.isArray(stored.costs?.expenses) ? stored.costs.expenses : []
  return {
    basic: { ...defaults.basic, ...stored.basic },
    location: { ...defaults.location, ...stored.location },
    preferences: {
      ...defaults.preferences,
      ...stored.preferences,
      required: stored.preferences?.required ?? [],
    },
    costs: {
      ...defaults.costs,
      ...stored.costs,
      expenses: defaults.costs.expenses.map(
        (row) => expenses.find((item) => item.key === row.key) ?? row,
      ),
    },
    amenities: stored.amenities ?? [],
    photos: stored.photos ?? [],
    confirmed: false,
  }
}
export const oneTimeExpense = (key: ExpenseKey) => key === 'brokerage' || key === 'otherOneTime'
export const formatPaise = (paise: number) => money(paise / 100)
export const approximateCoordinate = (n: number) => Math.round(n * 100) / 100
export function validPaise(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000_000
}
function safePaise(value: number) {
  if (!validPaise(value))
    throw new Error('Enter a nonnegative amount with up to two decimal places.')
  return value
}
export function expensePerPerson(expense: RoomExpense, occupants: number) {
  if (expense.mode === 'na' || expense.mode === 'included') return 0
  const amount = safePaise(expense.amountPaise)
  if (expense.mode !== 'shared') return amount
  if (!Number.isInteger(occupants) || occupants < 1) throw new Error('Enter at least one occupant.')
  return Math.round(amount / occupants)
}
export function calculateRoomCosts(costs: RoomCosts) {
  const occupants = costs.occupants
  if (!Number.isInteger(occupants) || occupants < 1) throw new Error('Enter at least one occupant.')
  const rentPaise =
    costs.split === 'custom'
      ? safePaise(costs.customRentPaise)
      : Math.round(safePaise(costs.rentPaise) / occupants)
  const depositPaise =
    costs.split === 'custom'
      ? safePaise(costs.customDepositPaise)
      : Math.round(safePaise(costs.depositPaise) / occupants)
  let monthlyPaise = rentPaise
  let oneTimePaise = 0
  let monthlyEstimated = false
  let oneTimeEstimated = false
  for (const row of costs.expenses) {
    const share = expensePerPerson(row, occupants)
    if (oneTimeExpense(row.key)) oneTimePaise += share
    else monthlyPaise += share
    if (
      row.mode === 'usage' ||
      ((row.mode === 'fixed' || row.mode === 'shared') && row.estimated)
    ) {
      if (oneTimeExpense(row.key)) oneTimeEstimated = true
      else monthlyEstimated = true
    }
  }
  return {
    rentPaise,
    monthlyPaise,
    depositPaise,
    oneTimePaise,
    moveInPaise: monthlyPaise + depositPaise + oneTimePaise,
    monthlyEstimated,
    oneTimeEstimated,
    estimated: monthlyEstimated || oneTimeEstimated,
  }
}
export const MAX_ROOM_PHOTOS = 10

export function validateRoomStep(data: RoomData, step: number) {
  const { basic, location, preferences, costs } = data
  if (step === 0) {
    if (!basic.type || !basic.title.trim() || !basic.description.trim())
      return 'Enter a title and description for your listing.'
    if (!basic.propertyType || !basic.bhk || !basic.roomType)
      return 'Select the accommodation, configuration and room type.'
    if (
      !Number.isInteger(basic.currentOccupants) ||
      basic.currentOccupants < 0 ||
      basic.currentOccupants > 100 ||
      [basic.vacancies, basic.roommatesRequired].some(
        (n) => !Number.isInteger(n) || n < 1 || n > 100,
      )
    )
      return 'Enter occupancy and roommate counts between 1 and 100, or 0 for current occupants.'
    if (!isRoomSeeker(basic.type) && basic.roommatesRequired > basic.vacancies)
      return 'The number of roommates required cannot exceed available places.'
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(basic.availableFrom) ||
      !Number.isFinite(Date.parse(basic.availableFrom)) ||
      new Date(basic.availableFrom).toISOString().slice(0, 10) !== basic.availableFrom
    )
      return 'Choose an available-from or move-in date.'
    if (
      !Number.isInteger(basic.durationMonths) ||
      basic.durationMonths < 1 ||
      basic.durationMonths > 120
    )
      return 'Choose a stay between 1 and 120 months.'
  }
  if (step === 1) {
    if (![location.city, location.state, location.locality].every((v) => v.trim()))
      return 'Enter a state, city and locality.'
    if (location.pin && !/^[1-9]\d{5}$/.test(location.pin))
      return 'Enter a valid six-digit Indian PIN code.'
    if ((location.lat === null) !== (location.lng === null))
      return 'Select the locality again to update its map position.'
    if (
      (location.lat !== null && (!Number.isFinite(location.lat) || Math.abs(location.lat) > 90)) ||
      (location.lng !== null && (!Number.isFinite(location.lng) || Math.abs(location.lng) > 180))
    )
      return 'Choose a valid map location.'
  }
  if (step === 2) {
    if (
      !preferences.sharedAccommodation &&
      (preferences.roommate !== 'Any' || preferences.minAge !== null || preferences.maxAge !== null)
    )
      return 'Confirm shared accommodation to specify roommate gender or adult age preferences.'
    const ages = [preferences.minAge, preferences.maxAge].filter((n): n is number => n !== null)
    if (ages.some((n) => !Number.isInteger(n) || n < 18 || n > 120))
      return 'Optional age preferences must be adult ages from 18 to 120.'
    if (
      preferences.minAge !== null &&
      preferences.maxAge !== null &&
      preferences.maxAge < preferences.minAge
    )
      return 'Maximum age must be at least the minimum age.'
  }
  if (step === 3) {
    if (isRoomSeeker(basic.type)) {
      if (
        ![
          costs.minBudgetPaise,
          costs.maxBudgetPaise,
          costs.maxDepositPaise,
          costs.targetMonthlyPaise,
        ].every(validPaise) ||
        costs.maxBudgetPaise <= 0 ||
        costs.minBudgetPaise > costs.maxBudgetPaise
      )
        return 'Enter a positive maximum rent budget, at least as high as your minimum.'
    } else {
      if (!Number.isInteger(costs.occupants) || costs.occupants < 1 || costs.occupants > 100)
        return 'Enter 1–100 occupants sharing the expenses.'
      if (!validPaise(costs.rentPaise) || !costs.rentPaise || !validPaise(costs.depositPaise))
        return 'Enter the total monthly rent and a valid security deposit.'
      if (
        costs.split === 'custom' &&
        (!validPaise(costs.customRentPaise) ||
          !costs.customRentPaise ||
          !validPaise(costs.customDepositPaise) ||
          costs.customRentPaise > costs.rentPaise ||
          costs.customDepositPaise > costs.depositPaise)
      )
        return 'Individual contributions must fit within the total rent and deposit.'
      if (costs.expenses.some((e) => !validPaise(e.amountPaise)))
        return 'Check the expense amounts and use no more than two decimal places.'
    }
  }
  if (step === 5 && !data.confirmed)
    return 'Confirm permission and accuracy before submitting this listing.'
  return ''
}
