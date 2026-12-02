export type ProductKind = 'beat' | 'kit'
export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded'
export type InquiryStatus = 'new' | 'in_review' | 'quoted' | 'booked' | 'closed'

export interface Beat {
  id: string
  slug: string
  title: string
  description: string
  genre: string
  bpm: number
  musicalKey: string
  durationSeconds: number | null
  price: number
  licenseLabel: string
  previewUrl: string
  coverUrl: string | null
  isFeatured: boolean
  createdAt: string
}

export interface AdminBeat extends Beat {
  isPublished: boolean
  hasDownload: boolean
  updatedAt: string
}

export interface Kit {
  id: string
  slug: string
  title: string
  description: string
  category: string
  price: number
  sampleCount: number | null
  fileSizeBytes: number | null
  coverUrl: string | null
  isFeatured: boolean
  createdAt: string
}

export interface AdminKit extends Kit {
  isPublished: boolean
  hasDownload: boolean
  updatedAt: string
}

export interface Service {
  id: string
  slug: string
  name: string
  description: string
  priceFrom: number | null
  priceUnit: string
  turnaroundDays: number | null
  features: string[]
}

export interface AdminService extends Service {
  isPublished: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface OrderItem {
  id: string
  kind: ProductKind
  title: string
  unitPrice: number
  quantity: number
  lineTotal: number
  hasDownload: boolean
}

export interface Order {
  id: string
  orderNumber: string
  customerName: string
  customerEmail: string
  status: OrderStatus
  subtotal: number
  total: number
  currency: string
  paidAt: string | null
  createdAt: string
  itemCount?: number
  items?: OrderItem[]
}

export interface Inquiry {
  id: string
  serviceId: string | null
  serviceName: string | null
  name: string
  email: string
  phone: string | null
  budget: number | null
  preferredDate: string | null
  message: string
  status: InquiryStatus
  adminNotes: string | null
  createdAt: string
}

export interface AdminUser {
  id: string
  email: string
  fullName: string
  role: 'admin' | 'editor'
}

export interface AdminStats {
  counts: {
    beats: number
    kits: number
    services: number
    orders: number
    pendingOrders: number
    revenue: number
    newInquiries: number
  }
  recentOrders: Order[]
  recentInquiries: Inquiry[]
}
