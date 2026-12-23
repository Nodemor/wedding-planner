// Mirrors the Postgres enums in supabase/migrations/*_initial_schema.sql.
// If you change one, change the other in a new migration.

export const USER_ROLES = ['customer', 'vendor', 'agent', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VENDOR_CATEGORIES = [
  'venue_hotel',
  'photography_video',
  'planner_decor',
  'wedding_car',
  'cake_food',
  'astrologer',
  'dance_music',
  // Phase 2 (migration 20261216010000). Closed until an admin opens them in public.vendor_categories.
  'bridal_wear',
  'invitations',
  'other_services',
] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];

/** Open at launch. The database's public.vendor_categories table is the source of truth. */
export const LAUNCH_VENDOR_CATEGORIES = [
  'venue_hotel',
  'photography_video',
  'planner_decor',
  'wedding_car',
  'cake_food',
  'astrologer',
  'dance_music',
] as const satisfies readonly VendorCategory[];
export type LaunchVendorCategory = (typeof LAUNCH_VENDOR_CATEGORIES)[number];

export const PHASE_TWO_VENDOR_CATEGORIES = ['bridal_wear', 'invitations', 'other_services'] as const satisfies readonly VendorCategory[];

export const VENDOR_CATEGORY_LABELS: Record<VendorCategory, string> = {
  venue_hotel: 'Venues & Hotels',
  photography_video: 'Photography & Video',
  planner_decor: 'Planners & Decor',
  wedding_car: 'Wedding Cars',
  cake_food: 'Cakes & Food',
  astrologer: 'Astrologers (Nekath)',
  dance_music: 'Dancers & Music',
  bridal_wear: 'Bridal & Groom Wear',
  invitations: 'Invitations',
  other_services: 'Other Services',
};

export const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected', 'suspended'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const AVAILABILITY_STATUSES = ['available', 'blocked', 'booked'] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

/** What a customer sees on a listing calendar (from the listing_calendar() SQL function). */
export const CALENDAR_STATUSES = ['available', 'held', 'blocked', 'booked'] as const;
export type CalendarStatus = (typeof CALENDAR_STATUSES)[number];

export const BOOKING_STATUSES = [
  'requested', // couple picked it, no agent assigned yet (holds the date)
  'pending_vendor', // vendor notified, must answer before respond_by (24h)
  'accepted', // vendor accepted, date locked, waiting for the advance
  'confirmed', // advance paid
  'completed', // event done; reviews allowed
  'declined', // vendor said no; agent swaps in a backup
  'expired', // vendor did not answer within 24h
  'cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Statuses that occupy a listing's date. Must match the partial unique index on bookings. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = [
  'requested',
  'pending_vendor',
  'accepted',
  'confirmed',
  'completed',
];

export const PAYMENT_KINDS = ['advance', 'balance', 'refund', 'commission'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Someone a couple wants who is not on the platform; their agent arranges it. */
export const CUSTOM_REQUEST_STATUSES = ['open', 'arranged', 'cancelled'] as const;
export type CustomRequestStatus = (typeof CUSTOM_REQUEST_STATUSES)[number];

export const WEDDING_STATUSES = ['planning', 'booked', 'completed', 'cancelled'] as const;
export type WeddingStatus = (typeof WEDDING_STATUSES)[number];

/** flat: one price per booking. per_guest: price x guests. per_unit: price x a quantity (kilos, cards). */
export const PRICING_MODELS = ['flat', 'per_guest', 'per_unit'] as const;
export type PricingModel = (typeof PRICING_MODELS)[number];

export const DEFAULT_AREA = 'Matara';
/** Towns in Matara district, for area pickers. */
export const AREAS = ['Matara', 'Weligama', 'Mirissa', 'Dikwella', 'Akuressa', 'Hakmana', 'Devinuwara'] as const;
export const VENDOR_RESPONSE_WINDOW_HOURS = 24;
