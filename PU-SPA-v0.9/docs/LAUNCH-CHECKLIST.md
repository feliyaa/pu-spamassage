# PU-SPA v1.0: go-live checklist

Repo: `feliyaa/pu-spamassage` (public), branch `main`. Vercel Root Directory: `PU-SPA-v0.9/site` (unchanged). Domain: `https://pu-spamassage.com`.

Where v1.0 goes in the repo:

| From this delivery | To the repo |
|---|---|
| `site/*` | `PU-SPA-v0.9/site/` (replace contents) |
| `apps-script/*` | `PU-SPA-v0.9/apps-script/` |
| `docs/*` | `PU-SPA-v0.9/docs/` (alongside the existing docs) |
| `tests/`, `tools/` | `PU-SPA-v0.9/tests/`, `PU-SPA-v0.9/tools/` (optional) |
| `.gitignore` | `PU-SPA-v0.9/.gitignore` |
| `PRIVATE-SETUP-VALUES.md` | **Never commit.** Keep it locally. |

The site is safe to launch **before** the Google setup: with `apiUrl: ''` it uses the built-in price list (fallback mode). Steps 2 to 4 can happen later, followed by steps 5 to 7 again.

---

## 1. Pre-flight
- [ ] The repo is clean, and you're on `main` with the latest pull.
- [ ] Tag the current live state, so it can be restored in one step:
  `git tag pre-v1.0 && git push origin pre-v1.0`
- [ ] Note the current production deployment in Vercel (Deployments tab, the one marked *Production*). It's the rollback target.
- [ ] Check that no private file is staged: `git status` must not list `PRIVATE-SETUP-VALUES.md`.

## 2. Google Sheet + setup()  (SETUP.md sections A and B)
- [ ] Create **PU-SPA Website Data**, open Extensions → Apps Script, and paste all 7 files.
- [ ] Run `setup()` and approve the permissions.
- [ ] Check the seeded prices in **Services** and **ServiceOptions** against the Instagram menu:
  Back/Neck/Shoulder 30 min $40 · Remedial 60 $70 · Deep Tissue 60 $75 · Balinese 60 $70 · Hot Stone 60 $90 · Foot Reflexology 60 $65 · Face Totok 60 $55 · Body Scrub 60 $65 · Under Arm $45 · Half Legs $60 · Full Legs $110 · Relax Ritual 90 $95 · Rejuvenate Ritual 105 $115 · Glow Ritual 105 $120.
  ⚠ The waxing prices ($45 / $60 / $110), the Glow Ritual length (shown as about 105 min) and whether waxing has set times were read from the menu image and **need the owner to confirm**.

## 3. Deploy both web apps + admin access  (SETUP.md sections C, D and E)
- [ ] Script Properties: `ADMIN_EMAILS` = `<raden email>,<owner email>` (exact values in PRIVATE-SETUP-VALUES.md).
- [ ] Share the Sheet with `<owner email>` as **Editor**. General access stays **Restricted**.
- [ ] Deploy **Public API**: Execute as *Me*, Who has access *Anyone*. Copy the URL.
- [ ] Deploy **Admin**: Execute as *User accessing the web app*, Who has access *Anyone with Google account*. Copy the URL.
- [ ] `API URL?api=public` returns JSON with 14 services, 2 staff and `reviews.count: 0`.
- [ ] Admin link as `<raden email>`: the dashboard loads.
- [ ] Admin link as `<owner email>`: the dashboard loads after the permission prompt.
- [ ] Admin link as any other Google account: **Access restricted**.

## 4. Paste the endpoint URL
- [ ] In `PU-SPA-v0.9/site/index.html`, set `apiUrl: '<Public API URL>'` inside `window.PUSPA_CONFIG`. Paste only the URL ending in `/exec`, nothing else.

## 5. Test locally, then on a Vercel preview
- [ ] Locally: `python3 -m http.server 8811 --directory PU-SPA-v0.9/site`, open <http://127.0.0.1:8811/>, and run through TESTING.md's manual checks. In the browser console, `document.documentElement.dataset.puspaData` should be `live` (or `fallback` if `apiUrl` is still empty).
- [ ] Push to a branch, not `main`: `git checkout -b v1.0 && git add -A && git commit -m "PU-SPA v1.0: Sheet-managed prices, therapist discount, client reviews" && git push -u origin v1.0`.
- [ ] Vercel builds a **Preview** deployment for the branch. Open its URL from the GitHub commit status or the Vercel *Deployments* tab.
- [ ] On the preview: prices, Niki discount, WhatsApp text, review submit, no console errors, and phone layout.

## 6. Merge to production
- [ ] Merge `v1.0` into `main` (pull request → **Merge**, or `git checkout main && git merge v1.0 && git push`).
- [ ] Vercel builds **Production**. Wait for *Ready*.

## 7. Post-launch smoke tests on https://pu-spamassage.com
- [ ] Hard-reload. The prices match step 2, and the Waxing group and three ritual cards show.
- [ ] Remedial + Niki gives **$63**. Deep Tissue + Niki gives **$67.50**. PU SPA gives the full price.
- [ ] **On a phone:** send a booking. WhatsApp opens with the full message (TESTING.md shows the exact text) addressed to the shop number.
- [ ] Leave a review. You get the "Thank you" confirmation, it shows under **Waiting** in the dashboard, **Approve** it, reload the site and it appears with the average. Then Reject or Delete it if it was only a test.
- [ ] Change a price in the dashboard, reload the site, and the new price shows. Change it back.
- [ ] Fallback: on a **preview** branch, blank `apiUrl` and confirm the site still works with the "standard price list" note, then restore it. Don't do this on production.
- [ ] Link preview: paste `https://pu-spamassage.com` into WhatsApp or <https://www.opengraph.xyz/>. The share image appears (`og:image` is absolute).
- [ ] <https://pu-spamassage.com/robots.txt> and `/sitemap.xml` show `https://pu-spamassage.com/...`.

## 8. Rollback (if anything is wrong)
- **Fastest (Vercel):** *Deployments* → find the previous Production deployment from step 1 → **⋯** menu → **Promote** (Vercel may label this *Instant Rollback* for earlier production deployments). The live site switches back in seconds, with no rebuild.
- **Git:** `git revert -m 1 <merge-commit>` (or `git revert <commit>`) and push to `main`. Or restore the tagged state: `git checkout pre-v1.0 -- PU-SPA-v0.9/site && git commit -m "Roll back site to pre-v1.0" && git push`.
- **Backend only misbehaving:** set `apiUrl: ''` and push. The site keeps working on the built-in prices while you fix Apps Script.

## 9. Owner handover
- [ ] Share the Sheet with her as Editor (done in step 3).
- [ ] Send her the **Admin link**. Not the Public API link, which she doesn't need.
- [ ] Ten-minute walkthrough on **her phone**, using OWNER-GUIDE.md:
  - Sign in and approve the permissions once.
  - Add the dashboard to her home screen.
  - Change a price and reload the site.
  - Hide a treatment and show it again.
  - Switch Niki's discount on and off.
  - Approve a test review, then delete it.
  - Show her the Price checker.
  - Remind her: **"refresh the website after saving to see changes"**.
- [ ] Ask her to confirm the open items: the waxing prices, waxing times, the Glow Ritual length, whether the Niki discount applies to rituals and waxing too, whether it combines with the A$5 cash offer, whether prices are per person when booking for 2+ guests, and short waxing descriptions.
