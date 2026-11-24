import { createFileRoute } from '@tanstack/react-router'

const publicImageBuckets = new Set(['listing-images', 'avatars'])
const approvedPath = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpeg|png|webp)$/i

export const Route = createFileRoute('/api/public/media/$bucket/$')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const path = params._splat || ''
        if (!publicImageBuckets.has(params.bucket) || !approvedPath.test(path))
          return new Response('Image not found.', { status: 404 })

        // These two buckets contain only public-intended, pre-moderated images.
        // Private message attachments are deliberately not available here.
        const { supabaseAdmin } = await import(
          '@/integrations/supabase/client.server'
        )
        const { data, error } = await supabaseAdmin.storage
          .from(params.bucket)
          .download(path)
        if (error || !data || !data.type.startsWith('image/'))
          return new Response('Image not found.', { status: 404 })
        return new Response(data, {
          headers: {
            'Content-Type': data.type,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      },
    },
  },
})
