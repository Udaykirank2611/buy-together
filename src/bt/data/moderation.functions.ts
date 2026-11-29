import { createServerFn } from '@tanstack/react-start'
import { generateResponse } from '@lovable.dev/ai-gateway'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

const buckets = ['listing-images', 'avatars', 'attachments'] as const
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'] as const
const uploadInput = z.object({
  bucket: z.enum(buckets),
  contentType: z.enum(imageTypes),
  base64: z.string().max(7_200_000),
  purpose: z.enum(['standard', 'split-offer']).default('standard'),
})

type ImageType = (typeof imageTypes)[number]
type Bucket = (typeof buckets)[number]

function detectedType(bytes: Uint8Array): ImageType | null {
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.slice(start, start + length))
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return 'image/jpeg'
  if (bytes[0] === 137 && ascii(1, 3) === 'PNG') return 'image/png'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp'
  return null
}

function responseText(output: Awaited<ReturnType<typeof generateResponse>>['output']) {
  return output
    .flatMap((item) => (item.type === 'message' ? item.content : []))
    .flatMap((part) => (part.type === 'output_text' ? [part.text] : []))
    .join('')
}

export async function moderateImage(base64: string, contentType: ImageType) {
  const response = await generateResponse({
    model: 'openai/gpt-6-astra',
    input: [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: 'Moderate this marketplace upload. Block nudity or sexual content, gore, graphic violence, hate symbols or hateful text, credible threats, illegal drug promotion, and abusive or profane text in English, Hindi or Telugu. Allow ordinary products, vehicles, people, documents without sensitive data, and normal marketplace photos. If uncertain, block. Return JSON with decision exactly "allow" or "block".',
          },
          {
            type: 'input_image',
            image_url: `data:${contentType};base64,${base64}`,
            detail: 'low',
          },
        ],
      },
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'image_moderation',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            decision: { type: 'string', enum: ['allow', 'block'] },
          },
          required: ['decision'],
          additionalProperties: false,
        },
      },
    },
    max_output_tokens: 120,
  })
  const parsed: unknown = JSON.parse(responseText(response.output))
  return z.object({ decision: z.enum(['allow', 'block']) }).parse(parsed)
    .decision
}

export const approveImageUpload = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => uploadInput.parse(input))
  .handler(async ({ data, context }) => {
    const bytes = new Uint8Array(Buffer.from(data.base64, 'base64'))
    if (!bytes.length || bytes.length > 5 * 1024 * 1024)
      throw new Error('Upload failed. Choose an image under 5 MB.')
    if (detectedType(bytes) !== data.contentType)
      throw new Error('Upload failed. The image format is not valid.')

    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const admin = supabaseAdmin as unknown as SupabaseClient
    const { error: limitError } = await admin.rpc('rate_limit', {
      who: context.userId,
      op: 'image_moderation',
      max_hits: 12,
      seconds: 600,
    })
    if (limitError)
      throw new Error('Upload failed. Too many attempts; try again shortly.')

    // Split-bill images are reviewed by admins, not published by an AI verdict.
    // The private registry is created before issuing a one-use upload permit.
    if (data.purpose === 'split-offer') {
      if (data.bucket !== 'listing-images') throw new Error('Invalid image upload.')
      const path = `${context.userId}/${crypto.randomUUID()}.${data.contentType.split('/')[1]}`
      const { error: registerError } = await admin.from('offer_image_reviews').insert({ path, owner_id: context.userId })
      if (registerError) throw new Error('Upload failed. Please try again.')
      const { data: signed, error: signError } = await admin.storage.from('listing-images').createSignedUploadUrl(path)
      if (signError || !signed) throw new Error('Upload failed. Please try again.')
      return { path, token: signed.token }
    }

    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const hash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const { data: cached, error: cacheError } = await admin
      .from('moderation_files')
      .select('decision')
      .eq('sha256', hash)
      .maybeSingle()
    if (cacheError) {
      console.error('Moderation cache read failed', cacheError)
      throw new Error('Upload failed. Please try again.')
    }

    let decision = cached?.decision as string | undefined
    if (!decision) {
      try {
        decision = await moderateImage(data.base64, data.contentType)
      } catch (error) {
        console.error('Image moderation failed', error)
        throw new Error(
          'Upload failed. We could not verify this image, so it was not published.',
        )
      }
      const { error } = await admin.from('moderation_files').insert({
        sha256: hash,
        decision,
      })
      if (error) {
        console.error('Moderation cache write failed', error)
        throw new Error('Upload failed. Please try again.')
      }
    }
    if (decision !== 'allow')
      throw new Error('Upload failed. This content is not allowed on Dealationship.')

    const extension = data.contentType.split('/')[1]
    const path = `${context.userId}/${crypto.randomUUID()}.${extension}`
    const { data: signed, error } = await admin.storage
      .from(data.bucket as Bucket)
      .createSignedUploadUrl(path)
    if (error || !signed) {
      console.error('Signed upload permit failed', error)
      throw new Error('Upload failed. Please try again.')
    }
    return { path, token: signed.token }
  })
