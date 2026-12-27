import { client, isDemo, snapshot } from './store'
import { approveImageUpload } from './moderation.functions'
import { isVehiclePhoto } from './gallery'
import { compressListingPhoto } from './compressListingPhoto'

export type Bucket = 'listing-images' | 'avatars' | 'attachments'
const imageMime = new Set(['image/png', 'image/jpeg', 'image/webp'])

export async function validateImageUpload(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error('Upload failed. Choose an image under 5 MB.')
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const txt = (i: number, len: number) =>
    String.fromCharCode(...b.slice(i, i + len))
  let type = ''
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) type = 'image/jpeg'
  if (txt(1, 3) === 'PNG' && b[0] === 137) type = 'image/png'
  if (txt(0, 4) === 'RIFF' && txt(8, 4) === 'WEBP') type = 'image/webp'
  if (!type || type !== file.type || !imageMime.has(type))
    throw new Error('Upload failed. Choose a JPEG, PNG or WebP image.')
  return type
}

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64 = result.split(',')[1]
      if (base64) resolve(base64)
      else reject(new Error('Upload failed. Please choose the image again.'))
    }
    reader.onerror = () => reject(new Error('Upload failed. Please try again.'))
    reader.readAsDataURL(file)
  })
}

async function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('buytogether-files', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function upload(file: File, bucket: Bucket = 'listing-images', purpose: 'standard' | 'split-offer' | 'vehicle' = 'standard') {
  const user = snapshot().user
  if (!user?.id) throw new Error('Sign in to upload.')
  const type = await validateImageUpload(file)
  if (client) {
    const prepared = bucket === 'listing-images' ? await compressListingPhoto(file) : file
    const base64 = await toBase64(prepared)
    if (purpose === 'vehicle') {
      const { data, error } = await client.functions.invoke('vehicle-photo', {
        body: { base64 },
      })
      if (error || !data?.url || !isVehiclePhoto(data.url, user.id)) {
        throw new Error('Could not upload the vehicle photo. Check your administrator access and try again.')
      }
      return data.url as string
    }
    const { path } = await approveImageUpload({
      data: { bucket, purpose, contentType: prepared.type as 'image/jpeg' | 'image/png' | 'image/webp', base64 },
    })
    return bucket === 'attachments'
      ? path
      : `/api/public/media/${bucket}/${path}`
  }
  if (!isDemo) throw new Error('Complete the backend configuration.')
  const path = user.id + '/' + crypto.randomUUID() + '.' + type.split('/')[1]
  if (bucket === 'attachments') {
    const d = await db()
    await new Promise<void>((resolve, reject) => {
      const t = d.transaction('files', 'readwrite')
      t.objectStore('files').put(file, path)
      t.oncomplete = () => resolve()
      t.onerror = () => reject(t.error)
    })
    d.close()
    return path
  }
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 720 / Math.max(bmp.width, bmp.height)),
    canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Image preview unavailable.')
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/webp', 0.72)
}

export async function attachmentUrl(path: string) {
  if (!snapshot().user) throw new Error('Sign in to open the attachment.')
  if (client) {
    const { data, error } = await client.storage
      .from('attachments')
      .createSignedUrl(path, 120)
    if (error) throw error
    return data.signedUrl
  }
  if (!isDemo || !snapshot().messages.some((m) => m.attachment === path))
    throw new Error('Attachment unavailable.')
  const d = await db()
  const file = await new Promise<Blob>((resolve, reject) => {
    const r = d.transaction('files').objectStore('files').get(path)
    r.onsuccess = () =>
      r.result
        ? resolve(r.result)
        : reject(new Error('Attachment unavailable.'))
    r.onerror = () => reject(r.error)
  })
  d.close()
  return URL.createObjectURL(file)
}
