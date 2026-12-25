export const photoPrefix = "/api/public/media/listing-images/";
export const maxPhotos = 6;

// Mirrors the website's galleryCover format. Older listings remain single images.
export function listingPhotos(image: string) {
  if (!image) return [];
  const size = image.startsWith(photoPrefix)
    ? Number(image.match(/\/ad6a11e([2-6])-[0-9a-f-]{27}\.(?:jpeg|png|webp)$/)?.[1] ?? 1)
    : 1;
  return Array.from({ length: size }, (_, i) => i ? image + "?photo=" + i : image);
}
