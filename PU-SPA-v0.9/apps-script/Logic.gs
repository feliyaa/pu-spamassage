/**
 * PU-SPA MASSAGE — pure logic (no Google services used in this file).
 *
 * Everything here is plain JavaScript so it can be unit-tested with Node
 * (see tests/logic.test.js). Apps Script loads every .gs file into one global
 * scope, so these functions are callable from Code.gs / Admin.gs directly.
 *
 * The website has a twin of the pricing functions in site/js/pricing.js.
 * tests/logic.test.js runs both against the same cases so they never drift.
 */

var LIMITS = {
  NAME_MIN: 2, NAME_MAX: 40,
  REVIEW_MIN: 10, REVIEW_MAX: 1000,
  SERVICE_NAME_MAX: 80, DESCRIPTION_MAX: 400, LABEL_MAX: 40, POSITION_MAX: 60,
  PRICE_MAX: 10000, MINUTES_MAX: 600, DISCOUNT_MAX: 90,
  MIN_FILL_MS: 4000,        // a real person takes longer than 4s to write a review
  BODY_MAX_BYTES: 6000      // reject oversized POST bodies early
};

var CATEGORIES = ['massage', 'waxing', 'ritual'];
var ICONS = ['shoulder', 'pulse', 'layers', 'flower', 'stones', 'foot', 'face', 'jar', 'sparkle', 'heart', 'gift'];
var IMAGES = ['forearm', 'card-massage', 'feature-massage', 'frangipani', 'hotstone', 'towels', 'facial', 'oil',
  'candles', 'stones', 'card-rituals', 'card-gifts', 'hero-bottle'];
var REVIEW_STATUSES = ['pending', 'approved', 'rejected'];

/** Settings that the public website is allowed to see (everything else stays private). */
var PUBLIC_SETTINGS = {
  whatsapp_number: { type: 'phone', def: '61433953379' },
  promo_enabled: { type: 'bool', def: true },
  promo_text: { type: 'text', def: '', max: 220 },
  reviews_enabled: { type: 'bool', def: true },
  price_note: { type: 'text', def: 'Treatment availability and prices may change from time to time.', max: 200 }
};

/* ------------------------------------------------------------------ text */

/** Remove control characters, normalise unicode and whitespace. Never returns null. */
function cleanText(value, maxLen, multiline) {
  var s = value === null || value === undefined ? '' : String(value);
  if (s.normalize) s = s.normalize('NFC');
  s = s.replace(/\r\n?/g, '\n');
  // strip control chars (keep \n when multiline) and zero-width / bidi override characters
  s = s.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ');
  s = s.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');
  if (multiline) {
    s = s.split('\n').map(function (line) { return line.replace(/[ \t]+/g, ' ').trim(); }).join('\n');
    s = s.replace(/\n{3,}/g, '\n\n');
  } else {
    s = s.replace(/\s+/g, ' ');
  }
  s = s.trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen).trim();
  return s;
}

/**
 * Neutralise spreadsheet formula injection. Any text that starts with
 * = + - @ (or a tab/CR) is stored with a leading apostrophe so Google Sheets
 * treats it as plain text, never as a formula.
 */
function sheetSafe(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

/** Remove the apostrophe that sheetSafe() added, if a cell is read back raw. */
function unSheetSafe(value) {
  if (typeof value !== 'string') return value;
  return /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;
}

function parseBool(v, def) {
  if (v === true || v === false) return v;
  var s = String(v === null || v === undefined ? '' : v).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'on'].indexOf(s) !== -1) return true;
  if (['false', 'no', 'n', '0', 'off'].indexOf(s) !== -1) return false;
  return def === undefined ? false : def;
}

function parseNumber(v) {
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  var s = String(v === null || v === undefined ? '' : v).replace(/[$,\s]|AUD|A\$/gi, '').replace(/%$/, '');
  if (s === '') return NaN;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

function slugify(s) {
  return cleanText(s, 60).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
}

function isValidId(id) { return typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id); }

/* --------------------------------------------------------------- pricing */

/** Convert dollars to integer cents (avoids floating point drift). */
function toCents(dollars) { return Math.round(Number(dollars) * 100); }

/** Effective discount percentage for a staff member (0 when the promotion is switched off). */
function effectiveDiscount(staff) {
  if (!staff) return 0;
  if (!parseBool(staff.discount_enabled, false)) return 0;
  var pct = parseNumber(staff.discount_percentage);
  if (!isFinite(pct) || pct <= 0) return 0;
  return Math.min(pct, LIMITS.DISCOUNT_MAX);
}

