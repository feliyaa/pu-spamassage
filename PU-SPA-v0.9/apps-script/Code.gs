/**
 * PU-SPA MASSAGE — Google Apps Script backend (entry points + sheet access).
 *
 * ONE project, TWO web-app deployments (see docs/SETUP.md):
 *   1. "Public API"  — Execute as: Me, Who has access: Anyone.
 *      The website calls  <url>?api=public  (GET, JSON) and POSTs reviews.
 *   2. "Admin"       — Execute as: User accessing the web app,
 *      Who has access: Anyone with Google account.
 *      Opening <url> shows the dashboard. Every admin server function checks
 *      the signed-in email against the ADMIN_EMAILS script property.
 *
 * Why two deployments: for personal Gmail accounts, Session.getActiveUser()
 * returns a blank email when a web app runs as "Me", so the admin app must run
 * as the visiting user for the allowlist check to work. The public API must run
 * as "Me" so anonymous visitors can read the (private) Sheet through it.
 */

var SHEETS = {
  services: { name: 'Services', headers: ['service_id', 'service_name', 'description', 'category', 'active', 'sort_order', 'icon', 'image', 'badge'] },
  options: { name: 'ServiceOptions', headers: ['option_id', 'service_id', 'duration_minutes', 'duration_label', 'price', 'active', 'sort_order'] },
  staff: { name: 'Staff', headers: ['staff_id', 'staff_name', 'position', 'discount_percentage', 'discount_enabled', 'active', 'sort_order'] },
  reviews: { name: 'Reviews', headers: ['review_id', 'customer_name', 'rating', 'review_text', 'created_at', 'moderation_status', 'moderated_at', 'moderated_by'] },
  settings: { name: 'Settings', headers: ['setting_key', 'setting_value', 'notes'] }
};

var CACHE_KEY = 'public_payload_v1';
var CACHE_SECONDS = 300;           // website data is re-read from the Sheet at most every 5 minutes
var REVIEW_RATE = { windowSeconds: 600, max: 8 };  // at most 8 reviews per 10 minutes, site-wide
var MAX_PENDING_REVIEWS = 150;     // stop accepting when this many are waiting for moderation
var TZ = 'Australia/Sydney';

/* =========================================================== entry points */

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.api === 'public') return jsonOut_(getPublicData_());
  if (p.api === 'health') return jsonOut_({ ok: true, time: new Date().toISOString() });
  return renderAdmin_();
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '';
    if (!raw || raw.length > LIMITS.BODY_MAX_BYTES) return jsonOut_({ ok: false, error: 'Invalid request.' });
    var body;
    try { body = JSON.parse(raw); } catch (err) { return jsonOut_({ ok: false, error: 'Invalid request.' }); }
    if (!body || body.action !== 'review') return jsonOut_({ ok: false, error: 'Unknown action.' });
    return jsonOut_(submitReview_(body));
  } catch (err) {
    console.error('doPost failed', err);
    return jsonOut_({ ok: false, error: 'Something went wrong. Please try again later.' });
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ================================================================ public */

function getPublicData_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(CACHE_KEY);
  if (hit) return JSON.parse(hit);
  try {
    var payload = buildPublicPayload({
      services: readRows_('services'),
      options: readRows_('options'),
      staff: readRows_('staff'),
      reviews: readRows_('reviews'),
      settings: readSettings_()
    }, new Date().toISOString());
    var json = JSON.stringify(payload);
    if (json.length < 90000) cache.put(CACHE_KEY, json, CACHE_SECONDS);
    return payload;
  } catch (err) {
    console.error('getPublicData_ failed', err);
    return { ok: false, error: 'Data temporarily unavailable.' };
  }
}

function clearPublicCache_() {
  try { CacheService.getScriptCache().remove(CACHE_KEY); } catch (err) { /* ignore */ }
}

