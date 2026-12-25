import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { AdPhotos, publishPhotos } from './AdPhotos'
import { photoPrefix } from '../data/gallery'

const upload = vi.hoisted(() => vi.fn())
const assemble = vi.hoisted(() => vi.fn())
vi.mock('../data/uploads', () => ({ upload }))
vi.mock('../data/gallery.functions', () => ({ assembleGallery: assemble }))
vi.mock('./ReviewImage', () => ({ ReviewImage: () => null }))

function Product() {
  const [photos, setPhotos] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <AdPhotos offer={false} images={photos} change={setPhotos} uploading={busy}
    setUploading={setBusy} error={error} setError={setError} />
}

it('accepts multiple photos, changes the cover and removes a photo before posting', async () => {
  const paths = ['first.jpeg', 'second.png', 'third.webp'].map(file => crypto.randomUUID() + '/' + file)
  const images = paths.map(path => photoPrefix + path)
  for (const image of images) upload.mockResolvedValueOnce(image)
  render(<Product />)
  const picker = screen.getByLabelText('Upload product image')
  expect(picker).toHaveAttribute('multiple')
  fireEvent.change(picker, { target: { files: paths.map(path => new File(['bytes'], path)) } })
  await screen.findByLabelText('Remove photo 3')
  fireEvent.click(screen.getAllByText('Set cover')[1])
  expect(screen.getByAltText('Product photo 1')).toHaveAttribute('src', images[2])
  fireEvent.click(screen.getByLabelText('Remove photo 2'))
  await waitFor(() => expect(screen.getByText('2 / 6')).toBeVisible())
  const ordered = screen.getAllByAltText(/Product photo/).map(el => el.getAttribute('src')!)
  expect(ordered).toEqual([images[2], images[1]])
  assemble.mockResolvedValueOnce({ path: 'gallery.jpeg' })
  expect(await publishPhotos(ordered, false)).toBe(photoPrefix + 'gallery.jpeg')
  expect(assemble).toHaveBeenCalledWith({ data: { paths: [paths[2], paths[1]], purpose: 'standard' } })
  expect(await publishPhotos([images[0]], true)).toBe(images[0])
  expect(assemble).toHaveBeenCalledTimes(1)
})
