# PatoPro platform (many businesses, one app)

One codebase runs two ways, chosen in `backend/.env`:

| `PATOPRO_MODE` | Used for | Data |
|---|---|---|
| `single` (default) | PP Timber, Dablos, Metro… on their own domains | one database |
| `platform` | patopro.shezoni.com/&lt;business&gt; | a central database + one database per business |

Code never checks the mode. It asks:

- `business()` – the current business: `name()`, `state()`, `canWrite()`, `daysLeft()`, `toArray()`.
- `plan()` – its package: `allows('voice')`, `limit('users')`, `ensureWithin('users', $count)`.

Platform-only code lives in `backend/app/Platform/` and `backend/database/migrations/platform/`.

## Step 1

- **Central tables:** `platform_plans` (packages) and `platform_businesses` (address, owner, package, database, trial/paid dates).
- **Business switch:** every API request on the platform carries `X-Business: <slug>` (or `?business=<slug>` for gateway callbacks). The API then uses that business's database, cache folder and file folders.
- **Subscription state from the dates:** trial → active → grace (full use) → read-only (view, export, pay) → archived. Suspended is set by hand.
- **Read-only:** changes are refused with `402 SUBSCRIPTION_READ_ONLY`. Sign-in, reports, exports and payment still work.
- **Packages:** a module left out of a package is switched off like on the Modules screen. `feature:voice` and `feature:online_shop` guard the voice and shop routes. Users, branches and products are counted against the package's limits.
- **Single mode:** the same limits can be set in `.env` (`PATOPRO_FEATURES`, `PATOPRO_LIMIT_*`). By default everything is allowed with no limits, so existing installs do not change.
- **New endpoint:** `GET /api/v1/business` – the business, its state and its package (for banners and menus).

## Step 2: sign-up, backend

- **Packages:** Starter 10,000 · Msingi 15,000 · **Biashara 35,000 (most popular)** · Professional 55,000 · Premium 75,000 TSh a month (a year = 10 months). All have a 14-day free trial.
- **Sign-up API (`/api/v1/platform/…`):**
  - `GET plans`
  - `POST signup/check-address`
  - `POST signup` (sends an SMS code)
  - `POST signup/{id}/resend`
  - `POST signup/{id}/verify`
  - `GET signup/{id}`
- **Setting up a new business:**
  1. The database is created through the DirectAdmin API.
  2. It is filled by copying the **template database**, which takes seconds.
  3. The owner becomes the administrator.
  4. A welcome SMS is sent.
  If the setup is slow or fails, `platform:provision` (every minute) finishes it.
- **Owners sign in with their phone number,** typed any common way (0712…, 255712…, +255…). This works on single installs too.
- **One cron line:** it runs the platform's own tasks, then each business's tasks in a separate process.

## Step 3 (this release): the website

One website build serves both kinds of install. The platform is switched on by `PATOPRO_MODE=platform` in **frontend/.env** (as well as in backend/.env).

- **Addresses:** `patopro.shezoni.com/<business>/…` opens that business's pages. `proxy.ts` reads the business from the address and passes it to the API.
  - Every link and page change keeps the address: `components/ui/Link.tsx` and `lib/navigation.ts` replace `next/link` and Next's `useRouter`/`usePathname`.
  - So do API calls and downloads (`lib/base.ts`).
- **Each business stays separate in one browser:** its sign-in cookie lives under its own address, and so does what the browser remembers (user, branch, till cart, shop basket).
- **The platform's own pages:** `/` (home with the packages, Biashara marked "Most popular"), `/pricing` and `/signup`. Sign-up goes: details with a live address check → SMS code → preparing → ready, with a link to the business.
- **For a business:**
  - **Package & payment page** (`/admin/billing`, menu: Administration): the packages, AzamPay/Snippe payment by USSD push, and the payment history.
  - **Banner** in the last 7 days of a trial or package, during grace, and while read-only, with "Pay now".
- **A business page opened without the business** (`/admin`) goes to the business used last in that browser, or to the platform home.
- **Links the API builds** (shared invoices, QR codes, password reset, delivery tracking) use the business address.
- **Own domains:** nothing changes. Same cookies, links, storage names and menu, and the platform pages answer 404.

## Step 4: paying for packages, backend

- **Gateways:**
  - **AzamPay** through the SHEZONI payment service (the same as for domains, hosting and SMS), using the `AZAMPAY_*` keys.
  - **Snippe**, using the `SNIPPE_*` keys.
- **The Software Engineer chooses which gateways are offered:**
  ```bash
  php artisan platform:billing                               # show
  php artisan platform:billing --enable=snippe --default=azampay --choice=no
  php artisan platform:billing --disable=snippe
  ```
  With `--choice=no`, businesses pay only with the default gateway. With `--choice=yes`, they choose among the offered ones.
- **Business API, while signed in (`/api/v1/platform/billing…`):**
  - `GET billing`: state, packages, gateways and networks, past payments.
  - `POST billing/pay`: sends the USSD push.
  - `GET billing/payments/{number}`: the page asks this until the payment is settled.

  These also work while a business is read-only.
- **Callbacks:**
  - AzamPay: `/api/v1/platform/webhooks/azampay/<AZAMPAY_CALLBACK_SECRET>`. The secret is in the address, as in the SHEZONI hosting portal.
  - Snippe: `/api/v1/platform/webhooks/snippe` (signed).

  Every payment is **checked with the gateway** before it counts, whatever the callback says.
