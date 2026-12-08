/* Integration tests: real .gs code against the in-memory fake (tests/gas-fake.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv } = require('./gas-fake');

const ADMIN = 'raden@example.test', OWNER = 'owner@example.test';
function ready() {
  const g = makeEnv({ email: ADMIN });
  g.setup();
  g._props.ADMIN_EMAILS = ADMIN + ', ' + OWNER;
  return g;
}
const publicData = g => JSON.parse(g.doGet({ parameter: { api: 'public' } }).content);
const post = (g, body) => JSON.parse(g.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).content);
const review = (over = {}) => ({ action: 'review', name: 'Sarah', rating: 5, text: 'Such a calm and lovely visit.', website: '', elapsedMs: 15000, ...over });

test('setup() creates tabs, seeds data and is safe to re-run', () => {
  const g = ready();
  assert.deepEqual(Object.keys(g._sheets).sort(), ['Reviews', 'ServiceOptions', 'Services', 'Settings', 'Staff']);
  assert.equal(g._sheets.Services.getLastRow(), 15);
  assert.equal(g._props.SHEET_ID, 'FAKE_SHEET_ID');
  g.setup();
  assert.equal(g._sheets.Services.getLastRow(), 15, 'no duplicate seed');
});

test('public GET returns menu, staff and an empty review list', () => {
  const d = publicData(ready());
  assert.equal(d.ok, true);
  assert.equal(d.services.length, 14);
  assert.deepEqual(d.staff.map(s => [s.name, s.discount]), [['PU SPA', 0], ['Niki', 10]]);
  assert.equal(d.reviews.count, 0);
  assert.equal(d.reviews.average, null);
});

test('admin page and functions are refused for non-admins (server side)', () => {
  const g = ready();
  g.user.email = 'stranger@example.test';
  assert.match(g.doGet({ parameter: {} }).html, /Access restricted/);
  assert.match(g.doGet({ parameter: {} }).html, /stranger@example\.test/);
  for (const fn of ['adminGetData', 'adminClearCache']) assert.throws(() => g[fn](), /Not authorised/);
  assert.throws(() => g.adminSaveService({ service_name: 'Hack', category: 'massage', options: [{ price: 1 }] }), /Not authorised/);
  assert.throws(() => g.adminSetReviewStatus('x', 'approved'), /Not authorised/);
  g.user.email = '';   // anonymous visitor on the public deployment
  assert.match(g.doGet({ parameter: {} }).html, /Access restricted/);
  assert.throws(() => g.adminGetData(), /Not authorised/);
  g.user.email = OWNER.toUpperCase();
  assert.equal(g.doGet({ parameter: {} }).file, 'Admins');
  assert.equal(g.adminGetData().email, OWNER);
});

test('review: submit -> pending (hidden) -> approve -> public, formula-safe', () => {
  const g = ready();
  publicData(g); // warm the cache
  const r = post(g, review({ name: '=HYPERLINK("x")', text: '<img src=x onerror=alert(1)> really lovely visit' }));
  assert.deepEqual(r, { ok: true, status: 'pending' });
  assert.equal(publicData(g).reviews.count, 0, 'pending reviews stay private');
  const rows = g.adminGetData().reviews;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].moderation_status, 'pending');
  g.user.email = OWNER;
  g.adminSetReviewStatus(rows[0].review_id, 'approved');
  const pub = publicData(g);
  assert.equal(pub.reviews.count, 1);
  assert.equal(pub.reviews.average, 5);
  assert.deepEqual(Object.keys(pub.reviews.items[0]).sort(), ['date', 'name', 'rating', 'text']);
  assert.equal(pub.reviews.items[0].name, '=HYPERLINK("x")', 'shown as text');
  assert.equal(pub.reviews.items[0].date, '2026-12-08');
  assert.ok(!JSON.stringify(pub).includes(OWNER), 'moderator email never public');
  g.adminSetReviewStatus(rows[0].review_id, 'rejected');
  assert.equal(publicData(g).reviews.count, 0);
  g.adminDeleteReview(rows[0].review_id);
  assert.equal(g.adminGetData().reviews.length, 0);
});

test('review spam controls', () => {
  const g = ready();
  assert.equal(post(g, review({ website: 'bot' })).ok, true);
  assert.equal(post(g, review({ elapsedMs: 500 })).ok, true);
  assert.equal(g.adminGetData().reviews.length, 0, 'honeypot / too fast stored nothing');
  assert.equal(post(g, review({ rating: 9 })).ok, false);
  assert.equal(post(g, 'not json').ok, false);
  assert.equal(post(g, { action: 'adminSaveService' }).ok, false);
  assert.equal(post(g, 'x'.repeat(7000)).ok, false);
  post(g, review()); post(g, review());
  assert.equal(g.adminGetData().reviews.length, 1, 'duplicate ignored');
  for (let i = 0; i < 10; i++) post(g, review({ text: 'Different lovely review number ' + i }));
  assert.equal(g.adminGetData().reviews.length, 8, 'site-wide rate limit (8 per 10 min)');
  assert.match(post(g, review({ text: 'Yet another lovely review here' })).error, /lot of reviews/);
  g.adminSaveSettings({ reviews_enabled: false });
  assert.match(post(g, review({ text: 'Closed now but trying anyway' })).error, /closed/);
});

test('admin edits flow to the public API immediately (cache cleared)', () => {
  const g = ready();
  assert.equal(publicData(g).services.find(s => s.id === 'remedial').options[0].price, 70);
  const svc = g.adminGetData().services.find(s => s.service_id === 'remedial');
  g.adminSaveService({ ...svc, description: 'Updated', options: [{ option_id: 'remedial-60', duration_minutes: 60, price: 72 }, { duration_minutes: 90, price: 99 }] });
  const pub = publicData(g).services.find(s => s.id === 'remedial');
  assert.deepEqual(pub.options.map(o => [o.minutes, o.price]), [[60, 72], [90, 99]]);
  assert.equal(pub.description, 'Updated');
  g.adminSetServiceActive('remedial', false);
  assert.ok(!publicData(g).services.some(s => s.id === 'remedial'));
  const added = g.adminSaveService({ service_name: 'Brow Wax', category: 'waxing', options: [{ duration_minutes: '', price: 20 }] });
  assert.equal(added.service_id, 'brow-wax');
  assert.ok(publicData(g).services.some(s => s.id === 'brow-wax'));
  g.adminDeleteService('brow-wax');
  assert.ok(!publicData(g).services.some(s => s.id === 'brow-wax'));
  assert.throws(() => g.adminSaveService({ service_name: 'X', category: 'massage', options: [] }));
});

test('staff discount switch + price checker use the Sheet values', () => {
  const g = ready();
  assert.deepEqual(JSON.parse(JSON.stringify(g.adminQuote('deep-tissue-60', 'niki'))), { original: '$75', discount: '10%', saving: '$7.50', final: '$67.50' });
  const niki = g.adminGetData().staff.find(s => s.staff_id === 'niki');
  g.adminSaveStaff({ ...niki, discount_enabled: false });
  assert.equal(publicData(g).staff.find(s => s.id === 'niki').discount, 0);
  assert.equal(g.adminQuote('deep-tissue-60', 'niki').final, '$75');
  g.adminSaveStaff({ ...niki, discount_percentage: 15, discount_enabled: true, staff_name: 'Niki R.' });
  assert.deepEqual(publicData(g).staff.find(s => s.id === 'niki'), { id: 'niki', name: 'Niki R.', position: 'New therapist', discount: 15 });
  g.adminSaveStaff({ ...niki, active: false });
  assert.equal(publicData(g).staff.length, 1);
  g.adminSaveStaff({ staff_name: 'Maya', position: 'Therapist', discount_percentage: 0 });
  assert.ok(publicData(g).staff.some(s => s.name === 'Maya'));
  assert.throws(() => g.adminSaveStaff({ staff_name: 'Bad', discount_percentage: 200 }));
});

test('every admin write clears the public cache immediately', () => {
  const g = ready();
  const review = () => { g.doPost({ postData: { contents: JSON.stringify({ action: 'review', name: 'Ann', rating: 5, text: 'Lovely visit ' + Math.random(), website: '', elapsedMs: 9000 }) } }); return g.adminGetData().reviews[0].review_id; };
  const svc = () => g.adminGetData().services.find(s => s.service_id === 'remedial');
  const niki = () => g.adminGetData().staff.find(s => s.staff_id === 'niki');
  const writes = {
    adminSaveService: () => g.adminSaveService(svc()),
    adminSetServiceActive: () => g.adminSetServiceActive('remedial', true),
    adminDeleteService: () => { g.adminSaveService({ service_name: 'Temp', category: 'waxing', options: [{ price: 1 }] }); publicData(g); g.adminDeleteService('temp'); },
    adminSaveStaff: () => g.adminSaveStaff(niki()),
    adminDeleteStaff: () => { g.adminSaveStaff({ staff_name: 'Temp', discount_percentage: 0 }); publicData(g); g.adminDeleteStaff('temp'); },
    adminSaveSettings: () => g.adminSaveSettings({ promo_enabled: true }),
    adminSetReviewStatus: () => { const id = review(); publicData(g); g.adminSetReviewStatus(id, 'approved'); },
    adminDeleteReview: () => { const id = review(); publicData(g); g.adminDeleteReview(id); },
    adminClearCache: () => g.adminClearCache()
  };
  for (const [name, fn] of Object.entries(writes)) {
    publicData(g);
    assert.ok(g._cache.public_payload_v1, 'cache warm before ' + name);
    fn();
    assert.equal(g._cache.public_payload_v1, undefined, name + ' must clear the cache');
  }
  publicData(g); g.onEdit();
  assert.equal(g._cache.public_payload_v1, undefined, 'direct Sheet edits clear it too');
});
