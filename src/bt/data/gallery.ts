// Keep web and Expo on the same public vehicle gallery format.
import { listingPhotos as publicPhotos } from '../../../expo/market/gallery'
export { isVehiclePhoto, vehicleCover } from '../../../expo/market/gallery'

export const photoPrefix = '/api/public/media/listing-images/'
export const maxPhotos = 6

// Existing listing rows and old clients require one UUID cover path. The reserved
// eight-digit prefix identifies the gallery and its size. The rest stays random.
export function galleryCount(path: string) {
  return Number(path.match(/\/ad6a11e([2-6])-[0-9a-f-]{27}\.(?:jpeg|png|webp)$/)?.[1] ?? 1)
}

export function galleryCover(first: string, size: number) {
  if (!Number.isInteger(size) || size < 2 || size > maxPhotos) throw new Error('Invalid photo count.')
  const [owner, filename] = first.split('/')
  return owner + '/ad6a11e' + size + crypto.randomUUID().slice(8) + filename.slice(filename.lastIndexOf('.'))
}

// Secondary files are deliberately outside the public media path format.
// The caller must always authorize the cover before accessing a secondary file.
export function galleryObject(cover: string, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= galleryCount(cover)) throw new Error('Invalid photo number.')
  if (!index) return cover
  const [owner, filename] = cover.split('/')
  return owner + '/galleries/' + filename + '/' + index
}

export function listingPhotos(image: string) {
  if (!image) return []
  if (!image.startsWith(photoPrefix)) return publicPhotos(image)
  return Array.from({ length: galleryCount(image) }, (_, i) => i ? image + '?photo=' + i : image)
}
