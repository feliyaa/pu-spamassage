/**
 * PU-SPA MASSAGE — admin dashboard server functions.
 *
 * Every function the dashboard can call starts with requireAdmin_(), which
 * checks the signed-in Google account against the ADMIN_EMAILS script
 * property. Nothing in the browser can skip this check.
 * Functions ending in "_" are private: google.script.run cannot call them.
 */

function renderAdmin_() {
  var email = currentEmail_();
  var allowed = isAdminEmail(email, adminEmails_());
  if (!allowed) {
    var t = HtmlService.createHtmlOutput(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<body style="font-family:system-ui,sans-serif;background:#F8F1EA;color:#3F2A2E;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center">' +
      '<div style="max-width:420px"><h1 style="font-weight:500">Access restricted</h1>' +
      '<p>This page is only for PU-SPA administrators.</p>' +
      (email ? '<p style="font-size:14px;color:#74605E">You are signed in as <b>' + escapeHtml_(email) + '</b>, which is not on the admin list.</p>'
             : '<p style="font-size:14px;color:#74605E">Please open the admin link while signed in to your Google account.</p>') +
      '</div></body>');
    return t.setTitle('PU-SPA Admin').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createHtmlOutputFromFile('Admins')
    .setTitle('PU-SPA Admin')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

function currentEmail_() {
  try { return String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (err) { return ''; }
}

function adminEmails_() {
  return parseAdminEmails(PropertiesService.getScriptProperties().getProperty('ADMIN_EMAILS'));
}

function requireAdmin_() {
  var email = currentEmail_();
  if (!isAdminEmail(email, adminEmails_())) throw new Error('Not authorised. Please sign in with an administrator account.');
  return email;
}

/** Run a write under the script lock, then clear the website cache. */
function withWriteLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('Someone else is saving right now. Please try again in a moment.');
  try { var out = fn(); clearPublicCache_(); return out; } finally { lock.releaseLock(); }
}

/* ------------------------------------------------------------- reading */

function adminGetData() {
  var email = requireAdmin_();
  var services = readRows_('services'), options = readRows_('options');
  var clean = function (o) { var c = {}; Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k] instanceof Date ? o[k].toISOString() : unSheetSafe(o[k]); }); return c; };
  return {
    email: email,
    services: services.map(function (s) {
      var c = clean(s);
      c.active = parseBool(s.active, false);
      c.options = options.filter(function (o) { return String(o.service_id) === String(s.service_id); })
        .sort(function (a, b) { return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0); })
        .map(function (o) { var x = clean(o); x.active = parseBool(o.active, false); return x; });
      return c;
    }).sort(function (a, b) { return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0); }),
    staff: readRows_('staff').map(function (p) {
      var c = clean(p); c.active = parseBool(p.active, false); c.discount_enabled = parseBool(p.discount_enabled, false); return c;
    }).sort(function (a, b) { return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0); }),
    reviews: readRows_('reviews').map(clean).map(function (r) { r.moderation_status = String(r.moderation_status || 'pending').toLowerCase(); return r; })
      .sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? 1 : -1; }),
    settings: (function () { var s = readSettings_(), out = {}; Object.keys(PUBLIC_SETTINGS).forEach(function (k) { out[k] = s.hasOwnProperty(k) ? s[k] : PUBLIC_SETTINGS[k].def; }); return out; })(),
    meta: { categories: CATEGORIES, icons: ICONS, images: IMAGES, limits: LIMITS }
  };
}

/* ------------------------------------------------------------ services */

function adminSaveService(input) {
  requireAdmin_();
  var v = validateServiceInput(input);
  if (!v.ok) throw new Error(v.errors.join(' '));
  var svc = v.service;
  return withWriteLock_(function () {
    var services = readRows_('services');
    var existing = svc.service_id ? services.filter(function (s) { return String(s.service_id) === svc.service_id; })[0] : null;
    if (svc.service_id && !existing) throw new Error('That treatment no longer exists. Please refresh.');
    if (!existing) {
      svc.service_id = uniqueId_(svc.service_name, services.map(function (s) { return String(s.service_id); }));
      if (svc.sort_order === 999) svc.sort_order = services.reduce(function (m, s) { return Math.max(m, Number(s.sort_order) || 0); }, 0) + 10;
      appendRow_('services', svc);
    } else {
      writeRow_('services', existing._row, svc);
    }
    // replace this treatment's options
    var options = readRows_('options');
    var mine = options.filter(function (o) { return String(o.service_id) === svc.service_id; });
    var allIds = options.filter(function (o) { return String(o.service_id) !== svc.service_id; }).map(function (o) { return String(o.option_id); });
    deleteRows_('options', mine.map(function (o) { return o._row; }));
    svc.options.forEach(function (o, i) {
      var id = o.option_id && allIds.indexOf(o.option_id) === -1 ? o.option_id
        : uniqueId_(svc.service_id + '-' + (o.duration_minutes || (i + 1)), allIds);
      allIds.push(id);
      appendRow_('options', { option_id: id, service_id: svc.service_id, duration_minutes: o.duration_minutes, duration_label: o.duration_label, price: o.price, active: o.active, sort_order: i + 1 });
    });
    return { ok: true, service_id: svc.service_id };
  });
}

