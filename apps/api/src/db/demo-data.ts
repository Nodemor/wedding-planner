import type { Facts, VendorCategory } from '@wedding/shared';

// Demo vendors for a fresh development database. Business names are invented, and the site says
// so while they are loaded. Nobody has reviews: those only come from completed bookings.

export interface DemoVendor {
  slug: string;
  businessName: string;
  category: VendorCategory;
  area: string;
  tagline: string;
  description: string;
  featured: boolean;
  managedPortfolio: boolean;
  advancePercent: number;
  cancellationPolicy: string;
  /** Photo names from apps/web/public/media/photos. */
  cover: string;
  facts: Facts;
  listings: {
    /** Stable key used by the demo packages and bookings. */
    key: string;
    photos: string[];
    title: string;
    summary: string;
    basePrice: number;
    priceUnit?: string;
    facts: Facts;
    gigs: { title: string; price: number; inclusions: string[]; durationHours?: number }[];
  }[];
}

const policy = {
  standard:
    'Full refund of the advance up to 90 days before the wedding. Half the advance from 90 to 30 days. No refund in the last 30 days.',
  flexible: 'Full refund of the advance up to 30 days before the wedding. No refund after that.',
  strict: 'Half the advance is refunded up to 60 days before the wedding. No refund after that.',
};

