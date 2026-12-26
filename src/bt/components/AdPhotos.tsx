import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { upload } from '../data/uploads'
import { isVehiclePhoto, maxPhotos, photoPrefix, vehicleCover } from '../data/gallery'
import { assembleGallery } from '../data/gallery.functions'
import { ReviewImage } from './ReviewImage'
import { ZoomImage } from './ZoomImage'
import './ad-photos.css'

export async function publishPhotos(images: string[], offer: boolean) {
  if (!offer && images.some(url => isVehiclePhoto(url))) return vehicleCover(images)
  if (images.length < 2 || images.every(src => src.startsWith('data:image/'))) return images[0] || ''
  const { path } = await assembleGallery({
    data: {
      purpose: offer ? 'split-offer' : 'standard',
      paths: images.map(src => src.slice(photoPrefix.length)),
    },
  })
  return photoPrefix + path
}

export function AdPhotos({
  images, change, offer, vehicle, uploading, setUploading, error, setError, disabled,
}: {
  images: string[]
  change: (images: string[]) => void
  offer: boolean
  vehicle?: boolean
  uploading: boolean
  setUploading: (value: boolean) => void
  error: string
  setError: (error: string) => void
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState('')
  const locked = uploading || disabled
  const remaining = maxPhotos - images.length
  async function choose(files: File[]) {
    if (!files.length || locked) return
    if (files.length > remaining) return setError('Select up to ' + remaining + ' more photos.')
    setError('')
    setUploading(true)
    const next = [...images]
    try {
      for (const [i, file] of files.entries()) {
        setProgress('Uploading ' + (i + 1) + ' of ' + files.length + '…')
        next.push(await upload(file, 'listing-images', offer ? 'split-offer' : vehicle ? 'vehicle' : 'standard'))
        change([...next])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t upload this photo. Try again.')
    } finally {
      setProgress('')
      setUploading(false)
    }
  }
  return (
    <section className="bt-photo-picker" aria-label="Ad photos">
      <strong>Ad photos <small>{images.length} / {maxPhotos}</small></strong>
      <p>Optional · JPEG, PNG or WebP · Up to 5 MB each</p>
      <div className="bt-photo-slots">
        {images.map((image, i) => (
          <div className="bt-photo-slot" key={image + i}>
            {offer && image.startsWith(photoPrefix)
              ? <ReviewImage image={image} alt={'Product photo ' + (i + 1)} />
              : <ZoomImage src={image} alt={'Product photo ' + (i + 1)} />}
            <button type="button" className="bt-photo-remove" disabled={locked}
              aria-label={'Remove photo ' + (i + 1)}
              onClick={() => { setError(''); change(images.filter((_, index) => i !== index)) }}>
              <X size={16} />
            </button>
            {i === 0 ? <span className="bt-photo-cover">Cover</span> :
              <button type="button" className="bt-photo-choose" disabled={locked}
                onClick={() => change([image, ...images.filter((_, index) => i !== index)])}>
                Set cover
              </button>}
          </div>
        ))}
        {!!remaining && <button type="button" className="bt-photo-add" disabled={locked} onClick={() => input.current?.click()}>
          <ImagePlus size={23} />{images.length ? 'Add more' : 'Add photos'}
        </button>}
      </div>
      <input hidden ref={input} multiple aria-label="Upload product image" type="file"
        accept="image/jpeg,image/png,image/webp" disabled={locked || !remaining}
        onChange={e => {
          const files = Array.from(e.currentTarget.files || [])
          e.currentTarget.value = ''
          void choose(files)
        }} />
      {uploading && <span role="status">{progress}</span>}
      {!!error && <div role="alert">{error} <button type="button" onClick={() => setError('')}>
        {images.length ? 'Keep uploaded photos' : 'Continue without photos'}
      </button></div>}
    </section>
  )
}
