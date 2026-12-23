# Wedding Platform

A wedding planning marketplace for Sri Lanka, launching in **Matara**. Couples pick a date and see which halls, photographers, cars, cake makers, astrologers, dancers, DJs, bands and sound systems are free that day. A local agent coordinates each wedding, and every vendor answers within 24 hours.

If a couple wants someone who is not on the site, such as a designer they follow, they ask for that person in their plan. The agent calls them, agrees a price and adds them to the wedding.

## Start it

You need Node 22 or newer. No Docker, no database to install, no `.env`.

```bash
npm install
npm run dev        # site on http://localhost:3000, API on http://localhost:4000
```

The first start creates an embedded Postgres database in `apps/api/.data` and fills it with demo vendors, weddings and bookings. The sign-in page has a button for each demo account. The password is `wedding-demo` for all of them.

| Account | Opens |
| --- | --- |
| `couple@wedding.test` | `/plan`: bookings, custom requests, checklist, the day, messages |
| `vendor@wedding.test` | `/studio`: requests, calendar, listings, photos, profile |
| `agent@wedding.test` | `/admin/weddings`: claims and runs weddings |
| `admin@wedding.test` | `/admin`: the full admin panel |

To start again with fresh demo data, stop the app and delete `apps/api/.data`.

## What is in it

**Public site**: the home page with the scroll film, a date desk that reads the vendors' real calendars, vendor search by date, category, area and price, vendor pages with a calendar per hall, car or photographer, and packages that request every vendor at once.

**Couple's plan**: booking requests, an oil lamp with one flame per kind of vendor that lights as each is confirmed, a checklist, a timeline for the day, messages with the agent and each vendor, and custom requests.

**Vendor studio**: accept or decline requests, block dates, edit listings, photos and prices, and approve changes suggested by the team.

**Admin panel**

| Page | For |
| --- | --- |
| Overview | what needs attention now, money, weddings by month |
| Weddings | assign or claim, swap in backups, arrange custom requests, talk to the couple |
| Bookings, Payments | record advances, balances and refunds, collect commission |
| Vendors | verify, send back, pause, set commission, feature, manage portfolios |
| Packages, Categories, Reviews | build packages, open or close categories, remove reviews |
| People | change roles |

Agents see weddings, bookings and vendors. The rest is for admins.

## How it is built

| Part | Tech |
| --- | --- |
| `apps/web` | Next.js (App Router), TypeScript, Tailwind CSS v4 |
| `apps/api` | Express 5, TypeScript, Zod |
| `packages/shared` | enums, models and request schemas used by both |
| `supabase/migrations` | the SQL schema: tables, row-level security, booking functions |
| `e2e` | Playwright tests |
| `deploy`, `.github/workflows` | the server setup and automatic updates |
| `nginx`, `docker-compose.yml` | the same in Docker, optional |

```
browser ──► Next.js ──► Express ──► Postgres
        cookie      token       row-level security as the signed-in person
```

The browser only talks to Next.js. The session is an httpOnly cookie, and `/bff/*` passes calls on to the API. The API runs every query inside a transaction as the signed-in user, so Postgres itself decides what they can see and change.

**Database**: the embedded one (PGlite) is for development. Production uses any Postgres server through `DATABASE_URL`. Migrations run when the API starts.

**Motion**

| Library | Used for |
| --- | --- |
| GSAP with ScrollTrigger, SplitText, DrawSVG | the hero film, headline reveal, line drawings that follow the scroll |
| Three.js | the wax-sealed invitation and the lights around it. Loaded only when that section is near |
| Motion | component interactions: tabs, dialogs, the category gallery, calendars |
| Anime.js | the lamp flames |
| Lenis | smooth wheel scrolling. Touch stays native |

Everything has a still version for people who ask their device to reduce motion. All ornaments (Liyawela, betel leaf, moonstone, oil lamp, category scenes) are drawn as SVG in `apps/web/src/components/art`.

