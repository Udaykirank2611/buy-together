import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import RoomForm from './form'
import * as service from './api'
import FormPhotos from './formPhotos'
import FormLocation from './formLocation'
import { emptyRoomData, propertyTypes, roomAmenities } from './model'

vi.mock('../router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}))
vi.mock('../data/store', () => ({ useMarket: () => ({ user: { id: 'owner', name: 'Poster' } }) }))
vi.mock('../auth/Auth', () => ({
  RequireAuth: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('./api', () => ({ roomCatalog: vi.fn(), roomGet: vi.fn(), roomAction: vi.fn() }))
vi.mock('../data/uploads', () => ({
  upload: vi.fn(),
  validateImageUpload: vi
    .fn()
    .mockRejectedValue(new Error('Upload failed. Choose a JPEG, PNG or WebP image.')),
}))
vi.mock('../services/geocoding', () => ({ lookupPublicArea: vi.fn() }))
vi.mock('./RoomPresentation', () => ({
  RoomPreview: ({ data }: { data: ReturnType<typeof emptyRoomData> }) => (
    <article>{data.basic.title}</article>
  ),
}))
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
afterEach(cleanup)
beforeEach(() => {
  vi.mocked(service.roomCatalog).mockResolvedValue({
    categories: propertyTypes,
    amenities: roomAmenities,
  })
  vi.mocked(service.roomGet).mockReset()
  vi.mocked(service.roomAction).mockReset().mockResolvedValue('listing-1')
})
describe('Room posting flow', () => {
  it('submits all six steps only after showing the preview and obtaining confirmation', async () => {
    render(<RoomForm />)
    await screen.findByText('What are you looking for?')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /I have a room/ }))
    fill('Listing title', 'Available near HITEC City')
    fill(/Detailed description/, 'One place is open in our shared apartment.')
    fill('Available from', '2027-04-01')
    click('Continue')
    fill('State', 'Telangana')
    fill('City', 'Hyderabad')
    fill('Locality', 'Madhapur')
    click('Continue')
    fireEvent.click(screen.getByText(/This requirement is for shared living space/))
    fill('Preferred roommate', 'Female')
    click('Continue')
    fill('Total property rent per month (₹)', '18000')
    fill('Total security deposit (₹)', '36000')
    fill('People sharing household costs', '3')
    expect(screen.getByLabelText('Cost per person')).toHaveTextContent('₹6,000')
    click('Continue')
    fireEvent.click(screen.getByText('Wi-Fi'))
    click('Continue')
    click('Preview listing')
    expect(screen.getByRole('article')).toHaveTextContent('Available near HITEC City')
    expect(service.roomAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText(/I confirm the information is accurate/))
    click('Submit for review')
    expect(await screen.findByRole('heading', { name: 'Submitted for review' })).toBeInTheDocument()
    expect(service.roomAction).toHaveBeenCalledWith('save_listing', {
      intent: 'publish',
      data: expect.objectContaining({
        confirmed: true,
        amenities: ['Wi-Fi'],
        preferences: expect.objectContaining({ roommate: 'Female' }),
        costs: expect.objectContaining({ rentPaise: 1800000 }),
      }),
    })
  })
  it('allows a partial draft, and shows the actual save error for retry', async () => {
    vi.mocked(service.roomAction).mockRejectedValueOnce(new Error('Temporary network failure'))
    render(<RoomForm />)
    fireEvent.click(await screen.findByRole('button', { name: /I need a room/ }))
    click('Save draft')
    expect(await screen.findByRole('alert')).toHaveTextContent('Temporary network failure')
    click('Save draft')
    await screen.findByText('Draft saved')
    expect(service.roomAction).toHaveBeenCalledWith('save_listing', {
      intent: 'draft',
      data: expect.objectContaining({
        confirmed: false,
        basic: expect.objectContaining({ type: 'need_room' }),
      }),
    })
  })
  it('refuses to show the editor for another user’s listing', async () => {
    vi.mocked(service.roomGet).mockResolvedValue({
      owner_id: 'other',
      data: emptyRoomData(),
    } as service.RoomListing)
    render(<RoomForm listingId="listing-1" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable for editing')
    expect(screen.queryByText('Save draft')).toBeNull()
  })
  it('reports failed image validation and unlocks the form', async () => {
    const edit = vi.fn(),
      busy = vi.fn()
    render(<FormPhotos photos={[]} onChange={edit} onBusyChange={busy} />)
    fireEvent.change(screen.getByLabelText('Upload property photos'), {
      target: { files: [new File(['bad'], 'bad.svg', { type: 'image/svg+xml' })] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('bad.svg')
    expect(edit).not.toHaveBeenCalled()
    await waitFor(() => expect(busy).toHaveBeenLastCalledWith(false))
  })
  it('keeps manual location entry available when device permission is denied', () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_success: unknown, error: () => void) => error() },
    })
    render(<FormLocation location={emptyRoomData().location} onChange={vi.fn()} />)
    click('Use current location')
    expect(screen.getByRole('status')).toHaveTextContent('Enter the city and locality')
    expect(screen.getByLabelText('Locality')).toBeEnabled()
    Reflect.deleteProperty(navigator, 'geolocation')
  })
})