/**
 * Price calculation used everywhere (website, WhatsApp message, admin price checker).
 * Returns integer cents so rounding happens exactly once.
 */
function computePrice(price, discountPct) {
  var base = toCents(price);
  var pct = Number(discountPct) || 0;
  if (pct < 0) pct = 0;
  if (pct > LIMITS.DISCOUNT_MAX) pct = LIMITS.DISCOUNT_MAX;
  var finalCents = Math.round(base * (100 - pct) / 100);
  return { originalCents: base, discountPct: pct, discountCents: base - finalCents, finalCents: finalCents };
}

/** $70 when exact dollars, $62.50 otherwise. */
function formatMoney(cents) {
  var c = Math.round(Number(cents) || 0);
  var neg = c < 0; c = Math.abs(c);
  var s = c % 100 === 0 ? String(c / 100) : (Math.floor(c / 100) + '.' + ('0' + (c % 100)).slice(-2));
  return (neg ? '-$' : '$') + s;
}

function formatPct(p) { var n = Math.round(Number(p) * 100) / 100; return n + '%'; }

/* --------------------------------------------------------------- reviews */

/**
 * Validate and clean a public review submission.
 * Returns { ok:true, review:{name,rating,text} } or { ok:false, error, silent }.
 * silent=true means "looks like a bot": the caller pretends success but stores nothing.
 */
function validateReviewSubmission(body) {
  body = body || {};
  if (cleanText(body.website, 200) !== '') return { ok: false, silent: true, error: 'honeypot' };
  var elapsed = Number(body.elapsedMs);
  if (!isFinite(elapsed) || elapsed < LIMITS.MIN_FILL_MS) return { ok: false, silent: true, error: 'too-fast' };

  var name = cleanText(body.name, 200);
  var text = cleanText(body.text, 5000, true);
  var rating = Number(body.rating);

  if (name.length < LIMITS.NAME_MIN || name.length > LIMITS.NAME_MAX)
    return { ok: false, error: 'Please enter a display name between ' + LIMITS.NAME_MIN + ' and ' + LIMITS.NAME_MAX + ' characters.' };
  if (!/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(name))
    return { ok: false, error: 'Please enter a display name.' };
  if (!(rating === Math.floor(rating) && rating >= 1 && rating <= 5))
    return { ok: false, error: 'Please choose a star rating from 1 to 5.' };
  if (text.length < LIMITS.REVIEW_MIN)
    return { ok: false, error: 'Please write at least ' + LIMITS.REVIEW_MIN + ' characters.' };
  if (text.length > LIMITS.REVIEW_MAX)
    return { ok: false, error: 'Please keep your review under ' + LIMITS.REVIEW_MAX + ' characters.' };
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ru|xyz|top|info|biz)\b)/i.test(name + ' ' + text))
    return { ok: false, error: 'Please remove links from your review.' };
  return { ok: true, review: { name: name, rating: rating, text: text } };
}

/** Lower-cased fingerprint used to spot duplicate submissions. */
function reviewFingerprint(review) {
  return (review.name + '|' + review.text).toLowerCase().replace(/[^a-z0-9\u00C0-\uFFFF]+/g, '');
}

/* ------------------------------------------------------- public payload */

/**
 * Build the JSON the website receives from raw sheet rows (arrays of objects
 * keyed by header). Only active items, approved reviews and allowlisted
 * settings are included. Review output is name / rating / text / date only.
 */
