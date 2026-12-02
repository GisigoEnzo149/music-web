// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { AdminStats, AdminUser, Beat, Inquiry, Kit, Order, OrderItem, Service } from '../src/types'

/**
 * Browser smoke tests: the real React app is rendered against a stand-in for
 * the API, so a broken page or a wrong request shows up here.
 */

const BEATS: Beat[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'skyline-run',
    title: 'Skyline Run',
    description: 'Dark trap beat with a wide 808.',
    genre: 'Trap',
    bpm: 140,
    musicalKey: 'C minor',
    durationSeconds: 150,
    price: 29.99,
    licenseLabel: 'Non-exclusive lease',
    previewUrl: '/uploads/audio/skyline-run.wav',
    coverUrl: null,
    isFeatured: true,
    createdAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    slug: 'golden-hour',
    title: 'Golden Hour',
    description: 'Warm afrobeats groove.',
    genre: 'Afrobeats',
    bpm: 105,
    musicalKey: 'A minor',
    durationSeconds: 168,
    price: 24.99,
    licenseLabel: 'Non-exclusive lease',
    previewUrl: '/uploads/audio/golden-hour.wav',
    coverUrl: null,
    isFeatured: false,
    createdAt: '2026-11-30T10:00:00.000Z',
  },
]

const KITS: Kit[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    slug: 'sky-drums-vol-1',
    title: 'Sky Drums Vol. 1',
    description: 'Punchy drums recorded through tape.',
    category: 'Drum Kit',
    price: 19.99,
    sampleCount: 120,
    fileSizeBytes: 54 * 1024 * 1024,
    coverUrl: null,
    isFeatured: true,
    createdAt: '2026-11-29T10:00:00.000Z',
  },
]

const SERVICES: Service[] = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    slug: 'mixing-and-mastering',
    name: 'Mixing & Mastering',
    description: 'A full mix and master for one track.',
    priceFrom: 149,
    priceUnit: 'per track',
    turnaroundDays: 3,
    features: ['Full stereo mix', 'Two revisions'],
  },
]

const ADMIN: AdminUser = {
  id: '99999999-9999-4999-8999-999999999999',
  email: 'admin@example.com',
  fullName: 'Sky Admin',
  role: 'admin',
}

const ORDER: Order = {
  id: '55555555-5555-4555-8555-555555555555',
  orderNumber: 'SKY-20261201-ABCDEF',
  customerName: 'Ada Lovelace',
  customerEmail: 'ada@example.com',
  status: 'pending',
  subtotal: 29.99,
  total: 29.99,
  currency: 'USD',
  paidAt: null,
  createdAt: '2026-12-01T12:00:00.000Z',
}

const ORDER_ITEMS: OrderItem[] = [
  {
    id: '66666666-6666-4666-8666-666666666666',
    kind: 'beat',
    title: 'Skyline Run',
    unitPrice: 29.99,
    quantity: 1,
    lineTotal: 29.99,
    hasDownload: true,
  },
]

const INQUIRY: Inquiry = {
  id: '77777777-7777-4777-8777-777777777777',
  serviceId: SERVICES[0].id,
  serviceName: SERVICES[0].name,
  name: 'Grace Hopper',
  email: 'grace@example.com',
  phone: null,
  budget: 300,
  preferredDate: null,
  message: 'I need three songs mixed before the end of the month.',
  status: 'new',
  adminNotes: null,
  createdAt: '2026-12-01T09:00:00.000Z',
}

const STATS: AdminStats = {
  counts: { beats: 2, kits: 1, services: 1, orders: 1, pendingOrders: 1, revenue: 1234, newInquiries: 1 },
  recentOrders: [ORDER],
  recentInquiries: [INQUIRY],
}

interface Recorded {
  method: string
  path: string
  body: unknown
}