The category gallery, package card, hold button and star rating are adapted from [React Bits](https://reactbits.dev). Its licence (MIT with the Commons Clause) allows use inside a site, but not selling the components themselves.

**Writing style**: short sentences in sentence case, no em or en dashes in the interface.

## Booking flow

```
requested ──(agent takes the wedding)──► pending_vendor ──► accepted ──(advance paid)──► confirmed ──► completed ──► review
                                              │
                                              └─ declined or expired ──► agent swaps in a backup
```

- **No double booking.** A unique index covers every live booking for a listing and date, from the first request. If two couples ask at the same moment, the database gives it to one and the other gets `409 listing_already_booked`.
- **24 hours.** Requests a vendor does not answer expire by themselves (`ENABLE_JOBS`).
- **Money.** The booking is confirmed when the full advance is recorded. Commission is then added as pending (10% by default, set per vendor by an admin).
- **Cancellation policy.** Vendors need one before they can be verified, and each booking keeps the copy the couple saw.
- **Custom requests.** Only the agent or an admin can say who was arranged and for how much. These are not bookings: no calendar, no commission.
- **Portfolio edits.** Vendors' own edits go live at once. Edits suggested by the team wait for the vendor.

## Roles

| Role | Can |
| --- | --- |
| `customer` | plan weddings, request and cancel bookings, ask for custom requests, review completed bookings |
| `vendor` | run their businesses, calendars and requests |
| `agent` | claim and run weddings, swap vendors, record payments, suggest portfolio edits |
| `admin` | everything |

Signing up can only create a couple or a vendor. An admin gives out the other two roles under People. The rules live in Postgres: row-level security on every table, functions for each booking step, and triggers for the rest.

## API

Base path `/api/v1`, with `Authorization: Bearer <access token>`. Errors look like `{ "error": { "code", "message", "details" } }`. Request bodies are defined in `packages/shared/src/schemas.ts`.

| Path | |
| --- | --- |
| `/auth/signup`, `/auth/login`, `/auth/refresh` | accounts |
| `/me`, `/me/password`, `/me/notifications` | the signed-in person |
| `/catalog/categories`, `/catalog/vendors`, `/catalog/vendors/:slug` | public search, no contact details |
| `/vendors`, `/vendors/:id/listings`, `/vendors/:id/edits`, `/portfolio-edits` | vendor profiles |
| `/listings/:id`, `/listings/:id/media`, `/listings/:id/gigs`, `/listings/:id/availability` | what they offer and when |
| `/weddings`, `/weddings/:id/{tasks,timeline,messages,custom-requests,package,assign-agent}` | plans |
| `/bookings`, `/bookings/:id/{respond,swap,cancel,complete,payments,review}` | bookings |
| `/packages`, `/uploads` | packages and photos |
| `/admin/*` | overview, users, payments, categories, reviews |

## Tests

```bash
npm run typecheck
npm test            # schemas, database rules and API routes on an in-memory Postgres
npm run test:e2e    # browser tests on a production build, with their own ports and database
```

The browser tests use the Chrome installed on your computer. Stop nothing first: they run next to `npm run dev`.

## Go live on a VPS

The site runs on Ubuntu with nginx, Node.js and Postgres, next to any other sites on the same server. Every push to `main` goes live by itself:

```
git push ──► GitHub Actions: types, tests, browser tests ──► the server sees the green commit ──► builds it ──► switches over
                      │ fails                                  (checks every minute)                 │ does not start
                      └─ nothing changes                                                             └─ goes back to the last version
```

The server asks GitHub, so GitHub holds no server password. The repository has to stay public for this.

**Set up once**

1. Add a DNS **A record** for the subdomain that points to the server's IP.
2. On the server:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/Nodemor/wedding-planner/main/deploy/setup-vps.sh -o setup-wedding.sh
   sudo bash setup-wedding.sh --domain wedding.example.com --email you@example.com
   ```

3. Sign up on the site with your own email, then make yourself the first admin:

   ```bash
   sudo bash /var/www/wedding-platform/repo/deploy/make-admin.sh you@example.com
   ```

The site starts empty, with no demo data. The setup adds its own user, database, services and nginx site and leaves the other sites on the server alone. It is safe to run again.

**Look after it**

| | |
| --- | --- |
| What was deployed | `cat /var/lib/wedding-platform/deploy/deploy.log` |
| Logs | `journalctl -u wedding-api -u wedding-web -f` |
| Pause updates | `sudo systemctl stop wedding-deploy.timer` |
| Back up now | `sudo systemctl start wedding-backup` (also nightly, kept 14 days in `/var/backups/wedding-platform`) |
| Restore | the steps are at the top of `deploy/backup.sh` |
| Settings and secrets | `/etc/wedding-platform/`, never in the repository |
| Change the site's name | edit `/var/lib/wedding-platform/deploy/app-name`, then push or redeploy with `FORCE=1` |

After changing files in `deploy/systemd`, run `setup-vps.sh` again. The nginx site is only written once, so certbot's changes stay.

**Docker instead**: `docker-compose.yml` runs the same parts in containers on an empty server. Copy `.env.example` to `.env`, fill it in and run `docker compose up -d --build`.

**Supabase instead**: set `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and push the schema with `npx supabase link` and `npx supabase db push`. Accounts then live in Supabase Auth. This path has not been tried on a live project yet.

## Not built yet

- **Online payments.** Agents record cash and bank transfers by hand. `record_payment()` is ready for a gateway webhook.
- **SMS, WhatsApp and email.** Notifications appear inside the site only, see `apps/api/src/services/notifier.ts`. Without email there is also no "forgot password".
- **Areas beyond Matara district.** The list is in `packages/shared/src/domain.ts`.
- **Bridal wear, invitations and other services** exist as categories but are closed. An admin opens them under Categories.
