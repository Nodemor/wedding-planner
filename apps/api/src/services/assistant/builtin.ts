import { AREAS, type VendorCategory } from '@wedding/shared';
import type { Repos } from '../../repos';
import { CATEGORY_WORDS, HOW_IT_WORKS, lkr, longDate, PAGES, searchVendors, today, type Emit, type PageName } from './site';

// Answers without any outside service: it finds the category, date, area and budget in what the
// person typed, searches the real catalogue, and knows how booking works.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number): string | null => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
};

/** 2027-02-14, 14/02/2027, 14 Feb, February 14th 2027. Without a year it means the next one coming. */
export function findDate(text: string, now = today()): string | null {
  const isoLike = /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/.exec(text);
  if (isoLike) return iso(+isoLike[1]!, +isoLike[2]!, +isoLike[3]!);
  const slashed = /\b(\d{1,2})[/.](\d{1,2})[/.](20\d\d)\b/.exec(text);
  if (slashed) return iso(+slashed[3]!, +slashed[2]!, +slashed[1]!);
  const month = `(${MONTHS.join('|')})[a-z]*\\.?`;
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}(?:,?\\s+(20\\d\\d))?\\b`, 'i').exec(text);
  const monthFirst = new RegExp(`\\b${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?\\b`, 'i').exec(text);
  const [day, name, year] = dayFirst ? [dayFirst[1], dayFirst[2], dayFirst[3]] : monthFirst ? [monthFirst[2], monthFirst[1], monthFirst[3]] : [];
  if (!day || !name) return null;
  const m = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  if (year) return iso(+year, m, +day);
  const thisYear = iso(+now.slice(0, 4), m, +day);
  return thisYear && thisYear < now ? iso(+now.slice(0, 4) + 1, m, +day) : thisYear;
}

/** "under 150,000", "below 1.5 lakhs", "max 80k", "budget is Rs 200000" */
export function findBudget(text: string): number | null {
  const m = /(?:under|below|less than|max(?:imum)?|up to|within|budget(?: of| is)?|around|rs\.?|lkr)\s*(?:rs\.?|lkr)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakhs?|laks?|million|mn|m)?\b/i.exec(text);
  if (!m) return null;
  const n = Number(m[1]!.replace(/,/g, ''));
  const unit = m[2]?.toLowerCase() ?? '';
  const value = n * (unit === 'k' ? 1000 : unit.startsWith('la') ? 100_000 : unit ? 1_000_000 : 1);
  return value >= 1000 ? value : null;
}
const findCategory = (text: string) => (Object.keys(CATEGORY_WORDS) as VendorCategory[]).find((c) => CATEGORY_WORDS[c].match.test(text)) ?? null;
const findArea = (text: string) => AREAS.find((a) => new RegExp(`\\b${a}\\b`, 'i').test(text)) ?? null;

const TOPICS: { match: RegExp; text: string; links: PageName[] }[] = [
  { match: /\b(list|register|join|add|sell)\b.*\b(business|service|vendor|hall|shop)\b|\b(i am|i'm|we are)\b.*\b(vendor|photographer|florist|caterer)\b/i, text: HOW_IT_WORKS.vendor, links: ['list_my_business'] },
  { match: /\b(cancel\w*|refunds?|money back|postpone)\b/i, text: HOW_IT_WORKS.cancel, links: ['my_wedding'] },
  { match: /\b(declin\w*|reject\w*|says? no|not answer|no reply|backup)\b/i, text: HOW_IT_WORKS.declined, links: [] },
  { match: /\b(pay\w*|advance|deposit|card|bank|transfer|instal?ments?)\b/i, text: HOW_IT_WORKS.payment, links: ['my_wedding'] },
  { match: /\b(not on (the|this) site|someone else|own vendor|custom)\b/i, text: HOW_IT_WORKS.outside, links: ['my_wedding'] },
  { match: /\b(agents?|human|person|talk to|call|contact|whatsapp|phone|help desk|support)\b/i, text: HOW_IT_WORKS.agent, links: ['start_planning'] },
  { match: /\b(password|sign ?in|log ?in|account)\b/i, text: 'Sign in at the top of the page. If you forgot your password, choose “Forgot your password?” there. You can change your details, password and messages in account settings.', links: ['account'] },
  { match: /\b(free|fees?|charge|commission)\b/i, text: HOW_IT_WORKS.free, links: ['vendors'] },
  { match: /\b(how|work\w*|steps?|process|start|begin|book\w*)\b/i, text: HOW_IT_WORKS.booking, links: ['start_planning', 'vendors'] },
  { match: /\b(price\w*|costs?|how much|expensive|cheap\w*|budget)\b/i, text: HOW_IT_WORKS.price, links: ['vendors', 'packages'] },
];
const QUESTION = /\b(how|what|when|why|can i|do i|is it|does|explain|mean\w*)\b/i;

export async function answerBuiltIn(repos: Repos, messages: { role: string; text: string }[], emit: Emit): Promise<void> {
  const said = messages.filter((m) => m.role === 'user').map((m) => m.text);
  const last = said.at(-1)!;
  const links = (names: PageName[]) => names.length && emit({ type: 'links', links: names.map((n) => PAGES[n]) });
  // What they told us earlier still counts: "wedding cars", then "on 14 February".
  const remembered = <T,>(find: (text: string) => T | null) => said.toReversed().map(find).find((v) => v !== null) ?? null;

  const category = findCategory(last);
  const dateNow = findDate(last);
  const budgetNow = findBudget(last);
  const areaNow = findArea(last);
  const topic = TOPICS.find((t) => t.match.test(last));

  if (dateNow && dateNow < today()) return emit({ type: 'text', text: `${longDate(dateNow)} has passed. Which date are you planning for?` });

  if (/\b(packages?)\b/i.test(last)) {
    const packages = (await repos.packages.list()).filter((p) => p.isPublished);
    emit({ type: 'text', text: packages.length ? `We have ${packages.length === 1 ? 'one ready-made package' : `${packages.length} ready-made packages`}: ${packages.map((p) => (p.price ? `${p.title} (${lkr(p.price)})` : p.title)).join(', ')}. You can book one in a single step and still change vendors.` : 'There are no ready-made packages right now. You can put your own together from the vendors.' });
    return void links(packages.length ? ['packages'] : ['vendors']);
  }
  if (category === 'astrologer' && QUESTION.test(last) && !dateNow) {
    emit({ type: 'text', text: HOW_IT_WORKS.nekath });
  } else if (topic && QUESTION.test(last) && !dateNow && !budgetNow && !(category && /how much|price|cost/i.test(last))) {
    // "How do I pay the photographer?" is about paying, not a search for photographers.
    emit({ type: 'text', text: topic.text });
    return void links(topic.links);
  }

  const wanted = category ?? (dateNow || budgetNow || areaNow ? remembered(findCategory) : null);
  const date = dateNow ?? remembered(findDate);
  const future = date && date >= today() ? date : undefined;

  if (wanted) {
    const query = { category: wanted, date: future, area: areaNow ?? remembered(findArea) ?? undefined, maxPrice: budgetNow ?? remembered(findBudget) ?? undefined };
    let found = await searchVendors(repos, query);
    const name = CATEGORY_WORDS[wanted].name;
    const day = future ? ` on ${longDate(future)}` : '';
    const where = query.area ? ` in ${query.area}` : '';
    const under = query.maxPrice ? ` for ${lkr(query.maxPrice)} or less` : '';
    if (found.total) {
      emit({ type: 'text', text: `${found.total === 1 ? 'One match' : `${found.total} matches`} for ${name}${where}${under}${future ? `, free${day}` : ''}.${future ? '' : ' Tell me your wedding date and I will only show who is free.'}` });
      return emit({ type: 'vendors', vendors: found.cards, href: found.href });
    }
    if (query.area || query.maxPrice) {
      found = await searchVendors(repos, { category: wanted, date: future });
      if (found.total) {
        emit({ type: 'text', text: `Nobody matches for ${name}${where}${under}${day}. These are the closest:` });
        return emit({ type: 'vendors', vendors: found.cards, href: found.href });
      }
    }
    emit({ type: 'text', text: `No ${name} are open for booking${day} right now. Your agent can look outside the site for you: add a custom request on your wedding page.` });
    return void links(['start_planning']);
  }
  if (dateNow) {
    const free = (await repos.catalog.categories(dateNow)).filter((c) => c.isOpen && c.freeCount);
    emit({ type: 'text', text: free.length ? `On ${longDate(dateNow)} these are free: ${free.map((c) => `${CATEGORY_WORDS[c.category].name} (${c.freeCount})`).join(', ')}. Which would you like to see?` : `Nobody is free on ${longDate(dateNow)}. Do you have another date?` });
    return emit({ type: 'links', links: [{ label: 'See everyone free that day', href: `/vendors?date=${dateNow}` }] });
  }
  if (topic) {
    emit({ type: 'text', text: topic.text });
    return void links(topic.links);
  }
  if (/^\W*(hi|hello|hey|ayubowan|good (morning|afternoon|evening)|vanakkam|ආයුබෝවන්|හෙලෝ|வணக்கம்)\b|^\s*(ආයුබෝවන්|හෙලෝ|வணக்கம்)/i.test(last)) {
    return emit({ type: 'text', text: 'Ayubowan! Tell me your wedding date and what you are looking for, like “photographers on 14 February”, and I will show you who is free.' });
  }
  if (/\b(thanks?|thank you|bye|great|perfect|sthuthi)\b|ස්තුති/i.test(last)) return emit({ type: 'text', text: 'You are welcome. I am here if anything else comes up.' });
  emit({ type: 'text', text: 'I am not sure about that one. I can find vendors by type, date, area and budget, and explain how booking, paying and cancelling work.' });
  links(['vendors', 'start_planning']);
}
