import type { ChatEvent, ChatVendor, schemas, VendorCategory, VendorResult } from '@wedding/shared';
import type { z } from 'zod';
import type { Repos } from '../../repos';

/** Both kinds of answer, built-in and model, read the site through these. Anonymous access only. */
export type Emit = (event: ChatEvent) => void;
export type Search = z.input<typeof schemas.CatalogQuery>;

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
export const longDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
export const lkr = (n: number) => `LKR ${Math.round(n).toLocaleString('en-LK')}`;

const toCard = (v: VendorResult): ChatVendor => ({
  slug: v.slug, name: v.businessName, category: v.category, area: v.area, coverImageUrl: v.coverImageUrl, priceFrom: v.fromPrice, ratingAvg: v.ratingAvg, ratingCount: v.ratingCount,
});

export async function searchVendors(repos: Repos, q: Search): Promise<{ total: number; vendors: VendorResult[]; cards: ChatVendor[]; href: string }> {
  const all = await repos.catalog.search(q as z.output<typeof schemas.CatalogQuery>);
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]): [string, string] => [k, String(v)]));
  return { total: all.length, vendors: all.slice(0, 6), cards: all.slice(0, 4).map(toCard), href: `/vendors${params.size ? `?${params}` : ''}` };
}

export const PAGES = {
  vendors: { label: 'Browse vendors', href: '/vendors' },
  packages: { label: 'See packages', href: '/packages' },
  start_planning: { label: 'Start planning', href: '/signup' },
  my_wedding: { label: 'Open my wedding', href: '/plan' },
  list_my_business: { label: 'List my business', href: '/signup?as=vendor' },
  account: { label: 'Account settings', href: '/account' },
} as const;
export type PageName = keyof typeof PAGES;

/** What the site does, in the words couples see. Keep this in step with how booking really works. */
export const HOW_IT_WORKS = {
  booking:
    'Pick your wedding date and choose vendors who are free that day. Asking for a booking holds the date for you. An agent from our team takes your wedding and sends each request on, and the vendor has 24 hours to answer. Once they accept, you pay the advance and the booking is confirmed.',
  payment:
    'You pay an advance after the vendor accepts, and the balance later. Your wedding page shows the exact amounts and the ways to pay that are open right now: card, bank transfer or through your agent. Never pay a vendor outside the site before the booking is confirmed.',
  cancel:
    'You can cancel a booking from your wedding page. Each vendor has their own cancellation policy. It is on their page, and your booking keeps the version you agreed to. Refunds follow that policy.',
  declined: 'If a vendor declines or does not answer within 24 hours, your agent looks for someone else who is free on your date and asks them for you.',
  agent: 'Every wedding gets an agent from our team. They send your requests on, find backups, and help with anything urgent. You can message them from your wedding page.',
  outside: 'If you want someone who is not on the site, add a custom request on your wedding page and your agent will try to arrange it.',
  vendor: 'Create a business account, add your listings with photos and prices, and set a cancellation policy. Our team checks every business before it goes live. After that, requests arrive in your workspace and you have 24 hours to answer each one.',
  nekath: 'An astrologer works out your Nekath, the auspicious times for the day. Once you have them, add them to the timeline on your wedding page so your vendors and agent can plan around them.',
  price: 'Prices are set by each vendor and shown on their page. Some are a flat price, and venues and caterers often charge per guest.',
  free: 'Browsing and planning cost nothing. You only pay for the vendors you book.',
} as const;

export const CATEGORY_WORDS: Record<VendorCategory, { name: string; match: RegExp }> = {
  venue_hotel: { name: 'venues and hotels', match: /\b(venues?|hotels?|halls?|ballrooms?|receptions?|banquets?|places?)\b|හෝටල්|උත්සව ශාලා|ශාලා/i },
  photography_video: { name: 'photographers', match: /\b(photo\w*|video\w*|camera\w*|drone|album)\b|ඡායාරූප|වීඩියෝ/i },
  planner_decor: { name: 'planners and decorators', match: /\b(planners?|decor\w*|flowers?|florists?|poruwa|setty?back|stage)\b|පෝරුව|මල්|සැරසිලි/i },
  wedding_car: { name: 'wedding cars', match: /\b(cars?|vehicles?|limo\w*|transport|benz)\b|රථ|වාහන/i },
  cake_food: { name: 'cakes and caterers', match: /\b(cakes?|cater\w*|food|buffet|menus?|sweets)\b|කේක්|කෑම/i },
  astrologer: { name: 'astrologers', match: /\b(astrolog\w*|nekath\w*|nakath\w*|horoscopes?|auspicious)\b|නැකැත්|නැකත|ජ්‍යොතිෂ/i },
  dance_music: { name: 'dancers and musicians', match: /\b(danc\w*|music\w*|bands?|djs?|drumm?\w*|kandyan|singers?|ashtaka|jayamangala)\b|නැටුම්|සංගීත|බෙර/i },
  bridal_wear: { name: 'bridal and groom wear', match: /\b(bridal|dress\w*|sarees?|osariya|suits?|make ?up|salons?|jewel\w*)\b|මනාලිය|ඇඳුම්|සාරි/i },
  invitations: { name: 'invitations', match: /\b(invitations?|invites?|wedding cards?)\b|ආරාධනා/i },
  other_services: { name: 'other services', match: /(?!)/ },
};