function buildPublicPayload(raw, nowIso) {
  var services = (raw.services || []).filter(function (s) { return parseBool(s.active, false) && isValidId(String(s.service_id)); });
  var options = (raw.options || []).filter(function (o) { return parseBool(o.active, false); });
  var bySort = function (a, b) { return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0); };

  var outServices = services.sort(bySort).map(function (s) {
    var opts = options.filter(function (o) { return String(o.service_id) === String(s.service_id); }).sort(bySort)
      .map(function (o) {
        var price = parseNumber(o.price), minutes = parseNumber(o.duration_minutes);
        if (!isFinite(price) || price < 0) return null;
        return {
          id: String(o.option_id),
          minutes: isFinite(minutes) && minutes > 0 ? minutes : null,
          label: cleanText(unSheetSafe(o.duration_label), LIMITS.LABEL_MAX),
          price: Math.round(price * 100) / 100
        };
      }).filter(Boolean);
    var category = CATEGORIES.indexOf(String(s.category)) !== -1 ? String(s.category) : 'massage';
    return {
      id: String(s.service_id),
      name: cleanText(unSheetSafe(s.service_name), LIMITS.SERVICE_NAME_MAX),
      description: cleanText(unSheetSafe(s.description), LIMITS.DESCRIPTION_MAX),
      category: category,
      icon: ICONS.indexOf(String(s.icon)) !== -1 ? String(s.icon) : 'flower',
      image: IMAGES.indexOf(String(s.image)) !== -1 ? String(s.image) : 'towels',
      badge: cleanText(unSheetSafe(s.badge), 40),
      options: opts
    };
  }).filter(function (s) { return s.name && s.options.length; });

  var outStaff = (raw.staff || []).filter(function (p) { return parseBool(p.active, false) && cleanText(p.staff_name, 40); })
    .sort(bySort).map(function (p) {
      return {
        id: String(p.staff_id),
        name: cleanText(unSheetSafe(p.staff_name), 40),
        position: cleanText(unSheetSafe(p.position), LIMITS.POSITION_MAX),
        discount: effectiveDiscount(p)
      };
    });

  var approved = (raw.reviews || []).filter(function (r) { return String(r.moderation_status).toLowerCase() === 'approved'; })
    .map(function (r) {
      var rating = Number(r.rating);
      return {
        name: cleanText(unSheetSafe(r.customer_name), LIMITS.NAME_MAX),
        rating: rating >= 1 && rating <= 5 ? Math.round(rating) : null,
        text: cleanText(unSheetSafe(r.review_text), LIMITS.REVIEW_MAX, true),
        date: isoDate(r.created_at)
      };
    }).filter(function (r) { return r.rating && r.name && r.text; })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  var sum = approved.reduce(function (t, r) { return t + r.rating; }, 0);

  var settings = {};
  var rawSettings = raw.settings || {};
  Object.keys(PUBLIC_SETTINGS).forEach(function (key) {
    var spec = PUBLIC_SETTINGS[key];
    var v = Object.prototype.hasOwnProperty.call(rawSettings, key) ? rawSettings[key] : spec.def;
    if (spec.type === 'bool') settings[key] = parseBool(v, spec.def);
    else if (spec.type === 'phone') { var d = String(v).replace(/\D/g, ''); settings[key] = d.length >= 8 && d.length <= 15 ? d : spec.def; }
    else settings[key] = cleanText(unSheetSafe(v), spec.max);
  });

  return {
    ok: true,
    source: 'live',
    generated_at: nowIso || new Date().toISOString(),
    services: outServices,
    staff: outStaff,
    reviews: {
      count: approved.length,
      average: approved.length ? Math.round((sum / approved.length) * 10) / 10 : null,
      items: approved.slice(0, 60)
    },
    settings: settings
  };
}

/** Date-only (YYYY-MM-DD) string from a Date or ISO string. Time of day is not published. */
function isoDate(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? '' : v.toISOString().slice(0, 10);
  var m = String(v).match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  var d = new Date(v);
  return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}

/* -------------------------------------------------- admin input checking */

/** Validate a service (with its duration/price options) coming from the admin dashboard. */
function validateServiceInput(input) {
  input = input || {};
  var errors = [];
  var name = cleanText(input.service_name, LIMITS.SERVICE_NAME_MAX);
  if (name.length < 2) errors.push('Please enter a treatment name.');
  var category = String(input.category || '');
  if (CATEGORIES.indexOf(category) === -1) errors.push('Please choose a section (Massage & body, Waxing or Spa ritual).');
  var opts = Array.isArray(input.options) ? input.options : [];
  if (!opts.length) errors.push('Add at least one time and price.');
  if (opts.length > 8) errors.push('A treatment can have at most 8 time and price options.');
  var cleanOpts = opts.map(function (o, i) {
    var price = parseNumber(o.price);
    var minutes = o.duration_minutes === '' || o.duration_minutes === null || o.duration_minutes === undefined ? NaN : parseNumber(o.duration_minutes);
    if (!isFinite(price) || price < 0 || price > LIMITS.PRICE_MAX) errors.push('Option ' + (i + 1) + ': price must be a number between 0 and ' + LIMITS.PRICE_MAX + '.');
    if (o.duration_minutes !== '' && o.duration_minutes !== null && o.duration_minutes !== undefined &&
        (!isFinite(minutes) || minutes <= 0 || minutes > LIMITS.MINUTES_MAX || minutes !== Math.floor(minutes)))
      errors.push('Option ' + (i + 1) + ': minutes must be a whole number (or left empty).');
    return {
      option_id: isValidId(String(o.option_id || '')) ? String(o.option_id) : '',
      duration_minutes: isFinite(minutes) ? minutes : '',
      duration_label: cleanText(o.duration_label, LIMITS.LABEL_MAX),
      price: isFinite(price) ? Math.round(price * 100) / 100 : 0,
      active: parseBool(o.active, true)
    };
  });
  return {
    ok: errors.length === 0,
    errors: errors,
    service: {
      service_id: isValidId(String(input.service_id || '')) ? String(input.service_id) : '',
      service_name: name,
      description: cleanText(input.description, LIMITS.DESCRIPTION_MAX),
      category: category,
      active: parseBool(input.active, true),
      sort_order: isFinite(parseNumber(input.sort_order)) ? parseNumber(input.sort_order) : 999,
      icon: ICONS.indexOf(String(input.icon)) !== -1 ? String(input.icon) : 'flower',
      image: IMAGES.indexOf(String(input.image)) !== -1 ? String(input.image) : 'towels',
      badge: cleanText(input.badge, 40),
      options: cleanOpts
    }
  };
}

