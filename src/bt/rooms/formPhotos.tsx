import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ImagePlus, Star, X } from 'lucide-react'
import { upload, validateImageUpload } from '../data/uploads'
import { MAX_ROOM_PHOTOS } from './model'

async function preparePhoto(source: File) {
  await validateImageUpload(source)
  const sourceUrl = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = sourceUrl
    await image.decode().catch(() => {
      throw new Error('This photo could not be opened. Choose another image.')
    })
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not prepare the photo.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) =>
          result ? resolve(result) : reject(new Error('Unable to compress this photo.')),
        'image/jpeg',
        0.84,
      ),
    )
    return new File([blob], 'room-photo.jpg', { type: blob.type })
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}
export default function FormPhotos({
  photos,
  onChange,
  onBusyChange,
}: {
  photos: string[]
  onChange: (urls: string[]) => void
  onBusyChange: (busy: boolean) => void
}) {
  const input = useRef<HTMLInputElement>(null),
    active = useRef(false)
  const [dragging, setDragging] = useState(false),
    [progress, setProgress] = useState<{ done: number; total: number } | null>(null),
    [errors, setErrors] = useState<string[]>([])
  const disabled = !!progress
  async function add(files: File[]) {
    if (active.current || !files.length) return
    const remaining = MAX_ROOM_PHOTOS - photos.length
    const batch = files.slice(0, remaining)
    const issues =
      files.length > remaining
        ? ['You can add up to ' + MAX_ROOM_PHOTOS + ' photos. Extra files were skipped.']
        : []
    setErrors(issues)
    if (!batch.length) return
    active.current = true
    onBusyChange(true)
    setProgress({ done: 0, total: batch.length })
    const added = [...photos]
    try {
      for (const [index, file] of batch.entries()) {
        try {
          const photo = await preparePhoto(file)
          added.push(await upload(photo, 'listing-images'))
          onChange([...added])
        } catch (err) {
          issues.push(
            file.name +
              ' — ' +
              (err instanceof Error ? err.message : 'Upload failed. Choose the file to retry.'),
          )
          setErrors([...issues])
        }
        setProgress({ done: index + 1, total: batch.length })
      }
    } finally {
      active.current = false
      setProgress(null)
      onBusyChange(false)
    }
  }
  function move(index: number, target: number) {
    const reordered = [...photos]
    reordered.splice(target, 0, reordered.splice(index, 1)[0])
    onChange(reordered)
  }
  return (
    <section aria-label="Property photos" className="room-photos">
      <p>
        Choose up to {MAX_ROOM_PHOTOS} JPEG, PNG or WebP photos, up to 5 MB each. The cover appears
        in search results.
      </p>
      <div
        className={'room-photo-drop' + (dragging ? ' dragging' : '')}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void add([...e.dataTransfer.files])
        }}
      >
        <ImagePlus size={30} aria-hidden="true" />
        <strong>Drop property photos here</strong>
        <button
          type="button"
          className="bt-btn"
          disabled={disabled || photos.length >= MAX_ROOM_PHOTOS}
          onClick={() => input.current?.click()}
        >
          Choose photos
        </button>
        <input
          ref={input}
          hidden
          multiple
          type="file"
          aria-label="Upload property photos"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled}
          onChange={(e) => {
            const files = Array.from(e.target.files || [])
            e.target.value = ''
            void add(files)
          }}
        />
      </div>
      {progress && (
        <div role="status">
          <progress max={progress.total} value={progress.done} /> Processing photos ·{' '}
          {progress.done} of {progress.total}
        </div>
      )}
      {errors.length > 0 && (
        <ul className="room-form-error" role="alert">
          {errors.map((msg, i) => (
            <li key={i}>{msg}</li>
          ))}
        </ul>
      )}
      {photos.length > 0 && (
        <ol className="room-photo-grid">
          {photos.map((url, i) => (
            <li key={url}>
              <img src={url} alt={'Property photo ' + (i + 1)} />
              <strong>{i === 0 ? 'Cover photo' : 'Photo ' + (i + 1)}</strong>
              <div className="room-photo-buttons">
                <button
                  type="button"
                  disabled={disabled || i === 0}
                  title="Move earlier"
                  aria-label={'Move photo ' + (i + 1) + ' earlier'}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  disabled={disabled || i === photos.length - 1}
                  title="Move later"
                  aria-label={'Move photo ' + (i + 1) + ' later'}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowRight size={16} />
                </button>
                {i > 0 && (
                  <button
                    type="button"
                    disabled={disabled}
                    title="Make cover"
                    aria-label={'Make photo ' + (i + 1) + ' the cover'}
                    onClick={() => move(i, 0)}
                  >
                    <Star size={16} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  title="Remove"
                  aria-label={'Remove photo ' + (i + 1)}
                  onClick={() => onChange(photos.filter((_, idx) => idx !== i))}
                >
                  <X size={16} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
