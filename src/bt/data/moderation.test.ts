import { describe, expect, it } from 'vitest'
import {
  assertSafePayload,
  hasUnsafeText,
  normalizeForModeration,
} from './moderation'

describe('content moderation', () => {
  it.each([
    'This is a fucking scam',
    'f u c k you',
    '$h1t happens',
    'fuuuck you',
    'bhenchod',
    'मादरचोद',
    'లంజ',
  ])('rejects blocked English, Hindi and Telugu content: %s', (value) => {
    expect(hasUnsafeText(value)).toBe(true)
  })

  it.each([
    'Hyundai Creta group in Hyderabad',
    'Scunthorpe buyers group',
    'Classic assortment of six groceries',
    'హైదరాబాద్‌లో కారు కొనుగోలు సమూహం',
    'हैदराबाद में कार खरीद समूह',
  ])('allows ordinary marketplace content: %s', (value) => {
    expect(hasUnsafeText(value)).toBe(false)
  })

  it('checks nested listing and message fields', () => {
    expect(() =>
      assertSafePayload({ title: 'Car group', nested: ['f u c k'] }),
    ).toThrow('Submission failed')
    expect(() =>
      assertSafePayload({ title: 'Car group', city: 'Hyderabad' }),
    ).not.toThrow()
  })

  it('normalizes case, punctuation and common character substitutions', () => {
    expect(normalizeForModeration('F@4K-$h1t')).toBe('faak shit')
  })
})