function validateStaffInput(input) {
  input = input || {};
  var errors = [];
  var name = cleanText(input.staff_name, 40);
  if (name.length < 2) errors.push('Please enter the therapist\'s name.');
  var pct = input.discount_percentage === '' || input.discount_percentage === null || input.discount_percentage === undefined ? 0 : parseNumber(input.discount_percentage);
  if (!isFinite(pct) || pct < 0 || pct > LIMITS.DISCOUNT_MAX) errors.push('Discount must be a number from 0 to ' + LIMITS.DISCOUNT_MAX + '.');
  return {
    ok: errors.length === 0,
    errors: errors,
    staff: {
      staff_id: isValidId(String(input.staff_id || '')) ? String(input.staff_id) : '',
      staff_name: name,
      position: cleanText(input.position, LIMITS.POSITION_MAX),
      discount_percentage: isFinite(pct) ? Math.round(pct * 100) / 100 : 0,
      discount_enabled: parseBool(input.discount_enabled, false),
      active: parseBool(input.active, true),
      sort_order: isFinite(parseNumber(input.sort_order)) ? parseNumber(input.sort_order) : 999
    }
  };
}

function validateSettingsInput(input) {
  input = input || {};
  var out = {}, errors = [];
  Object.keys(PUBLIC_SETTINGS).forEach(function (key) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) return;
    var spec = PUBLIC_SETTINGS[key], v = input[key];
    if (spec.type === 'bool') out[key] = parseBool(v, spec.def);
    else if (spec.type === 'phone') {
      var d = String(v).replace(/\D/g, '');
      if (d.length < 8 || d.length > 15) errors.push('WhatsApp number must be in international format, e.g. 61433953379.');
      else out[key] = d;
    } else out[key] = cleanText(v, spec.max);
  });
  return { ok: errors.length === 0, errors: errors, settings: out };
}

/** Parse the ADMIN_EMAILS script property: comma / space / newline separated. */
function parseAdminEmails(s) {
  return String(s || '').split(/[\s,;]+/).map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); });
}

function isAdminEmail(email, allowList) {
  var e = String(email || '').trim().toLowerCase();
  return !!e && allowList.indexOf(e) !== -1;
}

/* Node.js export for unit tests (ignored inside Apps Script). */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LIMITS: LIMITS, CATEGORIES: CATEGORIES, ICONS: ICONS, IMAGES: IMAGES, PUBLIC_SETTINGS: PUBLIC_SETTINGS, REVIEW_STATUSES: REVIEW_STATUSES,
    cleanText: cleanText, sheetSafe: sheetSafe, unSheetSafe: unSheetSafe, parseBool: parseBool, parseNumber: parseNumber,
    slugify: slugify, isValidId: isValidId, toCents: toCents, effectiveDiscount: effectiveDiscount, computePrice: computePrice,
    formatMoney: formatMoney, formatPct: formatPct, validateReviewSubmission: validateReviewSubmission, reviewFingerprint: reviewFingerprint,
    buildPublicPayload: buildPublicPayload, isoDate: isoDate, validateServiceInput: validateServiceInput,
    validateStaffInput: validateStaffInput, validateSettingsInput: validateSettingsInput, parseAdminEmails: parseAdminEmails, isAdminEmail: isAdminEmail
  };
}
