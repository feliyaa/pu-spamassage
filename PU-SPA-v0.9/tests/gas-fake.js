/* Minimal in-memory fake of the Apps Script services used by the backend,
   so Code.gs / Admin.gs / Setup.gs can be exercised in Node. */
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');

function makeSheet(name) {
  const rows = [];
  const get = (r, c) => (rows[r - 1] && rows[r - 1][c - 1] !== undefined ? rows[r - 1][c - 1] : '');
  const set = (r, c, v) => { while (rows.length < r) rows.push([]); if (typeof v === 'string' && v.startsWith("'")) v = v.slice(1); rows[r - 1][c - 1] = v; };
  const range = (r, c, nr = 1, nc = 1) => ({
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => get(r + i, c + j))),
    setValues: (vals) => { vals.forEach((row, i) => row.forEach((v, j) => set(r + i, c + j, v))); return range(r, c, nr, nc); },
    setValue: (v) => { set(r, c, v); return range(r, c, nr, nc); },
    setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; },
    setNumberFormat() { return this; }, setDataValidation() { return this; }
  });
  return {
    _rows: rows, getName: () => name, getRange: range, setFrozenRows() {}, autoResizeColumns() {}, setColumnWidth() {},
    getLastRow: () => { let n = rows.length; while (n > 0 && (!rows[n - 1] || rows[n - 1].every(v => v === '' || v === undefined))) n--; return n; },
    getMaxRows: () => 1000,
    appendRow(vals) { const r = this.getLastRow() + 1; vals.forEach((v, j) => set(r, j + 1, v)); },
    deleteRow(r) { rows.splice(r - 1, 1); }
  };
}

function makeEnv({ email = '' } = {}) {
  const sheets = {};
  const ss = {
    getId: () => 'FAKE_SHEET_ID', setSpreadsheetTimeZone() {},
    getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)),
    getSheets: () => Object.values(sheets), deleteSheet: s => delete sheets[s.getName()]
  };
  const props = {}, cache = {};
  const builder = () => { const b = { requireCheckbox: () => b, requireValueInList: () => b, setAllowInvalid: () => b, requireNumberBetween: () => b, build: () => ({}) }; return b; };
  const env = {
    user: { email },
    console: { log() {}, error() {}, warn() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, newDataValidation: builder },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      formatDate: (d, tz, fmt) => fmt.includes('HH') && fmt.startsWith('yyyy') ? '2026-12-08T16:00:00+11:00' : '261208160000',
      getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()], base64EncodeWebSafe: b => Buffer.from(b).toString('base64url')
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: c => ({ content: c, setMimeType() { return this; } }) },
    HtmlService: {
      createHtmlOutput: h => ({ html: h, setTitle() { return this; }, addMetaTag() { return this; } }),
      createHtmlOutputFromFile: f => ({ file: f, setTitle() { return this; }, addMetaTag() { return this; } })
    },
    _sheets: sheets, _props: props, _cache: cache
  };
  env.Session = { getActiveUser: () => ({ getEmail: () => env.user.email }), getEffectiveUser: () => ({ getEmail: () => 'owner@example.test' }) };
  const ctx = vm.createContext(env);
  for (const f of ['Logic.gs', 'Seed.gs', 'Code.gs', 'Admin.gs', 'Setup.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script', f), 'utf8'), ctx, { filename: f });
  return ctx;
}
module.exports = { makeEnv };
