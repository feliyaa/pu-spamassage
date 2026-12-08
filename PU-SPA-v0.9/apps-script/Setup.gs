/**
 * PU-SPA MASSAGE — one-time setup and Sheet menu.
 *
 * Run setup() once from the Apps Script editor (select "setup" in the
 * function list, then click Run). It is safe to run again: existing tabs keep
 * their data; only missing tabs are created and seeded.
 */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open the Apps Script editor from the Google Sheet (Extensions > Apps Script) and run setup() there.');
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone(TZ);

  var seeded = [];
  seedTab_(ss, 'services', SEED.services, seeded);
  seedTab_(ss, 'options', SEED.options, seeded);
  seedTab_(ss, 'staff', SEED.staff, seeded);
  seedTab_(ss, 'reviews', [], seeded);
  seedTab_(ss, 'settings', SEED.settings, seeded);
  applyValidation_(ss);

  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);

  if (!props.getProperty('ADMIN_EMAILS')) {
    var me = Session.getEffectiveUser().getEmail();
    if (me) props.setProperty('ADMIN_EMAILS', me);
  }
  clearPublicCache_();
  var msg = 'Setup complete. Seeded: ' + (seeded.length ? seeded.join(', ') : 'nothing (all tabs already had data)') +
    '. Admin emails: ' + (props.getProperty('ADMIN_EMAILS') || '(none — add ADMIN_EMAILS in Project Settings > Script Properties)');
  console.log(msg);
  return msg;
}

function seedTab_(ss, key, rows, seeded) {
  var def = SHEETS[key];
  var sheet = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
  var width = def.headers.length;
  sheet.getRange(1, 1, 1, width).setValues([def.headers]).setFontWeight('bold').setBackground('#F3DFDA').setFontColor('#4E2C35');
  sheet.setFrozenRows(1);
  // text columns stay plain text so nothing typed there can become a formula or a date
  var textCols = { services: ['service_id', 'service_name', 'description', 'category', 'icon', 'image', 'badge'],
    options: ['option_id', 'service_id', 'duration_label'], staff: ['staff_id', 'staff_name', 'position'],
    reviews: ['review_id', 'customer_name', 'review_text', 'created_at', 'moderation_status', 'moderated_at', 'moderated_by'],
    settings: ['setting_key', 'setting_value', 'notes'] }[key] || [];
  textCols.forEach(function (h) {
    var c = def.headers.indexOf(h) + 1;
    if (c > 0) sheet.getRange(2, c, sheet.getMaxRows() - 1, 1).setNumberFormat('@');
  });
  if (sheet.getLastRow() < 2 && rows.length) {
    sheet.getRange(2, 1, rows.length, width).setValues(rows.map(function (r) {
      return r.map(function (v) { return typeof v === 'string' ? sheetSafe(v) : v; });
    }));
    seeded.push(def.name);
  }
  sheet.autoResizeColumns(1, width);
  if (key === 'services' || key === 'reviews') sheet.setColumnWidth(def.headers.indexOf(key === 'services' ? 'description' : 'review_text') + 1, 420);
}

function applyValidation_(ss) {
  var bool = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  var setCol = function (key, header, rule) {
    var sheet = ss.getSheetByName(SHEETS[key].name);
    var c = SHEETS[key].headers.indexOf(header) + 1;
    sheet.getRange(2, c, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
  };
  var list = function (values) { return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build(); };
  var num = function (min, max) { return SpreadsheetApp.newDataValidation().requireNumberBetween(min, max).setAllowInvalid(false).build(); };
  setCol('services', 'active', bool);
  setCol('services', 'category', list(CATEGORIES));
  setCol('services', 'icon', list(ICONS));
  setCol('services', 'image', list(IMAGES));
  setCol('options', 'active', bool);
  setCol('options', 'price', num(0, LIMITS.PRICE_MAX));
  setCol('staff', 'active', bool);
  setCol('staff', 'discount_enabled', bool);
  setCol('staff', 'discount_percentage', num(0, LIMITS.DISCOUNT_MAX));
  setCol('reviews', 'moderation_status', list(REVIEW_STATUSES));
  setCol('reviews', 'rating', num(1, 5));
}

/* Sheet menu (desktop Google Sheets). */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('PU-SPA')
    .addItem('Refresh website now (clear 5-minute cache)', 'menuClearCache')
    .addItem('Run setup again (adds missing tabs only)', 'setup')
    .addToUi();
}

function menuClearCache() {
  clearPublicCache_();
  SpreadsheetApp.getActiveSpreadsheet().toast('Done. The website will show your latest changes on the next page load.', 'PU-SPA', 6);
}

/* Editing the Sheet directly also clears the website cache (simple trigger). */
function onEdit() {
  try { CacheService.getScriptCache().remove(CACHE_KEY); } catch (err) { /* ignore */ }
}
