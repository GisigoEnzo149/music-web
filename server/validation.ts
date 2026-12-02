import { z } from 'zod'
import { HttpError } from '../lib/errors.js'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../lib/password.js'

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** Email addresses are trimmed and lower-cased, which the database also enforces. */
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254))

/**
 * Accepts a number or a numeric string (HTML forms send strings). An empty
 * string or null becomes "not provided" instead of silently turning into 0.
 */
const numeric = <T extends z.ZodType<number>>(schema: T) =>
  z.preprocess(
    (value) => (value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value),
    schema,
  )

const strongPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`)
  .refine((value) => !/^(.)\1+$/.test(value) && !/^(password|qwerty|123456|admin|letmein|welcome)/i.test(value), {
    message: 'That password is too easy to guess. Avoid common words and repeated characters.',
  })

const uuid = z.uuid('Invalid identifier')

const money = numeric(z.coerce.number().min(0, 'Price cannot be negative').max(99_999.99))

/** A path served by this app, or an absolute http(s) URL. Blocks javascript: and data: URLs. */
const assetUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value.startsWith('/uploads/') || /^https?:\/\//i.test(value), {
    message: 'Use a file upload, a /uploads/ path, or an http(s) URL',
  })

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(PASSWORD_MAX_LENGTH),
})

export const setupSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name').max(120),
  email,
  password: strongPassword,
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(PASSWORD_MAX_LENGTH),
  newPassword: strongPassword,
})

// ---------------------------------------------------------------------------
// Catalogue (admin input)
// ---------------------------------------------------------------------------

const slug = z.string().trim().max(120).optional()
const description = z.string().trim().max(2000).default('')

export const beatInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  slug,
  description,
  genre: z.string().trim().min(1, 'Genre is required').max(40),
  bpm: numeric(z.coerce.number().int().min(40, 'BPM must be at least 40').max(300, 'BPM must be at most 300')),
  musicalKey: z.string().trim().min(1, 'Key is required').max(20),
  durationSeconds: numeric(z.coerce.number().int().min(1).max(3600)).nullable().optional(),
  price: money,
  licenseLabel: z.string().trim().min(1).max(80).default('Non-exclusive lease'),
  previewUrl: assetUrl.optional(),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
})

export const kitInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  slug,
  description,
  category: z.string().trim().min(1, 'Category is required').max(60),
  price: money,
  sampleCount: numeric(z.coerce.number().int().min(0).max(100_000)).nullable().optional(),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
})

export const serviceInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  slug,
  description,
  priceFrom: money.nullable().optional(),
  priceUnit: z.string().trim().min(1).max(40).default('per project'),
  turnaroundDays: numeric(z.coerce.number().int().min(0).max(365)).nullable().optional(),
  features: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  isPublished: z.boolean().default(true),
  sortOrder: numeric(z.coerce.number().int().min(0).max(9999)).default(0),
})

// ---------------------------------------------------------------------------
// Public queries
// ---------------------------------------------------------------------------

const optionalBpm = z.coerce.number().int().min(40).max(300).optional()

export const beatQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  genre: z.string().trim().max(40).optional(),
  minBpm: optionalBpm,
  maxBpm: optionalBpm,
  featured: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'bpm_asc', 'bpm_desc', 'title']).default('newest'),
  limit: z.coerce.number().int().min(1).max(100).default(100),
})

export const kitQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
})

// ---------------------------------------------------------------------------
// Orders and inquiries
// ---------------------------------------------------------------------------

export const orderInputSchema = z.object({
  customerName: z.string().trim().min(2, 'Enter your name').max(120),
  customerEmail: email,
  customerMessage: z.string().trim().max(2000).optional(),
  items: z
    .array(z.object({ kind: z.enum(['beat', 'kit']), id: uuid }))
    .min(1, 'Your cart is empty')
    .max(50),
})

export const orderLookupSchema = z.object({
  orderNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SKY-\d{8}-[A-Z0-9]{6}$/, 'Enter an order number such as SKY-20261201-7Q2K9X'),
  email,
})

export const downloadInputSchema = z.object({ email })

export const orderStatusSchema = z.object({
  status: z.enum(['pending', 'paid', 'cancelled', 'refunded']),
})

export const inquiryInputSchema = z.object({
  serviceId: uuid.nullable().optional(),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  email,
  phone: z.string().trim().max(40).nullable().optional(),
  budget: money.nullable().optional(),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date picker')
    .nullable()
    .optional(),
  message: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(4000),
})

export const inquiryUpdateSchema = z.object({
  status: z.enum(['new', 'in_review', 'quoted', 'booked', 'closed']),
  adminNotes: z.string().trim().max(4000).nullable().optional(),
})

export const idParamSchema = z.object({ id: uuid })

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

/** Validates `data` and throws a 400 with a field-by-field list when it fails. */
export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new HttpError(
      400,
      'validation_error',
      'Please check the highlighted fields.',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        // "expected number, received undefined" means the field was left empty.
        message:
          issue.code === 'invalid_type' && issue.input === undefined ? 'This field is required' : issue.message,
      })),
    )
  }
  return result.data
}
