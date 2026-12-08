# PU-SPA v1.0: setup (Google Sheet, Apps Script, Vercel)

Allow about 15 minutes. Everything is free. You need a Google account that will **own** the Sheet and the script (Raden's account is assumed below).

> **Public repo warning.** The GitHub repo is public. Admin emails and the Sheet ID go **only** in Apps Script → Project Settings → Script Properties, never in a file. The filled-in values are in `PRIVATE-SETUP-VALUES.md`, which is git-ignored and must stay out of the repo.

## A. Create the Sheet and paste the code

1. Go to <https://sheets.new> and name the spreadsheet **PU-SPA Website Data**. Leave sharing as it is for now (General access: *Restricted*).
2. In the Sheet, open **Extensions → Apps Script**. A new script project opens in a tab. Click its title ("Untitled project") and rename it **PU-SPA Website**.
3. Click the **Project Settings** gear in the left sidebar and tick **Show "appsscript.json" manifest file in editor**.
4. Go back to the **Editor** (`< >` icon). Make one file per file in `apps-script/`, copying each file's content in full:

   | File in the editor | Paste from | How to create it |
   |---|---|---|
   | `Code.gs` | `apps-script/Code.gs` | It already exists; replace its contents. |
   | `Logic.gs` | `apps-script/Logic.gs` | **+** next to *Files* → **Script** → name it `Logic` |
   | `Seed.gs` | `apps-script/Seed.gs` | **+** → **Script** → `Seed` |
   | `Admin.gs` | `apps-script/Admin.gs` | **+** → **Script** → `Admin` |
   | `Setup.gs` | `apps-script/Setup.gs` | **+** → **Script** → `Setup` |
   | `Admins.html` | `apps-script/Admins.html` | **+** → **HTML** → name it `Admins` (the editor adds `.html`) |
   | `appsscript.json` | `apps-script/appsscript.json` | Already exists; replace its contents. |

   The HTML file is named `Admins` (not `Admin`) because Apps Script won't let an HTML file share a name with `Admin.gs`.

5. Click **Save project** (the disk icon, or Ctrl+S).

## B. Run setup() once

1. In the toolbar's function dropdown, pick **setup** (it lives in `Setup.gs`) and click **Run**.
2. Google asks for permission: **Review permissions** → choose your account. Because this is your own unpublished script, Google shows "Google hasn't verified this app". Click **Advanced** → **Go to PU-SPA Website (unsafe)** → tick all permissions → **Continue/Allow**. This is normal for private scripts.
3. The Execution log should end with `Setup complete. Seeded: Services, ServiceOptions, Staff, Settings`.
4. Back in the Sheet you'll see the tabs **Services, ServiceOptions, Staff, Reviews, Settings**. Reload the Sheet: a **PU-SPA** menu appears. Check the prices against the Instagram menu (see LAUNCH-CHECKLIST step 2).

`setup()` is safe to run again. It only creates missing tabs and never overwrites data.

## C. Set the admin allowlist (Script Properties)

1. **Project Settings** (gear) → scroll to **Script Properties** → **Edit script properties** (or **Add script property**).
2. Set:

   | Property | Value |
   |---|---|
   | `ADMIN_EMAILS` | `<raden email>,<owner email>` |

   `setup()` also saved `SHEET_ID` here automatically. Leave it as is.
3. Click **Save script properties**.

Emails are compared trimmed and case-insensitive, separated by commas, spaces or new lines. To remove someone, delete their address. It takes effect on their next click.

## D. Share the Sheet with the owner

The admin app runs **as the signed-in admin**, so each admin needs edit access to the Sheet.
In the Sheet: **Share** → add `<owner email>` → role **Editor** → untick *Notify people* if you prefer → **Send**. Keep **General access** set to **Restricted**. The Sheet never needs to be public.

## E. Deploy the two web apps

In the Apps Script editor, click **Deploy → New deployment**. Click the gear next to **Select type** → **Web app**.

**Deployment 1: Public API** (used by the website)

| Field | Value |
|---|---|
| Description | `Public API` |
| Execute as | **Me (your email)** |
| Who has access | **Anyone** |

Click **Deploy**, then copy the **Web app URL** (it ends in `/exec`). This is the **API URL**.

**Deployment 2: Admin** (for Raden and the owner)

Click **Deploy → New deployment** again → **Web app**:

| Field | Value |
|---|---|
| Description | `Admin` |
| Execute as | **User accessing the web app** |
| Who has access | **Anyone with Google account** |

Click **Deploy** and copy its **Web app URL**. This is the **Admin link** you bookmark and give to the owner.

Check both:
* Open `API URL?api=health` in a browser. You should see `{"ok":true,...}`.
* Open `API URL?api=public`. You should see JSON with `"services":[...]` and `"reviews":{"count":0,...}`.
* Open the **Admin link** signed in as an admin. The first time, Google asks for permission (same "unverified app" steps as in B). Then the dashboard loads. The owner goes through this once on her first visit too. She must tick **all** the permission boxes.

> Why two deployments? With personal Gmail accounts, Google hides the visitor's email from a web app that runs "as me", so the admin check could never pass. The admin deployment runs as the visitor, so their email is known and checked against `ADMIN_EMAILS` on every action. The public deployment runs as you, so anonymous visitors can read the private Sheet through it, and only the safe parts of it.

## F. Connect the website (Vercel)

1. In the repo, open `PU-SPA-v0.9/site/index.html` and find:
   ```html
   <script>window.PUSPA_CONFIG = { freshaEnabled: false, freshaUrl: '', apiUrl: '' };</script>
   ```
2. Paste the **API URL** between the quotes of `apiUrl`:
   ```html
   <script>window.PUSPA_CONFIG = { freshaEnabled: false, freshaUrl: '', apiUrl: 'https://script.google.com/macros/s/XXXXXXXX/exec' };</script>
   ```
   The API URL is not a secret, because it only serves public data. Never paste the Admin link, emails or the Sheet ID here.
3. Commit and push. Vercel deploys automatically. Nothing changes in the Vercel settings: Root Directory stays `PU-SPA-v0.9/site`.

With `apiUrl: ''` the site still works using the built-in price list, so it can go live before this setup is done.

## G. Updating the code later

Paste the changed files into the editor and save. Then **Deploy → Manage deployments** → select the deployment → pencil (**Edit**) → **Version: New version** → **Deploy**. Do this for **both** deployments. Editing an existing deployment keeps the same URL. Making a *new* deployment gives a new URL, which you'd then have to paste into `index.html` again.

## H. Limits and quotas (all free)

* The website reads go through a 5-minute server cache (`CacheService`), so most visits never touch the Sheet. Every admin save, and any direct edit in the Sheet, clears the cache, so changes show on the next page load. The browser fetch uses `cache: 'no-store'` plus a time parameter, so browsers never show an old copy.
* Apps Script has daily quotas and a cap on simultaneous executions per account. A small salon's traffic stays far below them with this cache. If Google is ever slow or over quota, the site falls back to the built-in or last-seen prices.
* Reviews: at most 8 new reviews per 10 minutes site-wide, and submissions pause when 150 are waiting for moderation.

## I. Ownership tip

The script and Sheet run under the account that created them. If the business should own its data long term, the owner can create the Sheet from her account and follow these same steps, or you can transfer ownership later. You'd then need to redeploy both web apps from her account and update `apiUrl`.
