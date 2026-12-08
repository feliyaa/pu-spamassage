# PU-SPA v1.0: testing

## Automated tests (already run for this delivery)

```bash
# from the v1.0 folder (Node 18+)
node --test tests/logic.test.js tests/backend.test.js
# browser tests: serve the site, then run (needs playwright-core + Chrome)
python3 -m http.server 8811 --directory site &
BASE=http://127.0.0.1:8811/ PW_PATH=<path to playwright-core> node tests/e2e.js
```

| Suite | What it covers |
|---|---|
| `tests/logic.test.js` (12 tests) | Pricing and rounding (Logic.gs and site pricing.js must match), money format, discount switch, formula-injection guard, text cleaning, review validation (honeypot, minimum time, rating, length, links), public payload (only active and approved data, no emails, settings allowlist), admin input validation, admin allowlist matching, **exact WhatsApp text**, seed prices = Instagram menu = website fallback, no emails or Sheet IDs in any committed file (site, apps-script, docs, tests, tools; PRIVATE-SETUP-VALUES.md excluded) |
| `tests/backend.test.js` (8 tests) | Runs the real `.gs` files against an in-memory fake of Google's services (`tests/gas-fake.js`): `setup()` and re-run, public GET, **non-admin and anonymous refused on the server**, review pending → approve → public → reject → delete, spam limits, admin edits reaching the API, staff discount switch and price checker, **every admin write clears the cache** |
| `tests/e2e.js` (Playwright, 1440 / 820 / 390 px) | Fallback mode (empty `apiUrl`), live mode against a stub built by the real backend code, zero reviews (empty state), API down (fallback note), returning visitor with the API down (cached copy), XSS payloads rendered as text, review POST is `text/plain`, the server error message is shown, no console errors, no horizontal overflow, the price summary stays below the fields (layout regression), and the admin dashboard with mocked `google.script.run` |

## Manual checks after setup (on the Vercel preview, then the live site)

### Prices and discounts
1. The treatment menu shows the Instagram prices: Back, Neck & Shoulder 30 min $40; Remedial $70; Deep Tissue $75; Balinese $70; Hot Stone $90; Foot Reflexology $65; Face Totok $55; Body Scrub $65. Waxing: Under Arm $45, Half Legs $60, Full Legs $110. Rituals: Relax 90 min $95; Rejuvenate 105 min $115; Glow 105 min $120.
2. Booking form: pick **Remedial Massage** and **Niki**. The summary shows `$70` struck through, `With Niki · 10% off −$7`, and **Your price $63**.
3. Switch to **PU SPA**: "No discount" and **$70**. Pick **Deep Tissue** with Niki: **$67.50**.
4. In the dashboard, set Niki's discount switch **off** and save, then reload the site. Niki shows no discount and the banner disappears. Switch it back on.

### WhatsApp
Fill the form (Jane Citizen, 0400 111 222, Remedial, Niki, 1 guest, 2026-12-20, 14:00, note "First visit") and press **Send request via WhatsApp**. The message must read exactly:
```
Hello PU SPA & Massage, I would like to request a booking.

Name: Jane Citizen
Phone: 0400 111 222
Treatment: Remedial Massage
Duration: 60 minutes
Therapist: Niki
Original price: $70
Discount: 10%
Final price: $63
Number of guests: 1
Preferred date: 2026-12-20
Preferred time: 14:00
Notes: First visit

Please confirm availability.
```
Waxing has no set time, so its message has no `Duration:` line. With PU SPA the lines read `Discount: None` and `Final price` equals the original. Do this test on a phone too: WhatsApp should open with the text filled in.

### Reviews
1. On a fresh setup the Reviews section says **No reviews yet. Be the first to share your experience.**
2. **Leave a review**: wait a few seconds, enter a name, pick stars, write 10+ characters, and send. You should see "Thank you! … once PU-SPA has approved it".
3. The review appears in the dashboard under **Waiting**, and not on the site.
4. **Approve** it, then reload the site. The card, the average and "Based on 1 client review submitted on this site." appear.
5. **Reject** it, reload, and it's gone. **Delete** removes it from the Sheet.
6. Submit a review containing `<b>hi</b> =1+1`. Once approved, it shows as literal text, not bold. In the Sheet the cell is text, not a formula.

### Admin permissions
1. Open the Admin link as `<raden email>`: the dashboard loads.
2. Open it as `<owner email>` (a private window helps): the dashboard loads after the one-time permission prompt.
3. Open it with any other Google account: **"Access restricted"**. Even if someone saved a copy of the page, every save fails with "Not authorised" because the server checks each call.
4. Open the **Public API URL** with no `?api=` in a private window (not signed in): "Access restricted" or a Google sign-in page, never the dashboard data.
5. Confirm the Sheet's **Share** settings say *Restricted*, with only the two admins.

### Fallback
Temporarily set `apiUrl: ''`, or break the URL, on a preview deployment. The site still shows all prices, the discount and WhatsApp work, the price box notes "Showing our standard price list", and Reviews says they'll appear soon or can't be loaded. Restore the URL afterwards.
