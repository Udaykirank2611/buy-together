import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { galleryInput } from './galleryInput'

export const assembleGallery = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => galleryInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: active, error } = await context.supabase.rpc('is_active')
    if (error || active !== true) throw new Error('An active account is required to upload a photo.')
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { storeGallery } = await import('./gallery.server')
    return storeGallery(supabaseAdmin, context.userId, data)
  })
