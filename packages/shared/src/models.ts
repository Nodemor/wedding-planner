// The camelCase shapes the API returns. Shared so the web app and the API can't drift apart.
import type {
  AvailabilityStatus,
  BookingStatus,
  CalendarStatus,
  CustomRequestStatus,
  PaymentKind,
  PricingModel,
  TaskStatus,
  UserRole,
  VendorCategory,
  VerificationStatus,
  WeddingStatus,
} from './domain';
import type { SettingKey } from './integrations';

export interface Page<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

export type FactValue = string | number | boolean | string[];
export type Facts = Record<string, FactValue>;

export interface Profile {
  id: string;
  email?: string;
  role: UserRole;
  fullName: string | null;
  phone: string | null;
  area: string | null;
  /** Only present for the signed-in person's own profile. */
  notifyEmail?: boolean;
  notifyWhatsapp?: boolean;
}

export interface AdminUser extends Profile {
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Unix seconds when the access token stops working. */
  expiresAt: number;
}

export interface VendorSummary {
  id: string;
  slug: string;
  businessName: string;
  category: VendorCategory;
  area: string;
  coverImageUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  verificationStatus: VerificationStatus;
  /** Paid placement end; listed first until then. Null when not featured. */
  featuredUntil: string | null;
}

export interface Vendor extends VendorSummary {
  ownerId: string;
  tagline: string | null;
  description: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  attributes: Facts;
  advancePercent: number;
  commissionPercent: number;
  /** Shown to couples before they pay; bookings keep a copy. */
  cancellationPolicy: string | null;
  verificationNotes: string | null;
  /** The platform team builds and edits this portfolio; the vendor approves changes. */
  portfolioManaged: boolean;
  portfolioManagerId: string | null;
  createdAt: string;
}

export interface Gig {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  inclusions: string[];
  durationHours: number | null;
  isActive: boolean;
}

export interface ListingMedia {
  id: string;
  url: string;
  mediaType: 'image' | 'video';
  caption: string | null;
  sortOrder: number;
}

export interface Listing {
  id: string;
  vendorId: string;
  title: string;
  kind: string;
  description: string | null;
  capacity: number | null;
  basePrice: number | null;
  pricing: PricingModel;
  priceUnit: string | null;
  currency: string;
  attributes: Facts;
  isActive: boolean;
  createdAt: string;
  vendor?: VendorSummary;
}

export interface ListingDetail extends Listing {
  media: ListingMedia[];
  gigs: Gig[];
}

/** A vendor as its owner and the team see it, with every listing. */
export interface VendorDetail extends Vendor {
  listings: ListingDetail[];
}

export interface PublicReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewer: string;
  listingTitle: string;
}

/** A vendor's public portfolio. No contact details: couples reach vendors through a booking. */
export interface CatalogVendor extends VendorSummary {
  tagline: string | null;
  description: string | null;
  attributes: Facts;
  advancePercent: number;
  cancellationPolicy: string | null;
  portfolioManaged: boolean;
  featured: boolean;
  listings: ListingDetail[];
  reviews: PublicReview[];
}

export interface VendorResult extends VendorSummary {
  tagline: string | null;
  featured: boolean;
  fromPrice: number | null;
  pricing: PricingModel;
  priceUnit: string | null;
  listingCount: number;
  /** Listings free on the searched date; null without a date. */
  freeListingCount: number | null;
}

export interface CategoryInfo {
  category: VendorCategory;
  launchPhase: number;
  isOpen: boolean;
  vendorCount: number;
  /** Vendors with something free on the asked date; null without a date. */
  freeCount: number | null;
}

export interface CalendarDay {
  date: string;
  status: CalendarStatus;
}

export interface AvailabilityRow {
  listingId: string;
  date: string;
  status: AvailabilityStatus;
  note: string | null;
}

export interface PackageItem {
  id: string;
  listingId: string | null;
  gigId: string | null;
  category: VendorCategory | null;
  quantity: number;
  price: number | null;
  notes: string | null;
  listingTitle: string | null;
  vendorName: string | null;
  vendorSlug: string | null;
}

export interface WeddingPackage {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  area: string;
  price: number | null;
  isPublished: boolean;
  items: PackageItem[];
}

export interface Person {
  id: string;
  fullName: string | null;
  phone: string | null;
}

export interface Wedding {
  id: string;
  customerId: string;
  title: string | null;
  weddingDate: string;
  area: string;
  budget: number | null;
  currency: string;
  guestCount: number | null;
  assignedAgentId: string | null;
  packageId: string | null;
  status: WeddingStatus;
  notes: string | null;
  createdAt: string;
  customer?: Person | null;
  agent?: Person | null;
  /** Live bookings, and how many of them are confirmed or completed. */
  bookingCount?: number;
  confirmedCount?: number;
  /** Custom requests the agent still has to arrange. */
  openRequestCount?: number;
}

export interface Task {
  id: string;
  weddingId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  status: TaskStatus;
}

/** Someone from outside the platform, arranged by the agent for one wedding. */
export interface CustomRequest {
  id: string;
  weddingId: string;
  title: string;
  category: VendorCategory | null;
  details: string | null;
  budget: number | null;
  status: CustomRequestStatus;
  vendorName: string | null;
  vendorPhone: string | null;
  price: number | null;
  agentNote: string | null;
  createdAt: string;
}

export interface TimelineItem {
  id: string;
  weddingId: string;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
  isNekath: boolean;
}