const requests: Recorded[] = []
let signedIn: AdminUser | null = null
let needsSetup = true
let orderStatus: Order['status'] = 'pending'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Answers the requests the app makes. Anything unlisted fails loudly with a 404. */
function handle(method: string, url: URL, body: unknown): Response {
  const path = url.pathname

  if (method === 'GET' && path === '/api/auth/me') return json({ user: signedIn })
  if (method === 'GET' && path === '/api/auth/setup-status') return json({ needsSetup })
  if (method === 'POST' && path === '/api/auth/setup') {
    signedIn = ADMIN
    needsSetup = false
    return json({ user: ADMIN }, 201)
  }
  if (method === 'POST' && path === '/api/auth/login') {
    signedIn = ADMIN
    return json({ user: ADMIN })
  }
  if (method === 'POST' && path === '/api/auth/logout') {
    signedIn = null
    return new Response(null, { status: 204 })
  }

  if (method === 'GET' && path === '/api/beats/genres') return json([...new Set(BEATS.map((beat) => beat.genre))])
  if (method === 'GET' && path === '/api/beats') {
    const search = (url.searchParams.get('search') ?? '').toLowerCase()
    return json(BEATS.filter((beat) => !search || beat.title.toLowerCase().includes(search)))
  }
  if (method === 'GET' && path === '/api/kits') return json(KITS)
  if (method === 'GET' && path === '/api/services') return json(SERVICES)

  if (method === 'POST' && path === '/api/inquiries') return json({ id: INQUIRY.id, status: 'new' }, 201)
  if (method === 'POST' && path === '/api/orders') {
    return json(
      { orderNumber: ORDER.orderNumber, status: 'pending', total: ORDER.total, currency: 'USD', createdAt: ORDER.createdAt },
      201,
    )
  }
  if (method === 'POST' && path === '/api/orders/lookup') {
    return json({ order: { ...ORDER, status: orderStatus }, items: ORDER_ITEMS })
  }
  if (method === 'POST' && path.endsWith('/download')) {
    return new Response('audio-bytes', { headers: { 'Content-Disposition': 'attachment; filename="skyline-run.wav"' } })
  }

  if (method === 'GET' && path === '/api/admin/stats') return json(STATS)
  if (method === 'GET' && path === '/api/admin/beats') {
    return json(BEATS.map((beat) => ({ ...beat, isPublished: true, hasDownload: true, updatedAt: beat.createdAt })))
  }
  if (method === 'GET' && path === '/api/admin/orders') return json([{ ...ORDER, status: orderStatus, items: ORDER_ITEMS }])
  if (method === 'PATCH' && path === `/api/admin/orders/${ORDER.id}`) {
    orderStatus = (body as { status: Order['status'] }).status
    return json({ ...ORDER, status: orderStatus })
  }
  if (method === 'GET' && path === '/api/admin/inquiries') return json([INQUIRY])

  return json({ error: { code: 'not_found', message: `No mock for ${method} ${path}` } }, 404)
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

beforeAll(() => {
  // jsdom has no audio playback and no media queries.
  for (const method of ['play', 'pause', 'load'] as const) {
    Object.defineProperty(HTMLMediaElement.prototype, method, {
      configurable: true,
      value: method === 'play' ? () => Promise.resolve() : () => undefined,
    })
  }
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    })
  }
})

