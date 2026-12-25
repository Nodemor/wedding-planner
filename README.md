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

**Public site**: the home page with an araliya branch that opens to the pointer and butterflies that rest on it, a date desk that reads the vendors' real calendars, vendor search by date, category, area and price, vendor pages with a calendar per hall, car or photographer, and packages that request every vendor at once. Samanali, the chat assistant, answers questions and looks up who is free.

**Couple's plan**: booking requests, an oil lamp with one flame per kind of vendor that lights as each is confirmed, a checklist, a timeline for the day, messages with the agent and each vendor, custom requests, and paying by card or bank transfer.

**Vendor studio**: accept or decline requests, block dates, edit listings, photos and prices, and approve changes suggested by the team.

**Admin panel**

| Page | For |
| --- | --- |
| Overview | what needs attention now, money, weddings by month |
| Weddings | assign or claim, swap in backups, arrange custom requests, talk to the couple |
| Bookings, Payments | record advances, balances and refunds, check bank slips, collect commission |
| Vendors | verify, send back, pause, set commission, feature, manage portfolios |
| Packages, Categories, Reviews | build packages, open or close categories, remove reviews |
| People | change roles |
| Connections | keys for PayHere, email, WhatsApp and the assistant, bank and contact details |
| Activity | who did what, and which messages were sent |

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

## Connect payments, email, WhatsApp and the assistant

Everything works before any key is added: couples can be told how to pay by their agent, news appears inside the site, and the assistant uses its built-in answers. Add a key under **Admin → Connections** and that part switches on at once, with no restart. Each card has a test button where a test is possible.

| Connection | What to enter | Where it comes from |
| --- | --- | --- |
| PayHere | merchant ID, merchant secret, sandbox on or off | PayHere → Integrations. Add the site's domain there first. The site must be public on https, because PayHere confirms each payment by calling `/hooks/payhere` |
| Bank transfer | bank, branch, account name, account number | your own account. Couples upload the slip, and an agent or admin confirms it |
| Email | SMTP host, port, user, password, sender | your mail provider. This also turns on "Forgot password" |
| WhatsApp | phone number ID, access token, template name, language | Meta → WhatsApp Business Platform. Use a permanent system user token |
| Assistant | Claude API key, model, answers per day | Claude Console |
| Contact | WhatsApp number, email | shown in the footer and by the assistant |

WhatsApp only allows a business to write first with an approved template. Register one in the "Utility" category with this body:

```
Hello {{1}}, there is news about your wedding booking: {{2}}. See it here: {{3}} Thank you.
```

Keys are encrypted before they are stored and are never shown again. They can also be set as environment variables, with the names in `packages/shared/src/integrations.ts`.

In development there is also a **test payment** page that plays the part of the bank. It does not exist in production.

## Security

- Sign-in has rate limits, and accounts can turn on a second step with an authenticator app, with recovery codes. Turn it on for every admin account. If an admin loses both, run `sudo bash /var/www/wedding-platform/repo/deploy/reset-two-step.sh someone@example.com` on the server.
- Access tokens last 15 minutes. Changing the password or choosing "Sign out everywhere" ends the other sessions.
- Payment notices are accepted only with a valid signature, and once. An amount that does not match goes to an admin instead of confirming the booking.
- Pages are sent with a content security policy that allows only the site's own scripts.
- Money, role and settings changes are written to the activity log.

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
| `/auth/{signup,login,login/code,refresh,forgot,reset,password,sign-out-everywhere}` | accounts |
| `/me`, `/me/two-step`, `/me/notifications` | the signed-in person |
| `/catalog/categories`, `/catalog/vendors`, `/catalog/vendors/:slug` | public search, no contact details |
| `/vendors`, `/vendors/:id/listings`, `/vendors/:id/edits`, `/portfolio-edits` | vendor profiles |
| `/listings/:id`, `/listings/:id/media`, `/listings/:id/gigs`, `/listings/:id/availability` | what they offer and when |
| `/weddings`, `/weddings/:id/{tasks,timeline,messages,custom-requests,package,assign-agent}` | plans |
| `/bookings`, `/bookings/:id/{respond,swap,cancel,complete,payments,review}` | bookings |
| `/payments/{options,checkout,orders/:id,transfers}` | paying online and by bank transfer |
| `/hooks/payhere` | payment notices from PayHere |
| `/chat` | the assistant, streamed one JSON object per line |
| `/packages`, `/uploads` | packages and photos |
| `/admin/*` | overview, users, payments, categories, reviews, connections, activity |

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

- **Vendors' own photos.** The demo uses photos from Unsplash, credited on `/credits`. They do not show the vendors' real work.
- **Refunds through PayHere.** Refund in the PayHere portal, then record it on the booking.
- **SMS.** News goes by email and WhatsApp.
- **Areas beyond Matara district.** The list is in `packages/shared/src/domain.ts`.
- **Bridal wear, invitations and other services** exist as categories but are closed. An admin opens them under Categories.
