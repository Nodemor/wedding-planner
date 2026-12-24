import { z } from 'zod';
import {
  AVAILABILITY_STATUSES,
  BOOKING_STATUSES,
  CUSTOM_REQUEST_STATUSES,
  DEFAULT_AREA,
  PAYMENT_KINDS,
  PRICING_MODELS,
  TASK_STATUSES,
  USER_ROLES,
  VENDOR_CATEGORIES,
  VERIFICATION_STATUSES,
  WEDDING_STATUSES,
} from './domain';
import { SETTING_KEYS, type SettingKey } from './integrations';

// ---- primitives ----
export const Id = z.uuid();
export const IsoDate = z.iso.date(); // YYYY-MM-DD
// LKR amount; the DB column is numeric(12,2) and rounds to cents.
export const Money = z.number().nonnegative().max(100_000_000);
export const Area = z.string().trim().min(2).max(60);

export const Pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const IdParams = z.object({ id: Id });

/** An uploaded photo ("/media/abc.jpg") or a full https URL. */
export const MediaUrl = z.union([z.string().regex(/^\/media\/[\w./-]+$/), z.url({ protocol: /^https?$/ })]);
/** Category facts: short text, numbers, yes/no or a list. */
export const Facts = z.record(
  z.string().min(1).max(40),
  z.union([z.string().max(300), z.number(), z.boolean(), z.array(z.string().max(120)).max(20)]),
);
const refineNotEmpty = <T extends z.ZodObject>(schema: T) =>
  schema.refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });

// ---- accounts ----
export const Password = z.string().min(8, 'Use at least 8 characters.').max(200);
export const SignUpBody = z.object({
  email: z.email('Enter a valid email address.').trim().toLowerCase(),
  password: Password,
  fullName: z.string().trim().min(2, 'Enter your name.').max(120),
  phone: z.string().trim().min(7).max(20).optional(),
  /** Agents and admins are appointed by an admin, never self-selected. */
  role: z.enum(['customer', 'vendor']).default('customer'),
});
export const SignInBody = z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1).max(200) });
export const RefreshBody = z.object({ refreshToken: z.string().min(1).max(4000) });
export const UpdateProfileBody = refineNotEmpty(
  z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(20).nullable().optional(),
    area: z.string().trim().min(2).max(60).nullable().optional(),
    notifyEmail: z.boolean().optional(),
    notifyWhatsapp: z.boolean().optional(),
  }),
);
export const ForgotPasswordBody = z.object({ email: z.email('Enter a valid email address.').trim().toLowerCase() });
export const ResetPasswordBody = z.object({ token: z.string().min(20).max(200), password: Password });
/** Six digits from the phone app, or one of the recovery codes. */
export const SignInCode = z.string().trim().min(6).max(20);
export const SignInCodeBody = z.object({ challenge: z.string().min(1).max(2000), code: SignInCode });
export const TwoStepCodeBody = z.object({ code: SignInCode });
export const TwoStepOffBody = z.object({ password: z.string().min(1).max(200) });
export const ChangePasswordBody = z.object({ currentPassword: z.string().min(1).max(200), newPassword: Password });

// ---- public catalogue ----
export const CatalogQuery = z.object({
  category: z.enum(VENDOR_CATEGORIES).optional(),
  area: Area.optional(),
  date: IsoDate.optional(),
  maxPrice: z.coerce.number().positive().optional(),
  q: z.string().trim().min(1).max(80).optional(),
});

// ---- vendors ----
export const VendorCategory = z.enum(VENDOR_CATEGORIES);

export const VendorListQuery = Pagination.extend({
  category: VendorCategory.optional(),
  area: Area.optional(),
  q: z.string().trim().min(1).max(80).optional(),
  /** Staff only for anything other than `verified` (moderation queue). */
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
});

export const CreateVendorBody = z.object({
  businessName: z.string().trim().min(2).max(120),
  category: VendorCategory,
  area: Area.default(DEFAULT_AREA),
  description: z.string().trim().max(4000).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  email: z.email().optional(),
  website: z.url().optional(),
  tagline: z.string().trim().max(160).optional(),
  attributes: Facts.optional(),
  /** Shown to couples before they pay. Required before an admin can verify the vendor. */
  cancellationPolicy: z.string().trim().min(20).max(2000).optional(),
});

