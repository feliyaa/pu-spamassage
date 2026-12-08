# v1.0 — 8 Dec 2026 (dynamic backend)
- Prices, treatments, therapists and settings come from a private Google Sheet through a Google Apps Script API. The built-in price list (`js/fallback-data.js`) is used whenever the API is empty or unreachable.
- Prices updated to the Instagram menu, and a Waxing group added (under arm, half legs, full legs).
- Booking form: **Therapist** field (PU SPA senior, Niki 10% off) and a live price summary. The WhatsApp message now includes the original price, the discount and the final price.
- "10% off with Niki" offer banner under the booking form (switchable from the admin page).
- **Client reviews**: a section plus a "Leave a review" form. Reviews are held for approval in the admin page, with an empty state and no sample reviews. They're labelled as submitted on this site, not Google.
- Admin web app (Google sign-in, allowlist in Script Properties): Treatments, Therapists (+ price checker), Reviews, Settings. Every save refreshes the website's data immediately.
- Security: server-side validation, honeypot, minimum fill time, rate limit, duplicate check, lock, formula-injection guard, and text-only rendering.
- Domain filled in: robots.txt, sitemap.xml, canonical, og:url, and an absolute og:image / twitter:image.
- Nav and footer "Reviews" links. Mobile form order: guests full width, date + time side by side.

# v0.9 — 30 Nov 2026 (launch build)

- **Brand palette:** replaced the green theme with the client's palette: ivory/cream backgrounds, blush panels, dusty rose headings and accents, deep plum-brown for dark panels and buttons, and muted gold lines and marks. Applied to CSS variables, shadows, decorative SVGs, theme-color, the web manifest, the app icons and the share image. Text contrast checked against WCAG AA.
- **Typography:** added a locally bundled script accent (Great Vibes, OFL) for "Relax · Restore · Rejuvenate" in the hero and footer. Playfair Display (serif) and DM Sans (sans) are unchanged.
- **Photos:** gave all AI images a warm colour grade. Green/sage fabrics and props were shifted to dusty mauve so they sit with the blush palette (no images regenerated).
- **Cash offer:** "A$5 off when paying cash. Just ask in store." (placeholder terms line removed).
- **Fresha on hold:** added a single switch, `window.PUSPA_CONFIG = { freshaEnabled: false, freshaUrl: '' }`. When off, all booking buttons go to the on-page WhatsApp request form and the Fresha panel is hidden. When on, all of them go to Fresha (see README).
- **Launch clean-up:** removed the "pre-launch preview" footer line (replaced with "Sydney CBD · By appointment"), the "as provided in the original draft" note on prices, the "photography pending/replace" screen-reader labels, the "subject to client confirmation before launch" note under the treatment menu (now "Treatment availability and prices may change from time to time.") and the `?placeholders` dev mode. Added `404.html`, `robots.txt` and `sitemap.xml` (with a `{{DOMAIN}}` token). Dev docs moved out of the deployable folder into `docs/`.
- Kept from v0.8: Google Maps embed (650 George St), "Female clients only" badges, and gift vouchers available on the spot.

# v0.8 — 30 Nov 2026

Content changes requested by Raden (everything else unchanged).

- **Fresha booking:** every booking button (nav, hero, 8 treatment arrows, 3 ritual buttons, booking panel, footer) now opens one Fresha booking URL defined in a single place: `window.PUSPA_CONFIG.freshaUrl` in the `FRESHA BOOKING LINK` block of `index.html` (placeholder `https://www.fresha.com/`, marked TODO). "Fresha link coming soon" replaced with a "Book online with Fresha" panel and a Fresha-styled "Book on fresha" button. Without JavaScript the buttons still fall back to the on-page request form. The WhatsApp request form is kept as an alternative.
- **Cash discount:** "10% off" changed to "A$5 off when paying cash" (title + description; new cash icon).
- **Gift vouchers:** now states vouchers are available to buy on the spot at PU-SPA (no prices/values added).
- **Female-only service:** "Female clients only" badge added under the hero and on the booking card (alongside the existing strip, offer and visit notes).
- **Embedded map:** the decorative map art is replaced by a real Google Maps embed of 650 George Street, Sydney NSW 2000 (no API key), muted/greyscale until hovered, lazy-loaded, titled for screen readers, with a "Get directions" chip.

# v0.7 — 30 Nov 2026