- **Networks for AzamPay:** detected from the number: Airtel (068/069/078), Tigo / Mixx by Yas (065/067/071/077) and HaloPesa (061/062). M-Pesa numbers are refused with a clear message.
- **When a payment is confirmed:**
  - The package is extended by 1 month, or 12 for yearly. Yearly costs 10 months' price.
  - It counts from the end of the current paid or trial period, so paying early loses no days. If the business has already expired, it counts from today.
  - A receipt goes by SMS.
- **Cash or bank payments:**
  ```bash
  php artisan platform:pay duka-la-juma --plan=biashara --cycle=yearly --note="CRDB 123"
  ```
- **Scheduled tasks:**
  - **Every 5 minutes:** payments still waiting are checked with their gateway, and expire after 30 minutes.
  - **Daily at 09:00:** SMS reminders 7, 3 and 1 days before the end, on the last day, and once when the business becomes read-only.

Not yet: mobile phone sign-in (step 5).

## The PatoPro Console (patopro.shezoni.com/console)

The Software Engineer's own screens. It has its own sign-in, separate from every business, and only works in platform mode. It uses its own cookie, `pp_console`, and its own tables: `platform_admins`, `platform_admin_tokens` and `platform_audit`.

- **Sign-in:** email and password, then a 6-digit code by SMS (when a phone is set) and email. The sign-in lasts 12 hours (`PLATFORM_CONSOLE_SESSION_HOURS`).
  - If neither SMS nor email works, set `PLATFORM_CONSOLE_TWO_STEP=false` for a while.
  - First user: `php artisan platform:admin:create --name="…" --email=… --phone=…` (the password is asked for).
  - Forgotten password: `php artisan platform:admin:password you@shezoni.com`.
- **Dashboard:** businesses by state, money received, monthly recurring income, trials ending, overdue businesses and setup problems.
- **Businesses:** search and filter. For one business you can:
  - give free days;
  - change the package;
  - record a cash or bank payment (it extends the package and sends an SMS receipt);
  - suspend and resume;
  - retry a failed setup;
  - message the owner;
  - edit the contact details;
  - switch single features on or off for that business only, on top of its package (saved as `meta.feature_overrides`);
  - **open the business** to see what its people see: *view only* (nothing can be changed), or *view and fix* (owners only).
    - You come in as a hidden Software Engineer user of that business (`shezoni-console-<id>`), with a 2-hour sign-in.
    - The visit is hidden from the business's activity log, audit trail, sign-in history and user list.
    - The visit and every change made during it are recorded in the Console's **Activity**.

  Its page also shows use against the package limits, read from the business's own database.
- **Payments:** every payment, with filters, and **Check now** for one that is still waiting.
- **Packages** (owners): prices, trial days, limits, what is included, "Most popular" (only one package), sold or hidden.
- **Settings:** the payment gateways (owners), whether SMS and email are working, and your own password.
- **Console users** (owners): add SHEZONI staff as *staff* (businesses and payments) or *owner* (everything).
- **Activity:** every sign-in and change, with who made it.

## Commands (platform mode)

```bash
php artisan platform:install                      # central tables + example packages (edit their prices!)
php artisan platform:business:create duka-la-juma "Duka la Juma" --plan=biashara --owner="Juma Mussa" --phone=0712345678
php artisan platform:template                     # create/refresh the template new businesses are copied from
php artisan platform:provision                    # finish setups that did not complete (the scheduler runs it)
php artisan platform:list                         # businesses, package, state, end date
php artisan platform:billing                      # which payment gateways are offered
php artisan platform:pay <business> --cycle=…     # record a cash/bank payment
php artisan platform:reminders --dry-run          # see which reminders would go out today
php artisan platform:admin:create --email=…       # a PatoPro Console sign-in (first one: owner)
php artisan platform:admin:password <email>       # new Console password / switch a Console user back on
php artisan platform:migrate                      # central + every business (deploy.sh runs this)
php artisan platform:run schedule:run             # scheduled tasks for every business (the one cron line)
php artisan platform:run cache:clear --business=duka-la-juma
PATOPRO_BUSINESS=duka-la-juma php artisan tinker  # any command for one business
```

Run the same create command again if a setup failed (for example the database did not exist yet).

## Setting up patopro.shezoni.com (when we get there)

1. **In DirectAdmin → MySQL**, create:
   - the central database and its user;
   - one "business" database (for example `shezonic_ppbiz`) with its user. That user is then given every business database.
2. **In DirectAdmin → Login Keys**, create a key that allows only `CMD_API_DATABASES`. Put it in `DIRECTADMIN_LOGIN_KEY`.
3. **Copy the code:** `git clone … ~/platform`.
   - In `backend/.env`: `PATOPRO_MODE=platform`, the `PLATFORM_*` lines (see `.env.example`), and `DB_DATABASE` = the central database.
   - In `frontend/.env`: `PATOPRO_MODE=platform`, `API_URL`, `APP_URL=https://patopro.shezoni.com`.
4. **Install:** `php artisan platform:install`, then `php artisan platform:template`.
5. **Cron:** one line for the whole platform. `PHP_BINARY` makes the tasks it starts use the same PHP:
   `* * * * * cd /home/shezonic/platform/backend && PHP_BINARY=/home/shezonic/bin/php /home/shezonic/bin/php artisan schedule:run >> storage/logs/cron.log 2>&1`

## Tests

```bash
php artisan test --filter=Platform
```
`SingleModeTest` proves single installs are unchanged. `PlatformModeTest` runs four businesses on separate SQLite files and checks:
- each business reads only its own database;
- packages switch modules on and off and enforce limits;
- grace and read-only work;
- a suspended business is closed.
