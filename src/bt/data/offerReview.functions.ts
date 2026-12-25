import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { canPreviewReviewImage } from './offerReview'
import { galleryObject } from './gallery'

export const reviewImagePreview = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpeg|png|webp)$/i),
    index: z.number().int().nonnegative().optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    // RLS allows only the active poster or an active admin to read this row.
    const { data: review, error } = await context.supabase.from('offer_image_reviews').select('path,owner_id').eq('path', data.path).maybeSingle()
    if (error || !review) throw new Error('Image preview unavailable.')
    const { data: adminAccess } = await context.supabase.rpc('is_admin')
    if (!canPreviewReviewImage(review.owner_id, context.userId, true, adminAccess === true)) throw new Error('Image preview unavailable.')
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const object = galleryObject(data.path, data.index ?? 0)
    const { data: signed, error: signError } = await supabaseAdmin.storage.from('listing-images').createSignedUrl(object, 120)
    if (signError || !signed) throw new Error('Image preview unavailable.')
    return signed.signedUrl
  })
