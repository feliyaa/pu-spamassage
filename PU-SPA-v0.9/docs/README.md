# PU-SPA MASSAGE — website v1.0 (Sheet-managed prices, therapist discount, client reviews)

> **v1.0:** prices, treatments, therapists and settings can now be managed from a private Google Sheet and a phone-friendly admin page, with client reviews moderated there too. Start with **`LAUNCH-CHECKLIST.md`**, then `SETUP.md` (Google setup), `OWNER-GUIDE.md` (for the owner), `TESTING.md`, `IMPLEMENTATION-PLAN.md` and `CHANGED-FILES.md`. With `apiUrl` empty in `index.html`, the site runs on its built-in price list (fallback mode), so it can go live before the Google setup. The notes below are from v0.9 and still apply, except that the domain and share-image steps are now done.


The zip has two folders:

- **`site/`**: the website. Upload the *contents* of this folder to the web host's root (Netlify, Cloudflare Pages, GitHub Pages, cPanel `public_html`, etc.). It's plain HTML/CSS/JS with no build step, no server code and no third-party scripts. Fonts, images and the smooth-scroll library are all bundled locally. The only external content is the Google Maps embed (iframe) and the WhatsApp / Google Maps links.
- **`docs/`**: notes for you, not for upload: this README, the changelog, credits/licences, the image prompts, brand PDFs/PNGs, the original draft HTML and service data.

To preview locally, open `site/index.html`, or run `python -m http.server 8000` inside `site/` and go to http://localhost:8000.

## Domain (done in v1.0)
Done in v1.0: both files now use `https://pu-spamassage.com`. Originally, two files used a `{{DOMAIN}}` token. Replace it with the bare domain (e.g. `puspamassage.com.au`, without `https://` or a trailing slash):
- `site/robots.txt`: the `Sitemap:` line
- `site/sitemap.xml`: the `<loc>` line

## Share image (Open Graph)
`index.html` points `og:image` / `twitter:image` at `assets/social/og-image.jpg` (a relative path). Most platforms (Facebook, X, LinkedIn, WhatsApp) need an absolute URL. **Done in v1.0:** both now point at `https://pu-spamassage.com/assets/social/og-image.jpg`.

## 404 page
`site/404.html` is a self-contained "page not found" page with inline styles and no asset links, so it renders correctly at any URL depth. Netlify, Cloudflare Pages and GitHub Pages use it automatically. On Apache/cPanel, add `ErrorDocument 404 /404.html` to `.htaccess`.

## Booking: the Fresha switch
At the top of `site/index.html`, inside `<head>`, there's a block marked **BOOKING SWITCH**:

```html
<script>window.PUSPA_CONFIG = { freshaEnabled: false, freshaUrl: '' };</script>
```

- **`freshaEnabled: false`** (current setting): every booking button (nav "Book your moment", hero "Request a booking", the 8 treatment arrows, the 3 "Request this ritual" buttons, footer "Request an appointment") scrolls to the on-page request form. Treatment and ritual buttons also preselect that treatment. The form opens WhatsApp (0433 953 379) with the request filled in. The Fresha panel is hidden.
- **To turn Fresha on:** paste the client's Fresha booking link into `freshaUrl` and set `freshaEnabled: true`, e.g.
  `window.PUSPA_CONFIG = { freshaEnabled: true, freshaUrl: 'https://www.fresha.com/a/your-business-link' };`
  Every booking button then opens that link in a new tab, and the "Book online with Fresha" panel with its "Book on fresha" button appears in the booking section. The WhatsApp form stays as an alternative.
- If `freshaEnabled` is true but `freshaUrl` is empty or isn't an `http(s)://` link, the site stays in WhatsApp mode, so a half-finished edit can't break booking.

## Content notes
- Photos in `assets/img/` are AI-generated. They have a warm colour grade to match the brand palette and don't show the real studio. Replace them with approved PU-SPA photos when available, keeping the same filenames (see `docs/IMAGE-PROMPTS.md`).
- Prices, durations, the cash offer, vouchers and the female-only policy come from the client's draft and Raden's notes. Re-check them with the client whenever they change.

## Brand palette (CSS variables in `css/styles.css` `:root`)
| Role | Variable | Hex |
|---|---|---|
| Page background (ivory) | `--cream` | `#F8F1EA` |
| Cards / paper | `--paper` | `#FFFAF5` |
| Warm beige / taupe | `--sand` | `#EFE3D8` |
| Blush panels | `--blush` / `--sage-soft` | `#F3DFDA` / `#F3E3DF` |
| Dusty rose (headings, accents) | `--sage` | `#9C4757` |
| Deep rose (small text, badges) | `--rose` | `#8E4252` |
| Mauve (decor) | `--mauve` | `#B86B77` |
| Deep plum-brown (dark panels, buttons) | `--deep` / `--deep-2` | `#4E2C35` / `#62394A` |
| Body text | `--ink` / `--muted` | `#3F2A2E` / `#74605E` |
| Muted gold (lines, lotus, icons) | `--gold` / `--gold-soft` | `#B0894F` / `#E2C9A0` |
| Gold for small text | `--gold-ink` | `#83622F` |

(Variable names such as `--sage` are kept from earlier versions so nothing else had to change. They now hold the rose values.)
