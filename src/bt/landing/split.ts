/** Distribute a bundle's total in integer paise. No buyer differs by more than one paise. */
export function exactShares(totalRupees: number, buyers: number) {
  if (
    !Number.isSafeInteger(Math.round(totalRupees * 100)) ||
    totalRupees < 0 ||
    !Number.isSafeInteger(buyers) ||
    buyers < 1
  )
    throw new Error('Enter a valid total and buyer count.')
  const minor = Math.round(totalRupees * 100),
    lower = Math.floor(minor / buyers),
    extra = minor % buyers
  return {
    lower: lower / 100,
    lowerCount: buyers - extra,
    higher: (lower + 1) / 100,
    higherCount: extra,
  }
}