function adminSetServiceActive(serviceId, active) {
  requireAdmin_();
  return withWriteLock_(function () {
    var s = readRows_('services').filter(function (r) { return String(r.service_id) === String(serviceId); })[0];
    if (!s) throw new Error('Treatment not found.');
    getSheet_('services').getRange(s._row, SHEETS.services.headers.indexOf('active') + 1).setValue(!!active);
    return { ok: true };
  });
}

function adminDeleteService(serviceId) {
  requireAdmin_();
  return withWriteLock_(function () {
    var s = readRows_('services').filter(function (r) { return String(r.service_id) === String(serviceId); })[0];
    if (!s) throw new Error('Treatment not found.');
    deleteRows_('options', readRows_('options').filter(function (o) { return String(o.service_id) === String(serviceId); }).map(function (o) { return o._row; }));
    deleteRows_('services', [s._row]);
    return { ok: true };
  });
}

/* --------------------------------------------------------------- staff */

function adminSaveStaff(input) {
  requireAdmin_();
  var v = validateStaffInput(input);
  if (!v.ok) throw new Error(v.errors.join(' '));
  var p = v.staff;
  return withWriteLock_(function () {
    var staff = readRows_('staff');
    var existing = p.staff_id ? staff.filter(function (s) { return String(s.staff_id) === p.staff_id; })[0] : null;
    if (p.staff_id && !existing) throw new Error('That therapist no longer exists. Please refresh.');
    if (!existing) {
      p.staff_id = uniqueId_(p.staff_name, staff.map(function (s) { return String(s.staff_id); }));
      if (p.sort_order === 999) p.sort_order = staff.length + 1;
      appendRow_('staff', p);
    } else writeRow_('staff', existing._row, p);
    return { ok: true, staff_id: p.staff_id };
  });
}

function adminDeleteStaff(staffId) {
  requireAdmin_();
  return withWriteLock_(function () {
    var s = readRows_('staff').filter(function (r) { return String(r.staff_id) === String(staffId); })[0];
    if (!s) throw new Error('Therapist not found.');
    deleteRows_('staff', [s._row]);
    return { ok: true };
  });
}

/* ------------------------------------------------------------- reviews */

function adminSetReviewStatus(reviewId, status) {
  var email = requireAdmin_();
  if (REVIEW_STATUSES.indexOf(status) === -1) throw new Error('Unknown status.');
  return withWriteLock_(function () {
    var r = readRows_('reviews').filter(function (x) { return String(x.review_id) === String(reviewId); })[0];
    if (!r) throw new Error('Review not found.');
    var h = SHEETS.reviews.headers;
    var sheet = getSheet_('reviews');
    sheet.getRange(r._row, h.indexOf('moderation_status') + 1).setValue(status);
    sheet.getRange(r._row, h.indexOf('moderated_at') + 1).setValue(Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"));
    sheet.getRange(r._row, h.indexOf('moderated_by') + 1).setValue(email);
    return { ok: true };
  });
}

function adminDeleteReview(reviewId) {
  requireAdmin_();
  return withWriteLock_(function () {
    var r = readRows_('reviews').filter(function (x) { return String(x.review_id) === String(reviewId); })[0];
    if (!r) throw new Error('Review not found.');
    deleteRows_('reviews', [r._row]);
    return { ok: true };
  });
}

/* ------------------------------------------------------------ settings */

function adminSaveSettings(input) {
  requireAdmin_();
  var v = validateSettingsInput(input);
  if (!v.ok) throw new Error(v.errors.join(' '));
  return withWriteLock_(function () {
    var rows = readRows_('settings');
    Object.keys(v.settings).forEach(function (key) {
      var row = rows.filter(function (r) { return String(r.setting_key) === key; })[0];
      var value = v.settings[key];
      if (row) getSheet_('settings').getRange(row._row, 2).setValue(sheetSafe(value));
      else appendRow_('settings', { setting_key: key, setting_value: value, notes: '' });
    });
    return { ok: true };
  });
}

/** Price checker: the authoritative price for a treatment option + therapist, straight from the Sheet. */
function adminQuote(optionId, staffId) {
  requireAdmin_();
  var o = readRows_('options').filter(function (x) { return String(x.option_id) === String(optionId); })[0];
  if (!o) throw new Error('Treatment option not found.');
  var s = readRows_('staff').filter(function (x) { return String(x.staff_id) === String(staffId); })[0];
  var q = computePrice(parseNumber(o.price), effectiveDiscount(s));
  return {
    original: formatMoney(q.originalCents), discount: formatPct(q.discountPct),
    saving: formatMoney(q.discountCents), final: formatMoney(q.finalCents)
  };
}

/** Clear the website's 5-minute cache so Sheet edits show immediately. */
function adminClearCache() {
  requireAdmin_();
  clearPublicCache_();
  return { ok: true };
}
