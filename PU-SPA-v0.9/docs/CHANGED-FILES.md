# PU-SPA v1.0: changed and new files

Base: the launched site (`PU-SPA-v0.9/site`, identical to our v0.9 build; nothing changed by hand).

## Website (`site/`), drop-in replacement for `PU-SPA-v0.9/site/`

| File | Status | What changed |
|---|---|---|
| `index.html` | modified | Absolute `og:image`/`twitter:image`, canonical and `og:url` (pu-spamassage.com) · `apiUrl` added to `window.PUSPA_CONFIG` (empty = fallback) · nav and footer "Reviews" link · Instagram prices in the static HTML (the no-JS baseline) plus a Waxing sub-group · `data-service-id` on booking links · booking form: **Therapist** field, field classes, live **price summary** · **Therapist offer** banner under the booking form · new **Client reviews** section · review `<dialog>` · loads `pricing.js`, `fallback-data.js` and `dynamic.js` before `main.js`. Fresha switch untouched. |
| `js/dynamic.js` | **new** | Loads data (fallback → cached → live), renders the menu, rituals, booking options, promo and reviews with `textContent`, price summary, WhatsApp message, review dialog and submission. |
| `js/pricing.js` | **new** | Price and discount maths, money format, WhatsApp message text (twin of `Logic.gs`). |
| `js/fallback-data.js` | **new** (generated) | Built-in price list used without, or before, the live API. Regenerate with `node tools/build-fallback.js`. |
| `js/main.js` | modified | The form submit moved to dynamic.js (the tick animation is kept) · preselect moved to dynamic.js · thumbnails, reveals, tilt, magnetic buttons, Fresha links and Lenis anchors now also work on content rendered later (`puspa:rendered` event) · treatment preview uses event delegation · scrolling pauses while the review dialog is open. |
| `css/styles.css` | modified (appended) | v1.0 block: waxing sub-header, multi-price rows, price summary, therapist offer banner, reviews grid and summary, review dialog and star input, mobile form layout (guests full width, date + time side by side), reduced-motion rules. Existing rules untouched. |
| `robots.txt`, `sitemap.xml` | modified | `{{DOMAIN}}` → `pu-spamassage.com`. |
| everything else | unchanged | Assets, fonts, icons, 404 page, manifest, Lenis. |

## Backend (`apps-script/`), all new

| File | Purpose |
|---|---|
| `Code.gs` | `doGet` (`?api=public`, `?api=health`, otherwise the admin page) and `doPost` (review submission only) · cache · sheet helpers |
| `Logic.gs` | Pure, unit-tested logic: validation, sanitising, formula-injection guard, pricing, public payload |
| `Admin.gs` | Admin server functions, each guarded by `requireAdmin_()` (ADMIN_EMAILS) and the write lock + cache clear |
| `Setup.gs` | `setup()` (tabs, headers, Plain-text columns, validation, seed), Sheet menu, `onEdit` cache clear |
| `Seed.gs` | Starting data: Instagram prices, the two therapists, settings |
| `Admins.html` | Mobile-friendly dashboard: Treatments, Therapists (+ Price checker), Reviews, Settings. The HTML file is named `Admins.html` because Apps Script won't let it share a name with `Admin.gs`. |
| `appsscript.json` | V8, Australia/Sydney, OAuth scopes |

## Docs (`docs/`), all new
New: `IMPLEMENTATION-PLAN.md`, `SETUP.md`, `TESTING.md`, `OWNER-GUIDE.md`, `LAUNCH-CHECKLIST.md`, `CHANGED-FILES.md`.
Updated: `README.md` (v1.0 intro; domain and share-image steps marked done), `CHANGELOG.md` (v1.0 entry). Everything else in `docs/` (credits, licences, brand, image prompts, original data) is unchanged from v0.9.

## Tests and tools (optional to commit)
`tests/logic.test.js`, `tests/backend.test.js`, `tests/gas-fake.js`, `tests/e2e.js`, `tools/build-fallback.js`, `tools/gs-loader.js`.

## Private, never commit
`PRIVATE-SETUP-VALUES.md` (listed in `.gitignore`).
