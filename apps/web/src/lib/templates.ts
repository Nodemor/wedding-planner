import { PHASE_TWO_VENDOR_CATEGORIES, VENDOR_CATEGORY_LABELS, type VendorCategory } from '@wedding/shared';

// Category templates from the project plan: each category has its own layout and required
// fields, so couples can compare like with like.

export type FactFormat = 'text' | 'number' | 'money' | 'list' | 'yesno';

export interface FactField {
  key: string;
  label: string;
  format?: FactFormat;
  /** Appended to numbers, e.g. "guests". */
  suffix?: string;
}

export interface CategoryTemplate {
  category: VendorCategory;
  /** What one bookable item is called: "hall", "car", "photographer". */
  itemNoun: string;
  itemNounPlural: string;
  priceUnit: string;
  examples: string;
  vendorFacts: FactField[];
  listingFacts: FactField[];
}

export const CATEGORY_TEMPLATES: Record<VendorCategory, CategoryTemplate> = {
  venue_hotel: {
    category: 'venue_hotel',
    itemNoun: 'hall',
    itemNounPlural: 'halls',
    priceUnit: 'per head',
    examples: 'Reception halls, beach hotels, banquet halls',
    vendorFacts: [
      { key: 'rooms', label: 'Guest rooms', format: 'number' },
      { key: 'roomRate', label: 'Rooms from', format: 'money' },
      { key: 'parking', label: 'Parking', format: 'text' },
      { key: 'location', label: 'Location', format: 'text' },
    ],
    listingFacts: [
      { key: 'capacity', label: 'Guests', format: 'number', suffix: 'max' },
      { key: 'setting', label: 'Setting', format: 'text' },
      { key: 'menus', label: 'Menus', format: 'list' },
    ],
  },
  photography_video: {
    category: 'photography_video',
    itemNoun: 'team member',
    itemNounPlural: 'team members',
    priceUnit: 'per package',
    examples: 'Photographers, videographers, drone shoots, pre-shoots',
    vendorFacts: [
      { key: 'eventTypes', label: 'Covers', format: 'list' },
      { key: 'turnaround', label: 'Album delivery', format: 'text' },
    ],
    listingFacts: [
      { key: 'role', label: 'Role', format: 'text' },
      { key: 'style', label: 'Style', format: 'text' },
      { key: 'preShoot', label: 'Pre-shoots', format: 'yesno' },
    ],
  },
  planner_decor: {
    category: 'planner_decor',
    itemNoun: 'decor set',
    itemNounPlural: 'decor sets',
    priceUnit: 'per set',
    examples: 'Planners, Poruwa decor, flowers, lighting',
    vendorFacts: [
      { key: 'pastWeddings', label: 'Weddings decorated', format: 'number' },
      { key: 'setupTime', label: 'Setup time', format: 'text' },
    ],
    listingFacts: [
      { key: 'style', label: 'Style', format: 'text' },
      { key: 'includes', label: 'Includes', format: 'list' },
    ],
  },
  wedding_car: {
    category: 'wedding_car',
    itemNoun: 'car',
    itemNounPlural: 'cars',
    priceUnit: 'per trip',
    examples: 'Vintage cars, luxury cars, decorated cars',
    vendorFacts: [
      { key: 'fleet', label: 'Cars in the fleet', format: 'number' },
      { key: 'chauffeur', label: 'Chauffeur', format: 'text' },
    ],
    listingFacts: [
      { key: 'year', label: 'Year', format: 'text' },
      { key: 'seats', label: 'Seats', format: 'number' },
      { key: 'colour', label: 'Colour', format: 'text' },
      { key: 'decorations', label: 'Decoration options', format: 'list' },
    ],
  },
  cake_food: {
    category: 'cake_food',
    itemNoun: 'menu',
    itemNounPlural: 'menus',
    priceUnit: 'per kilo',
    examples: 'Wedding cakes, caterers, kavili and sweets',
    vendorFacts: [
      { key: 'tasting', label: 'Tasting', format: 'text' },
      { key: 'delivery', label: 'Delivery', format: 'text' },
    ],
    listingFacts: [
      { key: 'flavours', label: 'Flavours', format: 'list' },
      { key: 'tiers', label: 'Tiers', format: 'text' },
      { key: 'minimum', label: 'Minimum order', format: 'text' },
    ],
  },
  astrologer: {
    category: 'astrologer',
    itemNoun: 'service',
    itemNounPlural: 'services',
    priceUnit: 'per consultation',
    examples: 'Nekath and Poruwa timings, horoscope matching',
    vendorFacts: [
      { key: 'languages', label: 'Languages', format: 'list' },
      { key: 'consults', label: 'Consultations', format: 'text' },
    ],
    listingFacts: [
      { key: 'duration', label: 'Takes', format: 'text' },
      { key: 'youGet', label: 'You get', format: 'list' },
    ],
  },
  dance_music: {
    category: 'dance_music',
    itemNoun: 'group',
    itemNounPlural: 'groups',
    priceUnit: 'per show',
    examples: 'Kandyan dancers, Jayamangala Gatha singers, DJs, bands, sound systems',
    vendorFacts: [{ key: 'travel', label: 'Travels to', format: 'text' }],
    listingFacts: [
      { key: 'groupSize', label: 'Group size', format: 'number', suffix: 'performers' },
      { key: 'setLength', label: 'Set length', format: 'text' },
      { key: 'style', label: 'Style', format: 'text' },
    ],
  },

  // Phase 2: ready for when an admin opens these categories.
  bridal_wear: {
    category: 'bridal_wear',
    itemNoun: 'service',
    itemNounPlural: 'services',
    priceUnit: 'per package',
    examples: 'Saree dressers, Osariya, bridal makeup, groom suits',
    vendorFacts: [{ key: 'trial', label: 'Trial session', format: 'text' }],
    listingFacts: [
      { key: 'duration', label: 'Takes', format: 'text' },
      { key: 'includes', label: 'Includes', format: 'list' },
    ],
  },
  invitations: {
    category: 'invitations',
    itemNoun: 'design',
    itemNounPlural: 'designs',
    priceUnit: 'per 100 cards',
    examples: 'Printed cards and digital invitations',
    vendorFacts: [{ key: 'delivery', label: 'Delivery', format: 'text' }],
    listingFacts: [
      { key: 'format', label: 'Format', format: 'text' },
      { key: 'turnaround', label: 'Ready in', format: 'text' },
      { key: 'minimum', label: 'Minimum order', format: 'text' },
    ],
  },
  other_services: {
    category: 'other_services',
    itemNoun: 'service',
    itemNounPlural: 'services',
    priceUnit: 'per event',
    examples: 'Ashtaka chanting, MCs, event security, transport',
    vendorFacts: [{ key: 'travel', label: 'Travels to', format: 'text' }],
    listingFacts: [
      { key: 'duration', label: 'Takes', format: 'text' },
      { key: 'includes', label: 'Includes', format: 'list' },
    ],
  },
};

/** Phase 2 of the roadmap: in the database but closed until an admin opens them. */
export const PHASE_TWO_CATEGORIES = PHASE_TWO_VENDOR_CATEGORIES.map((category) => ({
  category,
  label: VENDOR_CATEGORY_LABELS[category],
  examples: CATEGORY_TEMPLATES[category].examples,
}));
