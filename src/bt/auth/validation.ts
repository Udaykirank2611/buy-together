import { z } from 'zod'
import { isVehicleCategory } from '../data/groupCategories'

export const cityStates: Record<string, string> = {
  Hyderabad: 'Telangana',
  Bengaluru: 'Karnataka',
  Chennai: 'Tamil Nadu',
  Pune: 'Maharashtra',
  Mumbai: 'Maharashtra',
  Delhi: 'Delhi',
}
export const interestOptions = [
  'Cars',
  'Bikes and Scooters',
  'Electronics',
  'Fashion',
  'Groceries',
  'Home Appliances',
  'Furniture',
  'Beauty',
  'Fitness',
  'Home Improvement',
  'Building Materials',
  'Other',
]

export function safeNext(value: string | null) {
  if (
    !value ||
    !/^\/(dashboard|admin|contact|rooms|travel)(?:[/?#]|$)/.test(value) ||
    /[\\\r\n]/.test(value)
  )
    return '/dashboard'
  const normalized = new URL(value, 'https://buytogether.invalid')
  if (
    !/^\/(dashboard|admin|contact|rooms|travel)(?:\/|$)/.test(normalized.pathname) ||
    normalized.pathname.startsWith('//')
  )
    return '/dashboard'
  return value
}

export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(
    z
      .string()
      .regex(
        /^\+[1-9]\d{7,14}$/,
        'Include your country code, for example +91 98765 43210.',
      ),
  )
export function interestsRequirePhone(interests: readonly string[]) {
  return interests.some(isVehicleCategory)
}

const contactFields = {
  interests: z.array(z.string()).max(12),
  phone: z.string().trim().default('').transform((value) => {
    const digits = value.replace(/[\s()-]/g, '')
    return /^\d{10}$/.test(digits) ? '+91' + digits : digits || value
  }).refine((value) => value === '' || phoneSchema.safeParse(value).success, {
    message: 'Enter a 10-digit Indian phone number or include your country code.',
  }),
}

function hasRequiredPhone({ interests, phone }: { interests: string[]; phone: string }) {
  return !interestsRequirePhone(interests) || Boolean(phone)
}
const requiredPhoneError = {
  message: 'Add a mobile number to select cars, bikes or scooters as an interest.',
  path: ['phone'],
}

export const profileContactSchema = z.object(contactFields).refine(hasRequiredPhone, requiredPhoneError)
export const onboardingSchema = z.object({
  ...contactFields,
  name: z.string().trim().min(2, 'Enter your full name.').max(80),
  city: z.string().trim().min(2, 'Choose your city.').max(80),
  state: z.string().trim().min(2, 'Enter your state.').max(80),
  locality: z.string().trim().min(2, 'Enter your locality.').max(120),
}).refine(hasRequiredPhone, requiredPhoneError)
