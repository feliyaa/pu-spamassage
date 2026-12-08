# PU-SPA v1.0: implementation plan

## 1. What was there (analysis of the launched site)

The launched repo `feliyaa/pu-spamassage` serves `PU-SPA-v0.9/site/` on Vercel (Root Directory `PU-SPA-v0.9/site`). Its site files are byte-identical to our v0.9 build, so no manual edits needed preserving.

| Path | Role |
|---|---|
| `site/index.html` | One-page site. Prices were hard-coded in three places: treatment rows, ritual cards and the booking `<select>`. `window.PUSPA_CONFIG` holds the Fresha switch. |
| `site/js/main.js` | Motion and UI (loader, reveals, Lenis, cursor, tilt, preview photos) plus the WhatsApp request form. |
| `site/css/styles.css` | All styles, plus the v0.9 palette. |
| `site/assets/...` | Fonts, AI images, icons, share image. |
| `docs/` | README, changelog, brand files. `docs/data/services.json` was an unused placeholder. |

## 2. Architecture

```
Visitor ──> Vercel (static site, free) ──GET ?api=public──> Apps Script "Public API" ──> Google Sheet (private)
   │                                    ──POST review────>            (Execute as: Me, Anyone)
   └──> WhatsApp (pre-filled message: treatment, duration, therapist, price, discount, final price)

Raden / Puspa ──Google sign-in──> Apps Script "Admin" web app ──> same Sheet
                                  (Execute as: user accessing, Anyone with Google account,
                                   every server function checks ADMIN_EMAILS)
```

* **One Apps Script project, two web-app deployments.** Both share the code and the Sheet.
  * The Public API runs as the owner, so anonymous visitors can read the private Sheet through it. It only exposes active services and staff, approved reviews (name, rating, text, date) and an allowlist of settings. Its only write is submitting a review, which is saved as `pending`.
  * The Admin app runs as the visiting user. Google's docs say `Session.getActiveUser().getEmail()` is blank in an "Execute as me" web app for users outside the owner's Workspace domain, which includes every personal Gmail account. Running Admin as the visitor makes the email reliable, so the `ADMIN_EMAILS` check works. As a second lock, only people the Sheet is shared with can write to it.
* **The Sheet is the single source of truth.** Admin saves write to it and clear the 5-minute server cache straight away. Editing the Sheet directly also clears the cache, through the `onEdit` trigger.
* **Fallback.** `site/js/fallback-data.js` holds a copy of the price list. It's generated from the same seed and code as the live API. The site renders it instantly, then swaps in live data. If the API is unset or unreachable, the site still works fully: booking, discounts and WhatsApp keep going. Reviews then say they can't be loaded, and the price box notes "Showing our standard price list". Returning visitors get their last good live copy from localStorage, kept for up to 7 days.
* **Cost.** Free tiers only: Google Sheets, Apps Script, Vercel Hobby and GitHub. No new dependencies or frameworks, and no build step.

## 3. Data model (Sheet tabs)

The spec's Services tab had a single duration and price per treatment. To support several lengths per treatment, those two fields moved into a child tab:

| Tab | Columns |
|---|---|
| **Services** | service_id, service_name, description, category (`massage`, `waxing`, `ritual`), active, sort_order, icon, image, badge |
| **ServiceOptions** | option_id, service_id, duration_minutes (blank = no set time, e.g. waxing), duration_label (optional), price, active, sort_order |
| **Staff** | staff_id, staff_name, position, discount_percentage, discount_enabled, active, sort_order |
| **Reviews** | review_id, customer_name, rating, review_text, created_at, moderation_status (`pending`, `approved`, `rejected`), moderated_at, moderated_by |
| **Settings** | setting_key, setting_value, notes. Public keys: whatsapp_number, promo_enabled, promo_text, reviews_enabled, price_note |

Why a separate options tab: a "60 or 90 minutes" treatment then stays one menu row with two prices. Name and description aren't repeated, and each booking-form option has a stable `option_id` for the price to come from. The owner never has to edit this tab by hand, because the dashboard edits a treatment and its prices together. `category` maps to where an item appears on the site: `massage` in the main menu, `waxing` in a "Waxing" sub-group of the menu, `ritual` in the Spa Packages cards. A ritual with `badge` text becomes the featured card.

## 4. Pricing rule (one implementation, two copies, tested against each other)

`final = round(price_cents × (100 − pct) / 100)`, where `pct = discount_percentage` only when `discount_enabled` is true. Otherwise it's 0, capped at 90. Money shows as whole dollars when exact (`$63`) and with cents otherwise (`$67.50`). `apps-script/Logic.gs` and `site/js/pricing.js` contain the same function, and the unit tests run both against the same cases. The admin **Price checker** gives the authoritative price straight from the Sheet, so a WhatsApp request can be checked against it.

## 5. Security

* **Admin:** every callable server function starts with `requireAdmin_()`, which compares the signed-in email to `ADMIN_EMAILS` after trimming and lowercasing both. Private helpers end in `_` and can't be called from the browser. The Sheet stays shared with the two admins only.
* **Public data:** active items and approved reviews only, no emails or moderation fields, and settings by allowlist.
* **Input:**
  * Every value is validated and cleaned: control and bidi characters stripped, length limits, numeric and range checks, and id/icon/image allowlists.
  * Text that starts with `= + - @` or a tab is stored with a leading apostrophe, so Sheets treats it as text, not a formula. Setup also formats text columns as Plain text.
* **XSS:** the site and the dashboard insert Sheet and visitor text with `textContent` only, and the site re-sanitises API data before rendering. The API URL must match `https://script.google.com/.../exec`.
* **Spam:** honeypot field, a 4-second minimum fill time, duplicate detection for 6 hours, a site-wide limit of 8 reviews per 10 minutes, a cap of 150 pending reviews, a link filter, a 6 KB body limit, `LockService`, and moderation before anything is published.
* **CORS:** GET is a simple request. The review POST sends `text/plain` so the browser doesn't send a preflight, which Apps Script can't answer.
* **No secrets in the repo:** admin emails and the Sheet ID live in Script Properties. The public `apiUrl` is not a secret. A unit test fails if a personal email or a Sheet ID shows up in `site/` or `apps-script/`.

## 6. Website changes (design kept)

* The treatment menu, ritual cards and booking options render from data, with the same markup and classes, so every animation, hover preview, thumbnail and tilt still works. Waxing has its own sub-header.
* The booking form has a **Therapist** field and a live **price summary** showing the original price, the discount line and the final price. It recalculates whenever the treatment or therapist changes.
* The WhatsApp message now includes treatment, duration, therapist, original price, discount and final price, plus all the existing details. The exact text is in TESTING.md.
* A **Therapist offer** banner under the booking form reads "10% off with Niki", with a button that preselects Niki. The wording is automatic, and it can be overridden or switched off in Settings.
* A new **Client reviews** section, also linked in the nav and footer, shows the average, the count, the cards and a **Leave a review** dialog. It's labelled "Submitted on this site. Not Google reviews." It shows an empty state with no approved reviews, and has no seeded or fake reviews.
* `robots.txt`, `sitemap.xml`, canonical, `og:url`, `og:image` and `twitter:image` now use `https://pu-spamassage.com`.
* The Fresha switch is unchanged (`freshaEnabled: false`).

## 7. Out of scope (as requested)

Payments, automated scheduling, Fresha/Oatleaf integration, review verification.
