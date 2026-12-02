/**
 * Row shapes as the database returns them, and the JSON shapes the API sends.
 * The browser never sees snake_case keys or string-encoded money.
 */

export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded'
export type InquiryStatus = 'new' | 'in_review' | 'quoted' | 'booked' | 'closed'
export type ProductKind = 'beat' | 'kit'

export interface UserRow {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'editor'
}

export interface BeatRow {
  id: string
  slug: string
  title: string
  description: string
  genre: string
  bpm: number
  musical_key: string
  duration_seconds: number | null
  price: string
  license_label: string
  preview_url: string
  cover_url: string | null
  download_path: string | null
  is_featured: boolean
  is_published: boolean
  created_at: Date | string
  updated_at: Date | string
}

export interface KitRow {
  id: string
  slug: string
  title: string
  description: string
  category: string
  price: string
  sample_count: number | null
  file_size_bytes: string | number | null
  cover_url: string | null
  download_path: string | null
  is_featured: boolean
  is_published: boolean
  created_at: Date | string
  updated_at: Date | string
}

export interface ServiceRow {
  id: string
  slug: string
  name: string
  description: string
  price_from: string | null
  price_unit: string
  turnaround_days: number | null
  features: string[]
  is_published: boolean
  sort_order: number
  created_at: Date | string
  updated_at: Date | string
}

export interface OrderRow {
  id: string
  order_number: string
  customer_name: string
  customer_email: string
  customer_message?: string | null
  subtotal?: string
  total: string
  currency: string
  status: OrderStatus
  paid_at: Date | string | null
  created_at: Date | string
  item_count?: number
}

export interface OrderItemRow {
  id: string
  order_id?: string
  product_kind: ProductKind
  product_title: string
  unit_price: string
  quantity: number
  line_total: string
  has_download?: boolean
}

export interface InquiryRow {
  id: string
  service_id: string | null
  service_name?: string | null
  name: string
  email: string
  phone: string | null
  budget: string | null
  preferred_date: string | null
  message: string
  status: InquiryStatus
  admin_notes: string | null
  created_at: Date | string
}

/** Both drivers hand back a Date; the string branch is a safety net. */
export function toIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString()
  const withT = value.includes('T') ? value : value.replace(' ', 'T')
  const hasZone = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(withT)
  const parsed = new Date(hasZone ? withT : `${withT}Z`)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString()
}

/** numeric columns arrive as strings so no precision is lost in transit. */
export function toMoney(value: string | number | null): number | null {
  if (value === null) return null
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : null
}

export const toAuthUser = (row: UserRow) => ({
  id: row.id,
  email: row.email,
  fullName: row.full_name,
  role: row.role,
})

export const toPublicBeat = (row: BeatRow) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  description: row.description,
  genre: row.genre,
  bpm: row.bpm,
  musicalKey: row.musical_key,
  durationSeconds: row.duration_seconds,
  price: toMoney(row.price) ?? 0,
  licenseLabel: row.license_label,
  previewUrl: row.preview_url,
  coverUrl: row.cover_url,
  isFeatured: row.is_featured,
  createdAt: toIso(row.created_at),
})

export const toAdminBeat = (row: BeatRow) => ({
  ...toPublicBeat(row),
  isPublished: row.is_published,
  hasDownload: row.download_path !== null,
  updatedAt: toIso(row.updated_at),
})

export const toPublicKit = (row: KitRow) => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  description: row.description,
  category: row.category,
  price: toMoney(row.price) ?? 0,
  sampleCount: row.sample_count,
  fileSizeBytes: row.file_size_bytes === null ? null : Number(row.file_size_bytes),
  coverUrl: row.cover_url,
  isFeatured: row.is_featured,
  createdAt: toIso(row.created_at),
})

export const toAdminKit = (row: KitRow) => ({
  ...toPublicKit(row),
  isPublished: row.is_published,
  hasDownload: row.download_path !== null,
  updatedAt: toIso(row.updated_at),
})

export const toPublicService = (row: ServiceRow) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  description: row.description,
  priceFrom: toMoney(row.price_from),
  priceUnit: row.price_unit,
  turnaroundDays: row.turnaround_days,
  features: row.features ?? [],
})

export const toAdminService = (row: ServiceRow) => ({
  ...toPublicService(row),
  isPublished: row.is_published,
  sortOrder: row.sort_order,
  createdAt: toIso(row.created_at),
  updatedAt: toIso(row.updated_at),
})

export const toOrder = (row: OrderRow) => ({
  id: row.id,
  orderNumber: row.order_number,
  customerName: row.customer_name,
  customerEmail: row.customer_email,
  status: row.status,
  subtotal: toMoney(row.subtotal ?? row.total) ?? 0,
  total: toMoney(row.total) ?? 0,
  currency: row.currency.trim(),
  paidAt: row.paid_at ? toIso(row.paid_at) : null,
  createdAt: toIso(row.created_at),
  itemCount: row.item_count,
})

export const toOrderItem = (row: OrderItemRow) => ({
  id: row.id,
  kind: row.product_kind,
  title: row.product_title,
  unitPrice: toMoney(row.unit_price) ?? 0,
  quantity: row.quantity,
  lineTotal: toMoney(row.line_total) ?? 0,
  hasDownload: row.has_download ?? false,
})

export const toInquiry = (row: InquiryRow) => ({
  id: row.id,
  serviceId: row.service_id,
  serviceName: row.service_name ?? null,
  name: row.name,
  email: row.email,
  phone: row.phone,
  budget: toMoney(row.budget),
  preferredDate: row.preferred_date,
  message: row.message,
  status: row.status,
  adminNotes: row.admin_notes,
  createdAt: toIso(row.created_at),
})
