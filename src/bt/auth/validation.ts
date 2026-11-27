import { z } from 'zod'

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

export const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .max(254)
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
export const identitySchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(80),
  email: emailSchema,
  phone: phoneSchema,
})
export const preferenceSchema = z.object({
  name: identitySchema.shape.name,
  city: z.string().trim().min(2, 'Choose your city.').max(80),
  state: z.string().trim().min(2, 'Enter your state.').max(80),
  interests: z
    .array(z.string())
    .min(1, 'Pick at least one shopping interest.')
    .max(12),
})
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(128, 'Use 128 characters or fewer.')
export const onboardingSchema = preferenceSchema.extend({
  phone: phoneSchema,
  locality: z.string().trim().min(2, 'Enter your locality.').max(120),
  interests: z.array(z.string()).max(12),
})
export const signupPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmation: z.string(),
    terms: z.boolean(),
  })
  .refine((v) => v.password === v.confirmation, {
    message: 'The passwords must match.',
    path: ['confirmation'],
  })
  .refine((v) => v.terms, {
    message: 'Review and accept the community terms to continue.',
    path: ['terms'],
  })