beforeEach(() => {
  requests.length = 0
  signedIn = null
  needsSetup = true
  orderStatus = 'pending'
  localStorage.clear()

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), 'http://localhost')
      const method = (init.method ?? 'GET').toUpperCase()
      let body: unknown = null
      if (typeof init.body === 'string') {
        try {
          body = JSON.parse(init.body)
        } catch {
          body = init.body
        }
      }
      requests.push({ method, path: url.pathname + url.search, body })
      return handle(method, url, body)
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('storefront', () => {
  it('shows the hero, featured beats, kits and services on the home page', async () => {
    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: /sound is my language/i })).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: 'Skyline Run' })).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: 'Sky Drums Vol. 1' })).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 3, name: 'Mixing & Mastering' })).toBeTruthy()
    expect(requests.some((request) => request.path.startsWith('/api/beats?featured=true'))).toBe(true)
  })

  it('filters the beat list by search', async () => {
    renderApp('/beats')

    await screen.findByRole('heading', { level: 3, name: 'Skyline Run' })
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'golden' } })

    expect(await screen.findByRole('heading', { level: 3, name: 'Golden Hour' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: 'Skyline Run' })).toBeNull())
    expect(requests.some((request) => request.path.includes('search=golden'))).toBe(true)
  })

  it('adds a beat to the cart, places the order and reopens it', async () => {
    renderApp('/beats')

    const card = (await screen.findByRole('heading', { level: 3, name: 'Skyline Run' })).closest('article')
    expect(card).not.toBeNull()
    fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /add/i }))

    fireEvent.click(screen.getByLabelText('Cart with 1 item'))
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Ada Lovelace' } })
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'ada@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /place order/i }))

    expect(await screen.findByRole('heading', { name: ORDER.orderNumber })).toBeTruthy()
    expect(await screen.findByText(/payment is pending/i)).toBeTruthy()

    const placed = requests.find((request) => request.method === 'POST' && request.path === '/api/orders')
    expect(placed?.body).toMatchObject({
      customerName: 'Ada Lovelace',
      customerEmail: 'ada@example.com',
      items: [{ kind: 'beat', id: BEATS[0].id }],
    })
    // The cart is emptied after checkout.
    expect(screen.getByLabelText('Cart with 0 items')).toBeTruthy()
  })

  it('downloads a file once the order is paid', async () => {
    orderStatus = 'paid'
    localStorage.setItem('asap_sky_orders', JSON.stringify({ [ORDER.orderNumber]: 'ada@example.com' }))
    const createObjectURL = vi.fn(() => 'blob:mock')
    const revokeObjectURL = vi.fn()
    const click = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click)

    renderApp(`/orders/${ORDER.orderNumber}`)

    expect(await screen.findByText(/payment confirmed/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /download/i }))

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(
      requests.some(
        (request) => request.method === 'POST' && request.path === `/api/orders/${ORDER.orderNumber}/items/${ORDER_ITEMS[0].id}/download`,
      ),
    ).toBe(true)
  })

  it('sends a quote request from the services page', async () => {
    renderApp('/services')

    await screen.findByRole('heading', { level: 3, name: 'Mixing & Mastering' })
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Grace Hopper' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'grace@example.com' } })
    fireEvent.change(screen.getByLabelText('Project details'), { target: { value: 'Three songs to mix.' } })
    fireEvent.click(screen.getByRole('button', { name: /send request/i }))

    expect(await screen.findByText(/your request has been sent/i)).toBeTruthy()
    const sent = requests.find((request) => request.method === 'POST' && request.path === '/api/inquiries')
    expect(sent?.body).toMatchObject({ name: 'Grace Hopper', email: 'grace@example.com', message: 'Three songs to mix.' })
  })
})

describe('admin area', () => {
  it('offers first-run setup, then opens the dashboard', async () => {
    renderApp('/admin')

    expect(await screen.findByRole('heading', { name: /create your admin account/i })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Sky Admin' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Str0ng-Passphrase!42' } })
    fireEvent.change(screen.getByLabelText('Repeat password'), { target: { value: 'Str0ng-Passphrase!42' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy()
    expect(await screen.findByText('$1,234.00')).toBeTruthy()
    expect(requests.some((request) => request.method === 'POST' && request.path === '/api/auth/setup')).toBe(true)
  })

  it('rejects a short password before calling the API', async () => {
    renderApp('/admin/login')

    await screen.findByRole('heading', { name: /create your admin account/i })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/use at least 10 characters/i)).toBeTruthy()
    expect(requests.some((request) => request.path === '/api/auth/setup')).toBe(false)
  })

  it('asks an existing admin to sign in', async () => {
    needsSetup = false
    renderApp('/admin')

    expect(await screen.findByRole('heading', { name: /sign in/i })).toBeTruthy()
    expect(screen.queryByLabelText('Repeat password')).toBeNull()
  })

  it('lists beats and opens the new-beat form', async () => {
    signedIn = ADMIN
    needsSetup = false
    renderApp('/admin/beats')

    expect(await screen.findByText('/skyline-run')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /new beat/i }))

    const dialog = await screen.findByRole('dialog', { name: 'New beat' })
    expect(within(dialog).getByLabelText('Title')).toBeTruthy()
    expect(within(dialog).getByLabelText('Price (USD)')).toBeTruthy()
  })

  it('marks an order as paid', async () => {
    signedIn = ADMIN
    needsSetup = false
    renderApp('/admin/orders')

    expect(await screen.findByText(ORDER.orderNumber)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(`Status for ${ORDER.orderNumber}`), { target: { value: 'paid' } })

    await waitFor(() => expect(orderStatus).toBe('paid'))
    const saved = requests.find((request) => request.method === 'PATCH' && request.path === `/api/admin/orders/${ORDER.id}`)
    expect(saved?.body).toEqual({ status: 'paid' })
  })
})