Polish pass. Copy, prices, contact details and section order still unchanged.

- **Fixed the faint light rectangle behind the hero arch** (and the same risk on the "Breathe in" arch): a clip-path left on the photo after its reveal clashed with the moving parallax layer. The clip-path is now removed once the reveal finishes; the arch is clipped by border-radius instead. Verified by zoomed, contrast-boosted crops.
- **Treatment thumbnails:** below 1280px (where the margin hover preview has no room) each treatment shows a small arched photo thumbnail with its line icon as a badge.
- **Mobile swipe indicator:** dots + progress line under the swipeable discover cards (dots are tappable).
- **Favicon set & sharing:** SVG favicon plus 16/32 PNG, 180 apple-touch icon, 192/512 + maskable icons, `site.webmanifest`; 1200×630 social share image (`assets/social/og-image.jpg`, existing wording only) with full Open Graph + Twitter card meta. Swap the image URL for an absolute https:// URL once the domain is live.
- **Critique fixes:** tablet packages now 3-up instead of a long stack; mobile WhatsApp button is a compact round icon so it no longer covers content; softer, warmer glow in the booking panel (was reading as a muddy patch); "Breathe in" lotus doodle no longer collides with the button on mobile.

# v0.6 — 30 Nov 2026

Second design pass + AI imagery. Copy, prices, contact details and section order still unchanged.

- **AI-generated photography:** all 13 image slots replaced with images generated for PU-SPA (no stock photos remain); cropped/optimised (~50–160 KB each) and focal points tuned per slot. CREDITS.md / IMAGE-PROMPTS.md updated; `?placeholders` now labels slots as AI-generated.
- **Treatment hover preview** now sits in the page margin beside the menu (left side, away from the floating buttons), follows the cursor vertically, tilts with movement and scales to fit narrower screens — it never covers the descriptions.
- **Layout:** dark sections ("Breathe in", booking) are now inset rounded panels and the footer has a rounded top; offers section vertically balanced; experience strip stays 3-up on tablets; mobile booking form puts the date on its own row so it is never clipped.
- **Motion details:** curtain reveal on the "Breathe in" photo, zoom-settle on the discover photos, offers collage drops in with a slight rotation, framed arch treatment preview, marquee speeds up with scroll velocity.
- **Mobile:** discover cards become a swipeable, snapping row with a peek of the next card.
- **Fixes:** removed a rectangular rendering artefact behind the hero arch (grain overlay blend mode); removed the unfinished-looking scroll cue.

# v0.5 — 30 Nov 2026

Design & interaction overhaul of v0.4. All copy, prices, contact details and section order unchanged.

- **Motion:** intro loader (lotus line-draw), word-by-word headline reveals, staggered scroll reveals, clip-path hero photo reveal, scroll parallax, infinite marquee strip, floating/rotating decorations, animated "signature" border on the Rejuvenate Ritual card, pulsing map pin and WhatsApp button.
- **Cursor effects (mouse/trackpad only):** custom dot + ring cursor with link/"view"/text states, magnetic buttons, 3D tilt + spotlight glare on cards, mouse parallax on hero decorations, floating image preview when hovering a treatment.
- **UI details:** scroll progress bar, header that shrinks/hides on scroll, sliding active-section pill in the nav, full-screen animated mobile menu, arrow-swap buttons with fill hover, animated link underlines, form focus/invalid states, highlight when a treatment is preselected, tick feedback on submit, back-to-top button with progress ring, Lenis smooth scrolling (desktop).
- **New assets:** 15-icon inline SVG set (one per treatment, offers, contact), hand-made decorative SVGs (frangipani, palm leaf, kawung batik pattern, arches, sparkles, squiggle underline, stylised map), grain texture, rotating circular text badge, oversized footer wordmark.
- **Offline-ready:** fonts and photos now bundled locally (no Google Fonts / Unsplash hot-links); photos are clearly marked stock placeholders (`index.html?placeholders` outlines them, see CREDITS.md).
- **Accessibility/performance:** all effects off for `prefers-reduced-motion`; cursor/tilt/magnetic/smooth-scroll off on touch devices; decorative layers are `aria-hidden`; no frameworks (vanilla JS + Lenis 22 KB).

# v0.4

Visual refinement of v0.3 with a branded lotus motif, elevated hierarchy and cards, preselection for booking, and accessibility details. See README for launch caveats.