export const UpdateVendorBody = CreateVendorBody.omit({ category: true })
  .partial()
  .extend({
    coverImageUrl: MediaUrl.optional(),
    advancePercent: z.number().min(0).max(100).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const VendorVerificationBody = z.object({
  status: z.enum(VERIFICATION_STATUSES),
  notes: z.string().trim().max(2000).optional(),
});

/** Admin only: paid placement, commission and the managed portfolio service. */
export const VendorAdminBody = refineNotEmpty(
  z.object({
    featuredUntil: z.iso.datetime({ offset: true }).nullable().optional(),
    commissionPercent: z.number().min(0).max(100).optional(),
    portfolioManaged: z.boolean().optional(),
    portfolioManagerId: Id.nullable().optional(),
    category: VendorCategory.optional(),
  }),
);

export const ProposeEditBody = z.object({
  target: z.enum(['vendor', 'listing']),
  listingId: Id.optional(),
  /** snake_case column names, as the portfolio_edits table stores them. */
  changes: z.record(z.string(), z.unknown()).refine((v) => Object.keys(v).length > 0, { message: 'Nothing to change' }),
  note: z.string().trim().max(500).optional(),
});
export const ReviewEditBody = z.object({ approve: z.boolean() });

// ---- listings ----
export const ListingListQuery = Pagination.extend({
  vendorId: Id.optional(),
  category: VendorCategory.optional(),
  area: Area.optional(),
  /** Only return listings that are free on this date. */
  date: IsoDate.optional(),
});

export const CreateListingBody = z.object({
  title: z.string().trim().min(2).max(120),
  kind: z.string().trim().min(2).max(40), // e.g. hall, car, photographer, troupe
  description: z.string().trim().max(4000).optional(),
  capacity: z.number().int().positive().optional(),
  basePrice: Money.optional(),
  pricing: z.enum(PRICING_MODELS).optional(),
  priceUnit: z.string().trim().min(2).max(40).optional(),
  attributes: Facts.optional(),
});

export const UpdateListingBody = refineNotEmpty(CreateListingBody.partial().extend({ isActive: z.boolean().optional() }));

export const CreateMediaBody = z.object({
  url: MediaUrl,
  mediaType: z.enum(['image', 'video']).default('image'),
  caption: z.string().trim().max(200).optional(),
});

export const CreateGigBody = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  price: Money,
  inclusions: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  durationHours: z.number().positive().max(999).optional(),
});
export const UpdateGigBody = refineNotEmpty(
  CreateGigBody.extend({ inclusions: z.array(z.string().trim().min(1).max(120)).max(30) })
    .partial()
    .extend({ isActive: z.boolean().optional() }),
);

// ---- availability ----
export const AvailabilityQuery = z
  .object({ from: IsoDate, to: IsoDate })
  .refine((v) => v.from <= v.to, { message: '`from` must be on or before `to`' })
  .refine((v) => daysBetween(v.from, v.to) <= 366, { message: 'Range can be at most 366 days' });

export const SetAvailabilityBody = z.object({
  dates: z
    .array(
      z.object({
        date: IsoDate,
        // Vendors may only open or block dates; `booked` is set by the booking flow.
        status: z.enum(AVAILABILITY_STATUSES).exclude(['booked']),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(366),
});

// ---- weddings ----
export const CreateWeddingBody = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  weddingDate: IsoDate,
  area: Area.default(DEFAULT_AREA),
  budget: Money.optional(),
  guestCount: z.number().int().positive().max(5000).optional(),
  notes: z.string().trim().max(4000).optional(),
});

export const UpdateWeddingBody = refineNotEmpty(
  z.object({
    title: z.string().trim().min(2).max(120).optional(),
    weddingDate: IsoDate.optional(),
    area: Area.optional(),
    budget: Money.nullable().optional(),
    guestCount: z.number().int().positive().max(5000).nullable().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    status: z.enum(WEDDING_STATUSES).optional(),
  }),
);

export const CreateTaskBody = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  dueDate: IsoDate.optional(),
});
export const UpdateTaskBody = refineNotEmpty(CreateTaskBody.partial().extend({ status: z.enum(TASK_STATUSES).optional() }));

/** A couple asks for someone who is not on the platform. */
export const CreateCustomRequestBody = z.object({
  title: z.string().trim().min(2).max(120),
  category: VendorCategory.optional(),
  details: z.string().trim().max(2000).optional(),
  budget: Money.optional(),
});
/** The agent fills in who they arranged. Couples may only withdraw a request. */
export const UpdateCustomRequestBody = refineNotEmpty(
  CreateCustomRequestBody.partial().extend({
    status: z.enum(CUSTOM_REQUEST_STATUSES).optional(),
    vendorName: z.string().trim().min(2).max(120).nullable().optional(),
    vendorPhone: z.string().trim().min(7).max(20).nullable().optional(),
    price: Money.nullable().optional(),
    agentNote: z.string().trim().max(1000).nullable().optional(),
  }),
);

