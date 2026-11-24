export const unsafeContentMessage =
  'Submission failed. Remove abusive, sexual, hateful or harmful content and try again.'

// Keep this deterministic screen cheap: it runs only when content is submitted,
// never when another shopper views a listing or message.
const blockedTerms = [
  'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'cunt', 'dick', 'cock',
  'porn', 'nude', 'nudes', 'naked', 'rape', 'xxx', 'nigger', 'nigga',
  'faggot', 'madarchod', 'bhenchod', 'behenchod', 'chutiya', 'chutia',
  'gandu', 'randi', 'lavada', 'lauda', 'loda', 'puku', 'sulli', 'denga',
  'lanja', 'मादरचोद', 'बहनचोद', 'चुतिया', 'रंडी', 'गांडू',
  'లావడా', 'పుకు', 'సుల్లి', 'దెంగు', 'లంజ',
]

export function normalizeForModeration(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[$5]/g, 's')
    .replace(/0/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[|]/g, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const termPatterns = blockedTerms.map((term) => {
  const normalized = normalizeForModeration(term)
  const spaced = Array.from(normalized).map(escapeRegex).join('[ ]*')
  return new RegExp(`(?:^| )${spaced}(?: |$)`, 'u')
})

export function hasUnsafeText(value: string) {
  const normalized = normalizeForModeration(value)
  // Check both forms so ordinary words with repeated letters keep their meaning,
  // while simple attempts to stretch a blocked word are still caught.
  const squeezed = normalized.replace(/(.)\1+/gu, '$1')
  return termPatterns.some(
    (pattern) => pattern.test(normalized) || pattern.test(squeezed),
  )
}

export function assertSafeText(value: string) {
  if (hasUnsafeText(value)) throw new Error(unsafeContentMessage)
}

export function assertSafePayload(value: unknown): void {
  if (typeof value === 'string') {
    assertSafeText(value)
    return
  }
  if (Array.isArray(value)) {
    value.forEach(assertSafePayload)
    return
  }
  if (value && typeof value === 'object') {
    Object.values(value).forEach(assertSafePayload)
  }
}
