import { z } from 'zod/v4'
import { galleryCount, maxPhotos } from './gallery'

const upload = z.templateLiteral([z.guid(), '/', z.guid(), '.', z.enum(['jpeg', 'png', 'webp'])])
export const galleryInput = z.strictObject({
  purpose: z.enum(['standard', 'split-offer']),
  paths: z.array(upload).min(2).max(maxPhotos)
    .refine(paths => new Set(paths).size === paths.length && paths.every(path => galleryCount(path) === 1)),
})
export type GalleryInput = z.infer<typeof galleryInput>