export const CreateTimelineBody = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(200).optional(),
  startsAt: z.iso.datetime({ offset: true }),
  isNekath: z.boolean().default(false),
});

export const SendMessageBody = z.object({ body: z.string().trim().min(1).max(4000), bookingId: Id.optional() });
export const MessageQuery = z.object({ bookingId: Id.optional() });
export const RequestPackageBody = z.object({ packageId: Id });

export const AssignAgentBody = z.object({
  /** Omit to auto-assign (admin) or to claim the wedding yourself (agent). */
  agentId: Id.optional(),
});

// ---- bookings ----
export const BookingListQuery = Pagination.extend({
  weddingId: Id.optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
});

export const CreateBookingBody = z.object({
  weddingId: Id,
  listingId: Id,
  gigId: Id.optional(),
  /** Kilos, cards and so on. Halls priced per guest use the wedding's guest count. */
  quantity: z.number().int().positive().max(100_000).optional(),
});

export const RespondToBookingBody = z.discriminatedUnion('accept', [
  z.object({ accept: z.literal(true) }),
  z.object({ accept: z.literal(false), reason: z.string().trim().min(2).max(1000) }),
]);

export const SwapBookingBody = z.object({
  listingId: Id,
  gigId: Id.optional(),
  price: Money.optional(),
  quantity: z.number().int().positive().max(100_000).optional(),
});

export const RecordPaymentBody = z.object({
  kind: z.enum(PAYMENT_KINDS).exclude(['commission']),
  amount: z.number().positive().max(100_000_000),
  method: z.enum(['cash', 'bank_transfer', 'card', 'other']),
  reference: z.string().trim().min(1).max(120).optional(),
});

// ---- online payments and transfers ----
export const CheckoutBody = z.object({
  bookingId: Id,
  /** Gateways require a phone number. */
  phone: z.string().trim().min(7, 'Enter your phone number.').max(20),
});
export const TransferBody = z.object({
  bookingId: Id,
  reference: z.string().trim().min(2, 'Enter the reference on your transfer.').max(80),
  slip: z.string().regex(/^[0-9a-f-]{36}\.(jpg|png|webp|avif|pdf)$/).optional(),
});
export const ReviewTransferBody = z.discriminatedUnion('received', [
  z.object({ received: z.literal(true) }),
  z.object({ received: z.literal(false), reason: z.string().trim().min(2).max(300) }),
]);
export const ClosePaymentReviewBody = z.object({ note: z.string().trim().min(2).max(200) });
export const TestPaymentBody = z.object({ outcome: z.enum(['paid', 'declined', 'cancelled']) });

export const CreateReviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(4000).optional(),
});

// ---- packages ----
export const PackageItem = z
  .object({
    listingId: Id.optional(),
    gigId: Id.optional(),
    category: VendorCategory.optional(),
    quantity: z.number().int().positive().max(100_000).default(1),
    price: Money.optional(),
    notes: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.listingId || v.category, { message: 'Choose a listing or a category' });
export const SavePackageBody = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  area: Area.default(DEFAULT_AREA),
  price: Money.optional(),
  isPublished: z.boolean().default(false),
  items: z.array(PackageItem).min(1).max(20),
});

// ---- admin ----
export const UserListQuery = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  role: z.enum(USER_ROLES).optional(),
});
export const SetRoleBody = z.object({ role: z.enum(USER_ROLES) });
export const SetCategoryBody = z.object({ isOpen: z.boolean() });

export const SaveSettingsBody = z.object({
  /** An empty string removes the value. */
  values: z.partialRecord(z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]), z.string().trim().max(4000)).refine((v) => Object.keys(v).length > 0),
});
export const TestSettingsBody = z.object({ to: z.string().trim().min(5).max(200) });

// ---- site assistant ----
export const ChatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(24)
    .refine((m) => m.at(-1)?.role === 'user' && m.at(-1)!.text.length <= 600, { message: 'Keep it under 600 characters.' }),
});

export const CancelBookingBody = z.object({
  reason: z.string().trim().max(1000).optional(),
});

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}
