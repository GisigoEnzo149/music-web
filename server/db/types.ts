/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * One TypeScript type per table, matching the columns in
 * db/migrations/0001_init.sql. The API handlers use these types, so a typo in
 * a column name is caught by `npm run typecheck` instead of at runtime.
 *
 * Timestamps arrive as ISO strings, money and counters as numbers: the
 * database driver is configured that way in lib/db.ts.
 */

/**
 * A JSON column. The shape is enforced by the code that writes it (and by the
 * CHECK constraints in the schema), not by TypeScript.
 */
export type Json = any

export const TABLE_NAMES = [
  'admin_users',
  'admin_sessions',
  'beats',
  'beat_licenses',
  'sound_kits',
  'categories',
  'license_templates',
  'services',
  'site_content',
  'site_settings',
  'orders',
  'order_items',
  'payments',
  'download_tokens',
  'bookings',
  'email_deliveries',
  'activity_logs',
  'media_files',
] as const

export type TableName = (typeof TABLE_NAMES)[number]

export interface AdminUserRow {
  id: number
  username: string
  display_name: string
  password_hash: string
  must_change_password: boolean
  last_login_at: string | null
  created_at: string
}

export interface AdminSessionRow {
  id: number
  admin_id: number
  token_hash: string
  ip_address: string
  user_agent: string
  expires_at: string
  created_at: string
}

export interface BeatRow {
  id: number
  title: string
  slug: string
  producer_name: string
  description: string
  genre: string
  subgenre: string
  bpm: number
  musical_key: string
  duration_seconds: number
  duration_label: string
  mood: string
  tags: Json
  artwork_url: string
  preview_audio_url: string
  waveform_peaks: Json
  audio_source: string
  soundcloud_url: string
  soundcloud_embed_enabled: boolean
  soundcloud_display_mode: string
  private_master_path: string
  private_master_filename: string
  private_master_size: number
  private_additional_files: Json
  starting_price_rwf: number
  is_featured: boolean
  featured_order: number
  is_available: boolean
  is_exclusive_sold: boolean
  status: string
  play_count: number
  created_at: string
  updated_at: string
}

export interface BeatLicenseRow {
  id: number
  beat_id: number
  name: string
  tier_type: string
  price_rwf: number
  description: string
  usage_permissions: string
  commercial_permissions: string
  streaming_limit: string
  distribution_limit: string
  monetization_allowed: boolean
  credit_requirement: string
  is_exclusive: boolean
  delivery_formats: string
  delivery_file_keys: Json
  full_terms: string
  is_enabled: boolean
  is_sold: boolean
  sort_order: number
  created_at: string
}

export interface SoundKitRow {
  id: number
  title: string
  slug: string
  creator: string
  category_id: number | null
  category_name: string
  subcategory: string
  short_description: string
  description: string
  price_rwf: number
  artwork_url: string
  demo_audio_url: string
  demo_waveform_peaks: Json
  demo_duration_seconds: number
  private_files: Json
  contents_list: Json
  sample_count: number
  file_formats: string
  compatibility: string
  file_size_label: string
  version: string
  tags: Json
  is_featured: boolean
  featured_order: number
  is_available: boolean
  status: string
  created_at: string
  updated_at: string
}

export interface CategoryRow {
  id: number
  name: string
  slug: string
  type: string
  description: string
  sort_order: number
  is_active: boolean
  created_at: string
}

export interface LicenseTemplateRow {
  id: number
  name: string
  tier_type: string
  default_price_rwf: number
  description: string
  usage_permissions: string
  commercial_permissions: string
  streaming_limit: string
  distribution_limit: string
  monetization_allowed: boolean
  credit_requirement: string
  is_exclusive: boolean
  delivery_formats: string
  full_terms: string
  is_active: boolean
  sort_order: number
  created_at: string
}

export interface ServiceRow {
  id: number
  name: string
  tagline: string
  description: string
  deliverables: Json
  turnaround: string
  starting_price_rwf: number
  image_url: string
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface SiteContentRow {
  id: number
  section_key: string
  content: Json
  updated_at: string
}

export interface SiteSettingsRow {
  id: number
  setting_key: string
  settings: Json
  updated_at: string
}

export interface OrderRow {
  id: number
  order_ref: string
  access_token: string
  customer_name: string
  customer_email: string
  customer_country: string
  customer_phone: string
  subtotal_rwf: number
  fee_rwf: number
  discount_rwf: number
  total_rwf: number
  currency: string
  payment_method: string
  payment_status: string
  delivery_status: string
  created_at: string
  updated_at: string
}

export interface OrderItemRow {
  id: number
  order_id: number
  item_type: string
  product_id: number
  product_title_snapshot: string
  artwork_url_snapshot: string
  license_id: number | null
  license_name_snapshot: string
  license_terms_snapshot: Json
  is_exclusive_snapshot: boolean
  unit_price_rwf: number
  quantity: number
  line_total_rwf: number
  private_delivery_paths_snapshot: Json
  created_at: string
}

export interface PaymentRow {
  id: number
  tx_ref: string
  provider_tx_ref: string | null
  order_id: number
  order_ref: string
  customer_name: string
  customer_email: string
  method: string
  amount_rwf: number
  currency: string
  status: string
  provider_name: string
  verification_details: Json
  verified_at: string | null
  created_at: string
}

export interface DownloadTokenRow {
  id: number
  order_id: number
  order_item_id: number | null
  token: string
  customer_email: string
  file_label: string
  storage_bucket: string
  storage_path: string
  download_count: number
  max_downloads: number
  expires_at: string
  is_revoked: boolean
  created_at: string
}

export interface BookingRow {
  id: number
  booking_ref: string
  customer_name: string
  customer_email: string
  customer_phone: string
  artist_name: string
  service_id: number | null
  service_name: string
  preferred_date: string
  preferred_time: string
  project_description: string
  additional_notes: string
  status: string
  internal_notes: string
  created_at: string
  updated_at: string
}

export interface EmailDeliveryRow {
  id: number
  order_id: number | null
  order_ref: string
  recipient_email: string
  email_type: string
  subject: string
  html_body: string
  status: string
  attempts: number
  last_attempt_at: string | null
  error_details: string | null
  created_at: string
}

export interface ActivityLogRow {
  id: number
  admin_username: string
  action: string
  entity_type: string | null
  entity_id: string | null
  details: string
  ip_address: string
  created_at: string
}

export interface MediaFileRow {
  id: number
  filename: string
  storage_bucket: string
  storage_path: string
  public_url: string | null
  media_category: string
  mime_type: string
  size_bytes: number
  is_private: boolean
  associated_type: string | null
  associated_id: number | null
  associated_title: string | null
  created_at: string
}

/** Maps a table name to the type of its rows. */
export interface RowMap {
  admin_users: AdminUserRow
  admin_sessions: AdminSessionRow
  beats: BeatRow
  beat_licenses: BeatLicenseRow
  sound_kits: SoundKitRow
  categories: CategoryRow
  license_templates: LicenseTemplateRow
  services: ServiceRow
  site_content: SiteContentRow
  site_settings: SiteSettingsRow
  orders: OrderRow
  order_items: OrderItemRow
  payments: PaymentRow
  download_tokens: DownloadTokenRow
  bookings: BookingRow
  email_deliveries: EmailDeliveryRow
  activity_logs: ActivityLogRow
  media_files: MediaFileRow
}