export const DEMO_VENDORS: DemoVendor[] = [
  // ------------------------------------------------------------------ venues and hotels
  {
    slug: 'palm-shore-banquets',
    cover: 'white-hall',
    businessName: 'Palm Shore Banquets',
    category: 'venue_hotel',
    area: 'Matara',
    tagline: 'Three halls by the beach road, from 80 to 350 guests.',
    description:
      'A family-run banquet hotel on the Matara beach road. Each hall has its own entrance and kitchen team, so three weddings can run on the same day without crossing paths.',
    featured: true,
    managedPortfolio: true,
    advancePercent: 30,
    cancellationPolicy: policy.standard,
    facts: { rooms: 24, roomRate: 14500, parking: 'Space for 60 cars', location: 'Beach road, 1 km from the Matara bus stand' },
    listings: [
      {
        key: 'l-palm-ocean',
        photos: ['ballroom', 'white-hall'],
        title: 'Ocean Hall',
        summary: 'The largest hall, with a sea-facing terrace for the Poruwa ceremony.',
        basePrice: 4800,
        facts: { capacity: 350, setting: 'Indoor, sea-facing terrace', menus: ['Rice and curry buffet', 'Western buffet', 'Mixed buffet'] },
        gigs: [
          { title: 'Day reception', price: 4800, inclusions: ['Hall for 6 hours', 'Buffet lunch', 'Welcome drink', 'Head table decor'] },
          { title: 'Evening reception', price: 5600, inclusions: ['Hall for 6 hours', 'Buffet dinner', 'Dance floor', 'Bridal suite for one night'] },
        ],
      },
      {
        key: 'l-palm-garden',
        photos: ['tree-lights', 'tent-aisle'],
        title: 'Garden Pavilion',
        summary: 'An open-sided pavilion on the lawn, cooled by the sea breeze.',
        basePrice: 4200,
        facts: { capacity: 180, setting: 'Open pavilion on the lawn', menus: ['Rice and curry buffet', 'Mixed buffet'] },
        gigs: [{ title: 'Day reception', price: 4200, inclusions: ['Pavilion for 5 hours', 'Buffet lunch', 'Fairy lights'] }],
      },
      {
        key: 'l-palm-terrace',
        photos: ['rooftop', 'terrace-table'],
        title: 'Rooftop Terrace',
        summary: 'For small weddings and homecomings, with a view over the bay.',
        basePrice: 5200,
        facts: { capacity: 80, setting: 'Rooftop, covered', menus: ['Set menu', 'Mixed buffet'] },
        gigs: [{ title: 'Homecoming dinner', price: 5200, inclusions: ['Terrace for 4 hours', 'Set menu dinner', 'Cake table'] }],
      },
    ],
  },
  {
    slug: 'coral-lantern-hotel',
    cover: 'sunset-hotel',
    businessName: 'Coral Lantern Hotel',
    category: 'venue_hotel',
    area: 'Weligama',
    tagline: 'A boutique hotel on the bay, for weddings up to 220 guests.',
    description:
      'A boutique hotel facing Weligama bay. Ceremonies take place on the beach lawn, with the reception in the main hall after sunset.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 40,
    cancellationPolicy: policy.strict,
    facts: { rooms: 32, roomRate: 22000, parking: 'Valet parking', location: 'Weligama bay, on the main road' },
    listings: [
      {
        key: 'l-coral-hall',
        photos: ['tall-centrepiece', 'chandelier-room'],
        title: 'Bay Hall',
        summary: 'A ballroom with floor-to-ceiling windows onto the bay.',
        basePrice: 6500,
        facts: { capacity: 220, setting: 'Indoor ballroom', menus: ['Western buffet', 'Seafood buffet', 'Mixed buffet'] },
        gigs: [{ title: 'Evening reception', price: 6500, inclusions: ['Ballroom for 6 hours', 'Buffet dinner', 'Two bridal rooms', 'Sound system'] }],
      },
      {
        key: 'l-coral-lawn',
        photos: ['mirissa', 'sea-arch'],
        title: 'Beach Lawn',
        summary: 'An outdoor Poruwa ceremony on the lawn above the sand.',
        basePrice: 3800,
        facts: { capacity: 150, setting: 'Outdoor, beachfront', menus: ['Tea and kavili', 'Light lunch'] },
        gigs: [{ title: 'Poruwa ceremony', price: 3800, inclusions: ['Lawn for 3 hours', 'Chairs and canopy', 'Tea and kavili'] }],
      },
    ],
  },
  {
    slug: 'kumbuk-grove-hall',
    cover: 'timber-hall',
    businessName: 'Kumbuk Grove Hall',
    category: 'venue_hotel',
    area: 'Akuressa',
    tagline: 'A large inland hall among kumbuk trees, for up to 500 guests.',
    description:
      'A reception hall set in a kumbuk grove beside the river, popular for big village weddings with long guest lists.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 25,
    cancellationPolicy: policy.flexible,
    facts: { rooms: 6, roomRate: 9000, parking: 'Space for 120 cars', location: 'Beside the Nilwala river' },
    listings: [
      {
        key: 'l-kumbuk-main',
        photos: ['timber-hall', 'long-tables'],
        title: 'Grove Hall',
        summary: 'One large hall that can be split in two with a partition.',
        basePrice: 3400,
        facts: { capacity: 500, setting: 'Indoor, garden views', menus: ['Rice and curry buffet', 'Mixed buffet'] },
        gigs: [{ title: 'Day reception', price: 3400, inclusions: ['Hall for 7 hours', 'Buffet lunch', 'Generator backup'] }],
      },
    ],
  },

  // ------------------------------------------------------------------ photography and video
  {
    slug: 'frangipani-frames',
    cover: 'photographer',
    businessName: 'Frangipani Frames',
    category: 'photography_video',
    area: 'Matara',
    tagline: 'A team of four: two photographers, a videographer and a drone pilot.',
    description:
      'Wedding photography and film from Matara. Pick the photographer whose work you like; each one has their own calendar and packages.',
    featured: true,
    managedPortfolio: false,
    advancePercent: 30,
    cancellationPolicy: policy.standard,
    facts: { eventTypes: ['Poruwa ceremony', 'Homecoming', 'Pre-shoot', 'Engagement'], turnaround: 'Album in 6 weeks' },
    listings: [
      {
        key: 'l-ff-dilan',
        photos: ['garden-guests', 'hands', 'family-lights'],
        title: 'Dilan, lead photographer',
        summary: 'Natural light and candid family moments.',
        basePrice: 165000,
        facts: { role: 'Photographer', style: 'Candid, natural light', preShoot: true },
        gigs: [
          { title: 'Wedding day', price: 165000, inclusions: ['Full day coverage', '400 edited photos', '40-page album', 'Online gallery'], durationHours: 10 },
          { title: 'Wedding and homecoming', price: 245000, inclusions: ['Two event days', '700 edited photos', 'Two albums', 'Pre-shoot'] },
        ],
      },
      {
        key: 'l-ff-tharushi',
        photos: ['ceremony-crowd'],
        title: 'Tharushi, photographer',
        summary: 'Bright colour and detailed portraits of the couple.',
        basePrice: 120000,
        facts: { role: 'Photographer', style: 'Bright, portrait-led', preShoot: true },
        gigs: [{ title: 'Wedding day', price: 120000, inclusions: ['8 hours coverage', '300 edited photos', '30-page album'], durationHours: 8 }],
      },
      {
        key: 'l-ff-video',
        photos: ['film-monitor', 'cinema-camera'],
        title: 'Wedding film crew',
        summary: 'A videographer and assistant, with a 5-minute highlight film.',
        basePrice: 140000,
        facts: { role: 'Videographer', style: 'Cinematic highlight film', preShoot: false },
        gigs: [{ title: 'Wedding film', price: 140000, inclusions: ['Full day filming', '5-minute highlight film', 'Full ceremony video'] }],
      },
      {
        key: 'l-ff-drone',
        photos: ['bay-aerial', 'drone'],
        title: 'Drone shoot',
        summary: 'Aerial photos and video of the venue and the arrival.',
        basePrice: 45000,
        facts: { role: 'Drone pilot', style: 'Aerial', preShoot: true },
        gigs: [{ title: 'Drone add-on', price: 45000, inclusions: ['2 hours flying', '30 aerial photos', '1-minute aerial clip'] }],
      },
    ],
  },
  {
    slug: 'southern-light-studio',
    cover: 'beach-couple',
    businessName: 'Southern Light Studio',
    category: 'photography_video',
    area: 'Weligama',
    tagline: 'Beach pre-shoots and traditional wedding albums.',
    description: 'A two-person studio known for sunrise pre-shoots on Weligama and Mirissa beaches.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 25,
    cancellationPolicy: policy.flexible,
    facts: { eventTypes: ['Poruwa ceremony', 'Pre-shoot', 'Homecoming'], turnaround: 'Album in 8 weeks' },
    listings: [
      {
        key: 'l-sl-nadeesha',
        photos: ['beach-dress', 'beach-walk'],
        title: 'Nadeesha, photographer',
        summary: 'Traditional poses and classic albums.',
        basePrice: 95000,
        facts: { role: 'Photographer', style: 'Traditional', preShoot: true },
        gigs: [
          { title: 'Wedding day', price: 95000, inclusions: ['8 hours coverage', '250 edited photos', '30-page album'] },
          { title: 'Sunrise pre-shoot', price: 55000, inclusions: ['3-hour beach shoot', '60 edited photos', 'Thank-you card design'] },
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ planners and decor
  {
    slug: 'poruwa-and-petal',
    cover: 'arch-drape',
    businessName: 'Poruwa & Petal',
    category: 'planner_decor',
    area: 'Matara',
    tagline: 'Poruwa sets, flowers and lighting, set up the morning of the wedding.',
    description:
      'Decorators for Poruwa ceremonies and receptions. Every set is built from fresh flowers on the day and taken down after the last guest leaves.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 40,
    cancellationPolicy: policy.standard,
    facts: { pastWeddings: 140, setupTime: '4 hours before the ceremony' },
    listings: [
      {
        key: 'l-pp-classic',
        photos: ['indoor-arch', 'arch-drape'],
        title: 'Classic white Poruwa',
        summary: 'White and gold Poruwa with araliya and jasmine.',
        basePrice: 85000,
        facts: { style: 'Traditional, white and gold', includes: ['Poruwa', 'Flower arch', 'Oil lamp', 'Ceremony chairs'] },
        gigs: [{ title: 'Poruwa set', price: 85000, inclusions: ['Setup and takedown', 'Fresh flowers', 'Brass oil lamp'] }],
      },
      {
        key: 'l-pp-lotus',
        photos: ['lotus-heap', 'white-lotus'],
        title: 'Lotus and brass hall set',
        summary: 'Full hall decor with lotus centrepieces and warm lighting.',
        basePrice: 175000,
        facts: { style: 'Lotus, brass and warm light', includes: ['Head table', '20 table centrepieces', 'Entrance arch', 'Fairy lights'] },
        gigs: [{ title: 'Hall set', price: 175000, inclusions: ['Setup and takedown', 'Head table', 'Centrepieces', 'Lighting'] }],
      },
    ],
  },
  {
    slug: 'thambili-events',
    cover: 'beam-flowers',
    businessName: 'Thambili Events',
    category: 'planner_decor',
    area: 'Dikwella',
    tagline: 'Beach weddings planned and decorated, start to finish.',
    description: 'A small planning team for beach weddings: decor, lighting and day-of coordination.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 30,
    cancellationPolicy: policy.flexible,
    facts: { pastWeddings: 60, setupTime: '6 hours before the ceremony' },
    listings: [
      {
        key: 'l-te-beach',
        photos: ['palm-arch', 'arch-corner'],
        title: 'Beach ceremony set',
        summary: 'Canopy, aisle and Poruwa on the sand.',
        basePrice: 150000,
        facts: { style: 'Natural, coconut and white', includes: ['Canopy', 'Aisle petals', 'Beach Poruwa', 'Lanterns'] },
        gigs: [{ title: 'Beach set', price: 150000, inclusions: ['Setup and takedown', 'Day-of coordinator'] }],
      },
    ],
  },

  // ------------------------------------------------------------------ wedding cars
  {
    slug: 'southern-vintage-cars',
    cover: 'morris-ribbons',
    businessName: 'Southern Vintage Cars',
    category: 'wedding_car',
    area: 'Matara',
    tagline: 'Restored classics with a uniformed chauffeur.',
    description: 'A fleet of restored classic cars for the arrival and going-away, each decorated to your colours.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 50,
    cancellationPolicy: policy.flexible,
    facts: { fleet: 3, chauffeur: 'Included, in uniform' },
    listings: [
      {
        key: 'l-sv-saloon',
        photos: ['white-saloon'],
        title: '1960s white saloon',
        summary: 'White, with cream leather seats.',
        basePrice: 35000,
        facts: { year: '1962', seats: 4, colour: 'White', decorations: ['Fresh flowers', 'Ribbons', 'Name board'] },
        gigs: [{ title: 'Arrival and going-away', price: 35000, inclusions: ['Up to 40 km', 'Decoration', 'Chauffeur'] }],
      },
      {
        key: 'l-sv-morris',
        photos: ['morris-blue'],
        title: '1958 Morris Minor',
        summary: 'Pale blue, ideal for photos.',
        basePrice: 28000,
        facts: { year: '1958', seats: 3, colour: 'Pale blue', decorations: ['Fresh flowers', 'Ribbons'] },
        gigs: [{ title: 'Arrival', price: 28000, inclusions: ['Up to 25 km', 'Decoration', 'Chauffeur'] }],
      },
    ],
  },
  {
    slug: 'bayline-wedding-rides',
    cover: 'mercedes',
    businessName: 'Bayline Wedding Rides',
    category: 'wedding_car',
    area: 'Mirissa',
    tagline: 'Modern luxury cars and a mini-coach for family.',
    description: 'Luxury cars for the couple and a 26-seat coach for family, booked together or separately.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 30,
    cancellationPolicy: policy.standard,
    facts: { fleet: 5, chauffeur: 'Included' },
    listings: [
      {
        key: 'l-br-benz',
        photos: ['mercedes', 'mercedes-star'],
        title: 'Mercedes-Benz E-Class',
        summary: 'Black, with white flower decoration.',
        basePrice: 42000,
        facts: { year: '2021', seats: 4, colour: 'Black', decorations: ['Fresh flowers', 'Ribbons', 'Number plate cover'] },
        gigs: [{ title: 'Full day', price: 42000, inclusions: ['Up to 80 km', 'Decoration', 'Chauffeur'] }],
      },
      {
        key: 'l-br-coach',
        photos: ['mini-coach'],
        title: 'Family mini-coach',
        summary: '26 seats with air conditioning.',
        basePrice: 30000,
        facts: { year: '2019', seats: 26, colour: 'White', decorations: ['Ribbons'] },
        gigs: [{ title: 'Return trip', price: 30000, inclusions: ['Up to 60 km', 'Driver'] }],
      },
    ],
  },

  // ------------------------------------------------------------------ cakes and food
  {
    slug: 'kiri-kavili-house',
    cover: 'cake-roses',
    businessName: 'Kiri Kavili House',
    category: 'cake_food',
    area: 'Matara',
    tagline: 'Wedding cakes, kavili trays and kiribath for the morning.',
    description:
      'Home bakers turned wedding specialists: tiered cakes, traditional kavili trays and kiribath for the Poruwa morning.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 50,
    cancellationPolicy: policy.flexible,
    facts: { tasting: 'Free tasting for two', delivery: 'Free within Matara town' },
    listings: [
      {
        key: 'l-kk-cake',
        photos: ['cake-berries', 'cake-white'],
        title: 'Tiered wedding cake',
        summary: 'Butter or ribbon cake with fondant or buttercream finish.',
        basePrice: 9500,
        facts: { flavours: ['Butter', 'Ribbon', 'Chocolate', 'Love cake'], tiers: 'Up to 5 tiers', minimum: '3 kg' },
        gigs: [{ title: 'Cake per kilo', price: 9500, inclusions: ['Design consultation', 'Cake stand', 'Delivery and setup'] }],
      },
      {
        key: 'l-kk-kavili',
        photos: ['kokis'],
        title: 'Kavili trays',
        summary: 'Kokis, kavum, aluwa and mung kavum on brass trays.',
        basePrice: 6500,
        priceUnit: 'per tray',
        facts: { flavours: ['Kokis', 'Kavum', 'Aluwa', 'Mung kavum', 'Athirasa'], tiers: 'Not applicable', minimum: '10 trays' },
        gigs: [{ title: 'Kavili tray', price: 6500, inclusions: ['40 pieces per tray', 'Brass tray hire'] }],
      },
    ],
  },
  {
    slug: 'seashell-caterers',
    cover: 'chafing',
    businessName: 'Seashell Caterers',
    category: 'cake_food',
    area: 'Weligama',
    tagline: 'Buffets for venues without a kitchen team.',
    description: 'Caterers for home weddings and outdoor venues, with staff, crockery and serving tables.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 30,
    cancellationPolicy: policy.standard,
    facts: { tasting: 'Tasting for four, LKR 5,000 refunded on booking', delivery: 'Anywhere in Matara district' },
    listings: [
      {
        key: 'l-sc-buffet',
        photos: ['rice-curry', 'rice-plate'],
        title: 'Rice and curry buffet',
        summary: 'Twelve dishes, dessert and drinks.',
        basePrice: 2400,
        priceUnit: 'per head',
        facts: { flavours: ['Yellow rice', 'Chicken curry', 'Fish ambul thiyal', 'Cashew curry', 'Watalappan'], tiers: 'Not applicable', minimum: '100 guests' },
        gigs: [{ title: 'Buffet per head', price: 2400, inclusions: ['Serving staff', 'Crockery', 'Chafing dishes'] }],
      },
    ],
  },

  // ------------------------------------------------------------------ astrologers
  {
    slug: 'lotus-moon-astrology',
    cover: 'pink-lotus',
    businessName: 'Lotus Moon Astrology',
    category: 'astrologer',
    area: 'Dikwella',
    tagline: 'Nekath times and horoscope matching in Sinhala and Tamil.',
    description:
      'Three generations of family astrologers. Consultations in person in Dikwella or by phone, with the Nekath sheet ready for your agent.',
    featured: false,
    managedPortfolio: true,
    advancePercent: 100,
    cancellationPolicy: 'Consultations can be moved to another day free of charge up to 24 hours before.',
    facts: { languages: ['Sinhala', 'Tamil'], consults: 'In person or by phone' },
    listings: [
      {
        key: 'l-lm-nekath',
        photos: ['palm-leaf', 'zodiac'],
        title: 'Wedding Nekath',
        summary: 'Auspicious times for the Poruwa, departure and homecoming.',
        basePrice: 7500,
        facts: { duration: 'About 1 hour', youGet: ['Poruwa time', 'Departure time', 'Homecoming time', 'Printed Nekath sheet'] },
        gigs: [{ title: 'Nekath consultation', price: 7500, inclusions: ['Times for every ritual', 'Printed sheet', 'Copy sent to your agent'] }],
      },
      {
        key: 'l-lm-match',
        photos: ['zodiac-page'],
        title: 'Horoscope matching',
        summary: 'Porondam reading for both horoscopes.',
        basePrice: 5000,
        facts: { duration: 'About 45 minutes', youGet: ['Porondam reading', 'Written summary'] },
        gigs: [{ title: 'Matching', price: 5000, inclusions: ['Both horoscopes read', 'Written summary'] }],
      },
    ],
  },
  {
    slug: 'sakwala-astrology',
    cover: 'astro-clock',
    businessName: 'Sakwala Astrology',
    category: 'astrologer',
    area: 'Hakmana',
    tagline: 'Nekath consultations by phone, sheet sent the same day.',
    description: 'Phone consultations for couples living away from home, with the Nekath sheet sent the same day.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 100,
    cancellationPolicy: 'Consultations can be moved to another day free of charge.',
    facts: { languages: ['Sinhala', 'English'], consults: 'By phone or video call' },
    listings: [
      {
        key: 'l-sk-nekath',
        photos: ['star-map'],
        title: 'Nekath by phone',
        summary: 'All wedding Nekath times in one call.',
        basePrice: 6000,
        facts: { duration: 'About 40 minutes', youGet: ['Poruwa time', 'Departure time', 'Homecoming time', 'Nekath sheet by message'] },
        gigs: [{ title: 'Phone consultation', price: 6000, inclusions: ['Times for every ritual', 'Sheet sent the same day'] }],
      },
    ],
  },

  // ------------------------------------------------------------------ dancers and music
  {
    slug: 'ruhunu-kandyan-dancers',
    cover: 'drummers',
    businessName: 'Ruhunu Kandyan Dancers',
    category: 'dance_music',
    area: 'Matara',
    tagline: 'Ves dancers, drummers and Jayamangala Gatha singers.',
    description:
      'A troupe from Matara for the couple\'s welcome, the Poruwa procession and the Jayamangala Gatha.',
    featured: true,
    managedPortfolio: true,
    advancePercent: 30,
    cancellationPolicy: policy.standard,
    facts: { travel: 'Anywhere in the Southern Province' },
    listings: [
      {
        key: 'l-rk-ves',
        photos: ['dancer-leap', 'night-dancer', 'drum'],
        title: 'Ves dancers and drummers',
        summary: 'Welcome dance and Poruwa procession.',
        basePrice: 55000,
        facts: { groupSize: 8, setLength: '30 minutes', style: 'Kandyan, Ves' },
        gigs: [{ title: 'Welcome and procession', price: 55000, inclusions: ['6 dancers', '2 drummers', 'Costumes'] }],
      },
      {
        key: 'l-rk-gatha',
        photos: ['jasmine-tray'],
        title: 'Jayamangala Gatha singers',
        summary: 'Four girls in white, singing during the Poruwa ceremony.',
        basePrice: 18000,
        facts: { groupSize: 4, setLength: '15 minutes', style: 'Jayamangala Gatha' },
        gigs: [{ title: 'Poruwa ceremony', price: 18000, inclusions: ['4 singers', 'Traditional dress'] }],
      },
    ],
  },
  {
    slug: 'bay-beats',
    cover: 'dj-hands',
    businessName: 'Bay Beats',
    category: 'dance_music',
    area: 'Weligama',
    tagline: 'A DJ, a five-piece band and sound systems for the reception.',
    description: 'Live baila, classics and dance sets, with sound and lighting for halls up to 400 guests.',
    featured: false,
    managedPortfolio: false,
    advancePercent: 30,
    cancellationPolicy: policy.flexible,
    facts: { travel: 'Matara and Galle districts' },
    listings: [
      {
        key: 'l-bb-band',
        photos: ['band-drums', 'band-garden'],
        title: 'Five-piece band',
        summary: 'Baila, Sinhala classics and English hits.',
        basePrice: 95000,
        facts: { groupSize: 5, setLength: '3 hours', style: 'Live band' },
        gigs: [{ title: 'Reception set', price: 95000, inclusions: ['3 hours live', 'Sound system', 'MC'] }],
      },
      {
        key: 'l-bb-dj',
        photos: ['dj-laptop'],
        title: 'DJ',
        summary: 'A DJ with sound and dance-floor lights.',
        basePrice: 45000,
        facts: { groupSize: 1, setLength: '4 hours', style: 'DJ' },
        gigs: [{ title: 'Reception set', price: 45000, inclusions: ['4 hours', 'Sound system', 'Lights'] }],
      },
      {
        key: 'l-bb-sound',
        photos: ['speakers'],
        title: 'Sound system',
        summary: 'Speakers, mixer and microphones with an operator, for your own band or speeches.',
        basePrice: 30000,
        facts: { groupSize: 1, setLength: 'Up to 8 hours', style: 'Sound hire' },
        gigs: [{ title: 'Full day hire', price: 30000, inclusions: ['Speakers for 300 guests', '4 microphones', 'Operator'] }],
      },
    ],
  },
];

