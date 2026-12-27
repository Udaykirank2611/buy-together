// Normalize camera photos before the upload, so moderation always sees exactly
// the bytes that will be stored. Keep attachments, avatars and animations intact.
export async function compressListingPhoto(file: File): Promise<File> {
  if (file.size < 96 * 1024 || typeof createImageBitmap !== 'function') return file
  try {
    if (file.type !== 'image/jpeg') {
      // Don't flatten animated WebP or APNG files into a single frame.
      const header = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
      const tag = String.fromCharCode(...header)
      if ((tag.slice(12, 16) === 'VP8X' && (header[20] & 2)) || tag.includes('acTL')) return file
    }
    const bitmap = await createImageBitmap(file)
    try {
      const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return file
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      // WebP preserves transparency. Some browsers fall back to PNG.
      const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
      const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.84))
      if (!result || !result.size || result.size >= file.size ||
          !['image/jpeg', 'image/webp', 'image/png'].includes(result.type)) return file
      return new File([result], 'photo.' + result.type.slice(6), { type: result.type })
    } finally {
      bitmap.close()
    }
  } catch {
    // Older browsers and some encoders cannot resize all accepted formats.
    return file
  }
}
