import { afterEach, expect, it, vi } from 'vitest'
import { compressListingPhoto } from './compressListingPhoto'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const original = new File([new Uint8Array(200_000)], 'bike.jpeg', { type: 'image/jpeg' })

function mockCameraPhoto(size: number) {
  const drawImage = vi.fn()
  const bitmap = { width: 4032, height: 3024, close: vi.fn() }
  vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) =>
    callback(new Blob([new Uint8Array(size)], { type })))
  return { drawImage, bitmap }
}

it('keeps aspect ratio, limits the longest side and releases the bitmap', async () => {
  const { bitmap, drawImage } = mockCameraPhoto(50_000)
  const result = await compressListingPhoto(original)
  expect(result.size).toBe(50_000)
  expect(result.type).toBe('image/jpeg')
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 1920, 1440)
  expect(bitmap.close).toHaveBeenCalledOnce()
})

it('falls back to the original on larger encodes and unsupported devices', async () => {
  const { bitmap } = mockCameraPhoto(230_000)
  expect(await compressListingPhoto(original)).toBe(original)
  expect(bitmap.close).toHaveBeenCalledOnce()
  vi.stubGlobal('createImageBitmap', undefined)
  expect(await compressListingPhoto(original)).toBe(original)
})

it('skips small and animated images without decoding', async () => {
  const decode = vi.fn()
  vi.stubGlobal('createImageBitmap', decode)
  const animated = new File([new Uint8Array(150_000)], 'animated.webp', { type: 'image/webp' })
  const header = new Uint8Array(32)
  header.set([86, 80, 56, 88], 12)
  header[20] = 2
  Object.defineProperty(animated, 'slice', { value: () => ({ arrayBuffer: async () => header.buffer }) })
  expect(await compressListingPhoto(animated)).toBe(animated)
  const small = new File(['image'], 'tiny.jpeg', { type: 'image/jpeg' })
  expect(await compressListingPhoto(small)).toBe(small)
  expect(decode).not.toHaveBeenCalled()
})