function submitReview_(body) {
  var settings = readSettings_();
  if (!parseBool(settings.reviews_enabled, true)) return { ok: false, error: 'Reviews are closed at the moment.' };

  var check = validateReviewSubmission(body);
  if (!check.ok) {
    // bot signals (honeypot / instant submit): pretend success, store nothing
    if (check.silent) return { ok: true, status: 'pending' };
    return { ok: false, error: check.error };
  }
  var review = check.review;
  var cache = CacheService.getScriptCache();

  // duplicate submissions (same name + text within 6 hours) are silently ignored
  var fp = 'dup_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, reviewFingerprint(review), Utilities.Charset.UTF_8));
  if (cache.get(fp)) return { ok: true, status: 'pending' };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'We are busy right now. Please try again in a minute.' };
  try {
    // site-wide rate limit (Apps Script cannot see visitor IP addresses)
    var bucket = 'rate_' + Math.floor(Date.now() / 1000 / REVIEW_RATE.windowSeconds);
    var count = Number(cache.get(bucket) || 0);
    if (count >= REVIEW_RATE.max) return { ok: false, error: 'We are receiving a lot of reviews right now. Please try again a little later.' };

    var sheet = getSheet_('reviews');
    var statusCol = SHEETS.reviews.headers.indexOf('moderation_status');
    var last = sheet.getLastRow();
    if (last > 1) {
      var statuses = sheet.getRange(2, statusCol + 1, last - 1, 1).getValues();
      var pending = statuses.filter(function (r) { return String(r[0]).toLowerCase() === 'pending'; }).length;
      if (pending >= MAX_PENDING_REVIEWS) return { ok: false, error: 'Reviews are paused for a moment. Please try again later.' };
    }

    var id = 'R' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + '-' + Utilities.getUuid().slice(0, 6);
    var created = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
    sheet.appendRow([id, review.name, review.rating, review.text, created, 'pending', '', ''].map(sheetSafe));
    cache.put(bucket, String(count + 1), REVIEW_RATE.windowSeconds);
    cache.put(fp, '1', 21600);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, status: 'pending' };
}

/* ======================================================== sheet helpers */

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('SHEET_ID is not set. Run setup() from the Apps Script editor first.');
  return active;
}

function getSheet_(key) {
  var def = SHEETS[key];
  var sheet = getSpreadsheet_().getSheetByName(def.name);
  if (!sheet) throw new Error('Missing tab "' + def.name + '". Run setup() again.');
  return sheet;
}

/** Read a tab as an array of objects keyed by header. Adds _row (1-based sheet row). */
function readRows_(key) {
  var sheet = getSheet_(key);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var width = SHEETS[key].headers.length;
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(String);
  return sheet.getRange(2, 1, last - 1, width).getValues().map(function (row, i) {
    var o = { _row: i + 2 };
    headers.forEach(function (h, c) { o[h] = row[c]; });
    return o;
  }).filter(function (o) { return String(o[headers[0]]).trim() !== ''; });
}

function readSettings_() {
  var out = {};
  readRows_('settings').forEach(function (r) { out[String(r.setting_key).trim()] = r.setting_value; });
  return out;
}

/** Turn an object into a row array in header order, formula-safe. */
function toRow_(key, obj) {
  return SHEETS[key].headers.map(function (h) {
    var v = obj[h];
    if (v === undefined || v === null) return '';
    return sheetSafe(v);
  });
}

function writeRow_(key, rowNumber, obj) {
  getSheet_(key).getRange(rowNumber, 1, 1, SHEETS[key].headers.length).setValues([toRow_(key, obj)]);
}

function appendRow_(key, obj) {
  getSheet_(key).appendRow(toRow_(key, obj));
}

/** Delete rows (sheet row numbers) bottom-up so indexes stay valid. */
function deleteRows_(key, rowNumbers) {
  var sheet = getSheet_(key);
  rowNumbers.slice().sort(function (a, b) { return b - a; }).forEach(function (r) { sheet.deleteRow(r); });
}

function uniqueId_(base, existing) {
  var id = slugify(base), n = 2;
  while (existing.indexOf(id) !== -1) id = slugify(base).slice(0, 34) + '-' + (n++);
  return id;
}