export interface Message {
  id: string;
  weddingId: string;
  bookingId: string | null;
  senderId: string;
  senderName: string | null;
  senderRole: UserRole | null;
  body: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  weddingId: string;
  listingId: string;
  gigId: string | null;
  vendorId: string;
  customerId: string;
  eventDate: string;
  status: BookingStatus;
  quantity: number;
  unitPrice: number | null;
  price: number;
  advanceAmount: number;
  currency: string;
  respondBy: string | null;
  respondedAt: string | null;
  statusReason: string | null;
  replacesBookingId: string | null;
  /** The vendor's cancellation policy when this booking was made; refunds follow it. */
  cancellationPolicy: string | null;
  createdAt: string;
  listing?: { id: string; title: string; kind: string; priceUnit: string | null; pricing: PricingModel } | null;
  gigTitle?: string | null;
  vendor?: VendorSummary | null;
  customer?: Person | null;
  weddingTitle?: string | null;
  /** Advance and balance received, minus refunds. */
  paidAmount?: number;
  reviewRating?: number | null;
  /** A bank transfer the agent still has to check. Never sent to the vendor. */
  openTransfer?: { id: string; amount: number; reference: string | null; slip: string | null; createdAt: string } | null;
}

export interface PaymentOrder {
  id: string;
  bookingId: string;
  provider: 'payhere' | 'test' | 'bank_transfer';
  kind: 'advance' | 'balance';
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'review';
  providerPaymentId: string | null;
  method: string | null;
  reference: string | null;
  slip: string | null;
  note: string | null;
  createdAt: string;
  vendorName?: string | null;
  listingTitle?: string | null;
  customerName?: string | null;
}

/** How couples can pay right now. */
export interface PaymentOptions {
  card: 'payhere' | 'test' | null;
  sandbox: boolean;
  bank: { name: string; branch: string | null; accountName: string; accountNumber: string } | null;
}
/** What the browser does next: post a form to the gateway, or open the test page. */
export type Checkout = { orderId: string; action: string; fields: Record<string, string> } | { orderId: string; href: string };

/** What the public site may know about how it is set up. */
export interface SiteMeta {
  demo: boolean;
  contact: { whatsapp: string | null; email: string | null };
  /** False when nobody has set up email yet, so a reset link could not arrive. */
  passwordReset: boolean;
  /** Whether chat messages go to an outside AI service. */
  chatUsesModel: boolean;
}

export interface SettingState {
  key: SettingKey;
  /** Where the value comes from. Null when it is not set. */
  source: 'site' | 'server' | null;
  /** Never sent for secrets. */
  value: string | null;
  /** Last characters of a secret, to recognise it by. */
  ending: string | null;
}
export interface SettingsOverview {
  settings: SettingState[];
  siteUrl: string;
  /** The address is public, so gateways can reach it. */
  siteUrlPublic: boolean;
  deliveries: { queued: number; sent: number; failed: number };
  chatToday: number;
}
export interface Delivery {
  id: string;
  channel: 'email' | 'whatsapp';
  status: 'queued' | 'sending' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
  title: string;
  fullName: string | null;
}
export interface AuditEntry {
  id: number;
  at: string;
  action: string;
  detail: string | null;
  ip: string | null;
  actorName: string | null;
}

export interface TwoStepState {
  /** False when accounts live in Supabase Auth, which has its own settings for this. */
  available: boolean;
  enabled: boolean;
  recoveryCodesLeft: number;
}

/** One line of the assistant's streamed answer. */
export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'vendors'; vendors: ChatVendor[]; href: string }
  | { type: 'links'; links: { label: string; href: string }[] }
  | { type: 'error'; message: string }
  | { type: 'done' };
export interface ChatVendor {
  slug: string;
  name: string;
  category: VendorCategory;
  area: string;
  coverImageUrl: string | null;
  priceFrom: number | null;
  ratingAvg: number;
  ratingCount: number;
}

export interface Payment {
  id: string;
  bookingId: string;
  kind: PaymentKind;
  amount: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed';
  method: string | null;
  providerRef: string | null;
  paidAt: string | null;
  createdAt: string;
  vendorName?: string | null;
  listingTitle?: string | null;
  eventDate?: string | null;
}

export interface PortfolioEdit {
  id: string;
  vendorId: string;
  listingId: string | null;
  target: 'vendor' | 'listing' | 'listing_media_add' | 'listing_media_remove';
  /** snake_case column names. */
  changes: Record<string, unknown>;
  previous: Record<string, unknown> | null;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt: string | null;
  editorName: string | null;
  listingTitle: string | null;
}

export interface Notification {
  id: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AdminReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  reviewer: string | null;
  vendorId: string;
  vendorName: string;
  listingTitle: string;
}

export interface AdminOverview {
  vendorsPending: number;
  vendorsVerified: number;
  weddingsOpen: number;
  weddingsUnassigned: number;
  bookingsAwaitingVendor: number;
  bookingsNeedBackup: number;
  bookingsAdvanceDue: number;
  customRequestsOpen: number;
  /** Transfers to check and payments that did not match their booking. */
  paymentsToCheck: number;
  commissionPending: number;
  commissionCollected: number;
  confirmedValue: number;
  /** The next twelve months, one row each, zero-filled. */
  weddingsByMonth: { month: string; weddings: number }[];
  bookingsByStatus: { status: BookingStatus; count: number }[];
}
