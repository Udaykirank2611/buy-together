import { describe, expect, it } from 'vitest'
import { exactShares } from './split'
describe('checkout rounding', () => {
  it('allocates the exact offer total when a paise cannot be divided equally', () => {
    const p = exactShares(100, 3)
    expect(p).toEqual({
      lower: 33.33,
      lowerCount: 2,
      higher: 33.34,
      higherCount: 1,
    })
    expect(
      Math.round(100 * (p.lower * p.lowerCount + p.higher * p.higherCount)),
    ).toBe(10000)
  })
  it('keeps every payment equal when possible', () =>
    expect(exactShares(4995, 2).higherCount).toBe(0))
  it('rejects invalid participant counts', () =>
    expect(() => exactShares(20, 0)).toThrow())
})
