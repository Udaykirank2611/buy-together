import type { SupabaseClient } from '@supabase/supabase-js'
import { galleryCover, galleryObject } from './gallery'
import type { GalleryInput } from './galleryInput'

const failed = 'Couldn’t save the photos together. Try again.'

export async function storeGallery(admin: SupabaseClient, owner: string, { paths, purpose }: GalleryInput) {
  if (paths.some(path => !path.startsWith(owner + '/'))) throw new Error('Choose your own uploaded photos.')
  const { error: rateError } = await admin.rpc('rate_limit', {
    who: owner, op: 'listing_gallery', max_hits: 12, seconds: 600,
  })
  if (rateError) throw new Error('Upload failed. Too many attempts; try again shortly.')

  // Only the authenticated upload service writes originals to this private bucket.
  // Standard uploads are already cleared. Split photos must all have review rows.
  const { data, error } = await admin.from('offer_image_reviews')
    .select('path,owner_id,decision').in('path', paths)
  if (error || !data) throw new Error(failed)
  const split = purpose === 'split-offer'
  if ((split ? data.length !== paths.length : data.length !== 0) ||
      data.some(row => row.owner_id !== owner || !['approved', 'processing'].includes(row.decision))) {
    throw new Error('Choose photos uploaded for this type of ad.')
  }
  const cover = galleryCover(paths[0], paths.length)
  if (split) {
    // The existing offer trigger, admin decision and public image gate share this row.
    const { error } = await admin.from('offer_image_reviews').insert({
      path: cover, owner_id: owner,
      decision: data.some(row => row.decision === 'processing') ? 'processing' : 'approved',
    })
    if (error) throw new Error(failed)
  }
  const bucket = admin.storage.from('listing-images')
  const copied: string[] = []
  async function copy(index: number) {
    const target = galleryObject(cover, index)
    const { error } = await bucket.copy(paths[index], target)
    if (error) throw new Error(failed)
    copied.push(target)
  }
  try {
    // Finish the private files before making the cover available. Draft originals
    // remain intact so a failed listing submission can be retried.
    const results = await Promise.allSettled(paths.slice(1).map((_, i) => copy(i + 1)))
    if (results.some(result => result.status === 'rejected')) throw new Error(failed)
    await copy(0)
    return { path: cover }
  } catch {
    if (copied.length) await bucket.remove(copied).catch(() => {})
    // Keep the review gate in case storage committed a copy but the response was lost.
    throw new Error(failed)
  }
}
