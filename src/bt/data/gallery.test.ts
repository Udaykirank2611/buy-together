import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { galleryCount, galleryObject, listingPhotos, photoPrefix, vehicleCover } from './gallery'
import { galleryInput } from './galleryInput'
import { storeGallery } from './gallery.server'
import { isPublicImagePath } from '@/lib/media-response'

const owner = '2134093d-daeb-40ea-86b2-062a4e45c36a'
const paths = ['jpeg', 'png', 'webp'].map(ext => owner + '/' + crypto.randomUUID() + '.' + ext)
const split = galleryInput.parse({ purpose: 'split-offer', paths })
const group = galleryInput.parse({ purpose: 'standard', paths })

function backend(decisions: string[] = []) {
  const insert = vi.fn(async () => ({ error: null }))
  const data = decisions.map((decision, i) => ({ owner_id: owner, path: paths[i], decision }))
  const copy = vi.fn(async (_from: string, _to: string) => ({ error: null as Error | null }))
  const remove = vi.fn(async () => ({}))
  const client = {
    rpc: vi.fn(async () => ({ error: null })),
    from: () => ({ select: () => ({ in: async () => ({ data, error: null }) }), insert }),
    storage: { from: () => ({ copy, remove }) },
  } as unknown as SupabaseClient
  return { client, insert, copy, remove }
}

describe('ad galleries', () => {
  it('opens Supabase vehicle photos directly and keeps the selected cover first', () => {
    const images = paths.map(path => 'https://demo.supabase.co/storage/v1/object/public/vehicle-images/' + path)
    const cover = vehicleCover(images)
    expect(cover.split('#')[0]).toBe(images[0])
    expect(listingPhotos(cover)).toEqual(images)
    expect(listingPhotos(images[0] + '#photos=../a.png')).toEqual([images[0]])
  })
  it('preserves the cover URL and gates every photo when any one needs review', async () => {
    const { client, insert, copy } = backend(['approved', 'processing', 'approved'])
    const { path } = await storeGallery(client, owner, split)
    expect(isPublicImagePath('listing-images', path)).toBe(true)
    expect(galleryCount(path)).toBe(3)
    expect(insert).toHaveBeenCalledWith({ owner_id: owner, path, decision: 'processing' })
    expect(insert.mock.invocationCallOrder[0]).toBeLessThan(copy.mock.invocationCallOrder[0])
    expect(copy).toHaveBeenLastCalledWith(paths[0], path)
    for (const i of [1, 2]) {
      expect(copy).toHaveBeenCalledWith(paths[i], galleryObject(path, i))
      expect(isPublicImagePath('listing-images', galleryObject(path, i))).toBe(false)
    }
    expect(listingPhotos(photoPrefix + path)).toEqual(['', '?photo=1', '?photo=2'].map(s => photoPrefix + path + s))
    for (const i of [-1, 1.5, 3]) expect(() => galleryObject(path, i)).toThrow()
    expect(listingPhotos(photoPrefix + paths[0])).toEqual([photoPrefix + paths[0]])
    expect(listingPhotos('')).toEqual([])
    expect(galleryInput.safeParse({ ...split, paths: [paths[0], path] }).success).toBe(false)
  })
  it('handles cleared offers and group photos separately', async () => {
    const cleared = backend(paths.map(() => 'approved'))
    await storeGallery(cleared.client, owner, split)
    expect(cleared.insert).toHaveBeenCalledWith(expect.objectContaining({ decision: 'approved' }))
    const standard = backend()
    const result = await storeGallery(standard.client, owner, group)
    expect(galleryCount(result.path)).toBe(3)
    expect(standard.insert).not.toHaveBeenCalled()
  })
  it('refuses invalid, duplicate, rejected, mixed or other-account photos', async () => {
    for (const list of [[paths[0]], [paths[0], paths[0]], [paths[0], '../private.jpeg'], Array(7).fill(paths[0])]) {
      expect(galleryInput.safeParse({ purpose: 'standard', paths: list }).success).toBe(false)
    }
    for (const [rows, input] of [
      [['approved', 'rejected', 'approved'], split],
      [['approved', 'approved'], split],
      [['processing'], group],
    ] as const) {
      const { client, copy } = backend([...rows])
      await expect(storeGallery(client, owner, input)).rejects.toThrow()
      expect(copy).not.toHaveBeenCalled()
    }
    await expect(storeGallery(backend().client, crypto.randomUUID(), group)).rejects.toThrow()
  })
  it('cleans up successful copies and never exposes a partial gallery after an error', async () => {
    const { client, copy, remove } = backend()
    copy.mockResolvedValueOnce({ error: new Error('storage error') })
    await expect(storeGallery(client, owner, group)).rejects.toThrow()
    expect(copy).toHaveBeenCalledTimes(2)
    expect(remove).toHaveBeenCalledWith([copy.mock.calls[1][1]])
  })
})
