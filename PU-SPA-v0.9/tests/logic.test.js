/* Unit tests for apps-script/Logic.gs and site/js/pricing.js.  Run: node --test tests/ */
require('../tools/gs-loader');
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../apps-script/Logic.gs');
const P = require('../site/js/pricing.js');
const { SEED } = require('../apps-script/Seed.gs');
const fs = require('fs'), path = require('path');

test('computePrice: same results in Logic.gs and pricing.js', () => {
  const cases = [[70, 10, 6300], [75, 10, 6750], [40, 0, 4000], [115, 10, 10350], [65, 12.5, 5688], [0, 10, 0], [99.99, 10, 8999], [55, 100, 550], [45, -5, 4500]];
  for (const [price, pct, final] of cases) {
    assert.equal(L.computePrice(price, pct).finalCents, final, `Logic ${price} @ ${pct}%`);
    assert.deepEqual(P.computePrice(price, pct), L.computePrice(price, pct), `twin ${price} @ ${pct}%`);
  }
  assert.equal(L.computePrice(70, 10).discountCents, 700);
});

test('formatMoney: whole dollars when exact, cents otherwise', () => {
  for (const [c, s] of [[6300, '$63'], [6750, '$67.50'], [5688, '$56.88'], [5, '$0.05'], [0, '$0'], [-700, '-$7']]) {
    assert.equal(L.formatMoney(c), s); assert.equal(P.formatMoney(c), s);
  }
});

test('effectiveDiscount honours discount_enabled', () => {
  assert.equal(L.effectiveDiscount({ discount_percentage: 10, discount_enabled: true }), 10);
  assert.equal(L.effectiveDiscount({ discount_percentage: 10, discount_enabled: false }), 0);
  assert.equal(L.effectiveDiscount({ discount_percentage: '10%', discount_enabled: 'TRUE' }), 10);
  assert.equal(L.effectiveDiscount({ discount_percentage: 'abc', discount_enabled: true }), 0);
  assert.equal(L.effectiveDiscount({ discount_percentage: 500, discount_enabled: true }), 90);
  assert.equal(L.effectiveDiscount(null), 0);
});

test('sheetSafe neutralises formula injection', () => {
  for (const v of ['=HYPERLINK("http://x")', '+1+1', '-2', '@SUM(A1)', '\t=1']) assert.ok(L.sheetSafe(v).startsWith("'"), v);
  assert.equal(L.sheetSafe('Lovely massage'), 'Lovely massage');
  assert.equal(L.sheetSafe(5), 5);
  assert.equal(L.unSheetSafe("'=1+1"), '=1+1');
  assert.equal(L.unSheetSafe("'quoted"), "'quoted");
});

test('cleanText strips control and bidi characters, trims and limits', () => {
  assert.equal(L.cleanText('  Hi\u0000 there\u202E  '), 'Hi there');
  assert.equal(L.cleanText('a\n\n\n\nb', 100, true), 'a\n\nb');
  assert.equal(L.cleanText('a\nb', 100, false), 'a b');
  assert.equal(L.cleanText('x'.repeat(50), 10).length, 10);
  assert.equal(L.cleanText(null), '');
});

test('validateReviewSubmission', () => {
  const ok = { name: 'Sarah K.', rating: 5, text: 'Wonderful massage, so relaxing.', website: '', elapsedMs: 20000 };
  assert.equal(L.validateReviewSubmission(ok).ok, true);
  assert.equal(L.validateReviewSubmission({ ...ok, website: 'http://spam' }).silent, true);
  assert.equal(L.validateReviewSubmission({ ...ok, elapsedMs: 900 }).silent, true);
  assert.equal(L.validateReviewSubmission({ ...ok, rating: 6 }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, rating: 4.5 }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, rating: '3' }).ok, true);
  assert.equal(L.validateReviewSubmission({ ...ok, name: 'A' }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, name: '12345' }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, text: 'short' }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, text: 'y'.repeat(1001) }).ok, false);
  assert.equal(L.validateReviewSubmission({ ...ok, text: 'Great! visit https://spam.example now' }).ok, false);
  const xss = L.validateReviewSubmission({ ...ok, name: '<img src=x onerror=alert(1)>', text: '<script>alert(1)</script> lovely place' });
  assert.equal(xss.ok, true, 'markup is stored as text; the site renders it with textContent');
});

test('buildPublicPayload exposes only active/approved/allowlisted data', () => {
  const raw = {
    services: [
      { service_id: 'a', service_name: 'A', description: 'd', category: 'massage', active: true, sort_order: 2, icon: 'pulse', image: 'oil', badge: '' },
      { service_id: 'b', service_name: 'B', description: '', category: 'nope', active: 'TRUE', sort_order: 1, icon: '<x>', image: '../../etc', badge: '' },
      { service_id: 'c', service_name: 'Hidden', category: 'massage', active: false, sort_order: 0 },
      { service_id: 'BAD ID', service_name: 'Bad', category: 'massage', active: true }
    ],
    options: [
      { option_id: 'a-60', service_id: 'a', duration_minutes: 60, price: 70, active: true, sort_order: 1 },
      { option_id: 'a-90', service_id: 'a', duration_minutes: 90, price: 95, active: true, sort_order: 2 },
      { option_id: 'a-x', service_id: 'a', duration_minutes: 120, price: 120, active: false },
      { option_id: 'b-1', service_id: 'b', duration_minutes: '', price: 45, active: true },
      { option_id: 'c-1', service_id: 'c', duration_minutes: 60, price: 1, active: true }
    ],
    staff: [
      { staff_id: 'pu', staff_name: 'PU SPA', position: 'Senior', discount_percentage: 0, discount_enabled: false, active: true, sort_order: 1 },
      { staff_id: 'niki', staff_name: 'Niki', position: 'New', discount_percentage: 10, discount_enabled: true, active: true, sort_order: 2 },
      { staff_id: 'off', staff_name: 'Gone', discount_percentage: 50, discount_enabled: true, active: false }
    ],
    reviews: [
      { review_id: 'r1', customer_name: 'Ann', rating: 5, review_text: 'Great', created_at: '2026-12-01T10:00:00+11:00', moderation_status: 'approved', moderated_by: 'admin@example.com' },
      { review_id: 'r2', customer_name: 'Bea', rating: 4, review_text: 'Good', created_at: '2026-12-03T10:00:00+11:00', moderation_status: 'Approved' },
      { review_id: 'r3', customer_name: 'Spam', rating: 1, review_text: 'x', created_at: '2026-12-04', moderation_status: 'pending' },
      { review_id: 'r4', customer_name: 'No', rating: 1, review_text: 'y', created_at: '2026-12-04', moderation_status: 'rejected' }
    ],
    settings: { whatsapp_number: '+61 433 953 379', promo_enabled: 'FALSE', secret_thing: 'hide me', price_note: '=cmd' }
  };
  const out = L.buildPublicPayload(raw, 'now');
  assert.deepEqual(out.services.map(s => s.id), ['b', 'a']);
  assert.deepEqual(out.services[1].options.map(o => o.id), ['a-60', 'a-90']);
  assert.equal(out.services[0].category, 'massage');
  assert.equal(out.services[0].icon, 'flower');
  assert.equal(out.services[0].image, 'towels');
  assert.equal(out.services[0].options[0].minutes, null);
  assert.deepEqual(out.staff.map(p => [p.id, p.discount]), [['pu', 0], ['niki', 10]]);
  assert.equal(out.reviews.count, 2);
  assert.equal(out.reviews.average, 4.5);
  assert.deepEqual(Object.keys(out.reviews.items[0]).sort(), ['date', 'name', 'rating', 'text']);
  assert.equal(out.reviews.items[0].name, 'Bea');
  assert.equal(out.reviews.items[0].date, '2026-12-03');
  assert.ok(!JSON.stringify(out).includes('admin@example.com'));
  assert.ok(!JSON.stringify(out).includes('hide me'));
  assert.equal(out.settings.whatsapp_number, '61433953379');
  assert.equal(out.settings.promo_enabled, false);
});

test('admin input validation', () => {
  const v = L.validateServiceInput({ service_name: ' Hot Stone ', category: 'massage', options: [{ duration_minutes: '60', price: '90' }, { duration_minutes: '', price: '45.5' }] });
  assert.equal(v.ok, true);
  assert.deepEqual(v.service.options.map(o => [o.duration_minutes, o.price]), [[60, 90], ['', 45.5]]);
  assert.equal(L.validateServiceInput({ service_name: 'X', category: 'massage', options: [] }).ok, false);
  assert.equal(L.validateServiceInput({ service_name: 'Ok name', category: 'hack', options: [{ price: 1 }] }).ok, false);
  assert.equal(L.validateServiceInput({ service_name: 'Ok name', category: 'massage', options: [{ price: -1 }] }).ok, false);
  assert.equal(L.validateServiceInput({ service_name: 'Ok name', category: 'massage', options: [{ price: 10, duration_minutes: 12.5 }] }).ok, false);
  assert.equal(L.validateServiceInput({ service_id: '../x', service_name: 'Ok', category: 'massage', options: [{ price: 1 }] }).service.service_id, '');
  assert.equal(L.validateStaffInput({ staff_name: 'Niki', discount_percentage: '10' }).staff.discount_percentage, 10);
  assert.equal(L.validateStaffInput({ staff_name: 'Niki', discount_percentage: '95' }).ok, false);
  assert.equal(L.validateSettingsInput({ whatsapp_number: '12' }).ok, false);
  assert.deepEqual(L.validateSettingsInput({ whatsapp_number: '+61 433 953 379', hacker: 1 }).settings, { whatsapp_number: '61433953379' });
});

test('admin allowlist', () => {
  const list = L.parseAdminEmails(' Raden@Example.com, owner@example.com\nnot-an-email ');
  assert.deepEqual(list, ['raden@example.com', 'owner@example.com']);
  assert.equal(L.isAdminEmail('RADEN@example.com', list), true);
  assert.equal(L.isAdminEmail('', list), false);
  assert.equal(L.isAdminEmail('someone@else.com', list), false);
});

test('WhatsApp message (exact text)', () => {
  const svc = { name: 'Remedial Massage' }, opt = { minutes: 60, label: '', price: 70 };
  const msg = P.buildWhatsAppMessage({ name: 'Jane', phone: '0400 000 000', guests: '1', date: '2026-12-20', time: '14:00', notes: '' },
    P.quote(svc, opt, { name: 'Niki', discount: 10 }));
  assert.equal(msg, 'Hello PU SPA & Massage, I would like to request a booking.\n\nName: Jane\nPhone: 0400 000 000\nTreatment: Remedial Massage\nDuration: 60 minutes\nTherapist: Niki\nOriginal price: $70\nDiscount: 10%\nFinal price: $63\nNumber of guests: 1\nPreferred date: 2026-12-20\nPreferred time: 14:00\nNotes: None\n\nPlease confirm availability.');
  const wax = P.buildWhatsAppMessage({ name: 'J', phone: '1', guests: '2', date: 'd', time: 't', notes: 'n' }, P.quote({ name: 'Under Arm Waxing' }, { minutes: null, label: '', price: 45 }, { name: 'PU SPA', discount: 0 }));
  assert.ok(!wax.includes('Duration:'));
  assert.ok(wax.includes('Discount: None\nFinal price: $45'));
});

test('seed data matches the Instagram menu and the website fallback copy', () => {
  const price = id => SEED.options.find(o => o[0] === id)[4];
  const expected = { 'back-neck-shoulder-30': 40, 'remedial-60': 70, 'deep-tissue-60': 75, 'balinese-60': 70, 'hot-stone-60': 90, 'foot-reflexology-60': 65, 'face-totok-60': 55, 'body-scrub-60': 65,
    'wax-under-arm-1': 45, 'wax-half-legs-1': 60, 'wax-full-legs-1': 110, 'relax-ritual-90': 95, 'rejuvenate-ritual-105': 115, 'glow-ritual-105': 120 };
  for (const [id, p] of Object.entries(expected)) assert.equal(price(id), p, id);
  const src = fs.readFileSync(path.join(__dirname, '../site/js/fallback-data.js'), 'utf8');
  const fb = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const generated = require('../tools/build-fallback.js');
  assert.deepEqual(fb.services, generated.services);
  assert.deepEqual(fb.staff, generated.staff);
  assert.equal(fb.reviews.count, 0, 'no fake reviews in the fallback');
});

test('booking url: BeNotely is primary and Fresha stays the fallback', () => {
  const B = require('../site/js/booking.js');
  const page = 'https://benotely.com/pu-spamassage-com';
  assert.equal(B.httpUrl('  ' + page + ' '), page);
  assert.equal(B.httpUrl('javascript:alert(1)'), '');
  assert.equal(B.httpUrl('https://user:pass@benotely.com/x'), '');
  assert.equal(B.httpUrl('not a url'), '');
  assert.deepEqual(B.onlineUrl({ benotelyUrl: page, freshaEnabled: true, freshaUrl: 'https://www.fresha.com/a/x' }), { url: page, kind: 'benotely' });
  assert.deepEqual(B.onlineUrl({ benotelyUrl: '', freshaEnabled: true, freshaUrl: 'https://www.fresha.com/a/x' }), { url: 'https://www.fresha.com/a/x', kind: 'fresha' });
  assert.deepEqual(B.onlineUrl({ freshaEnabled: false, freshaUrl: 'https://www.fresha.com/a/x' }), { url: '', kind: '' });
  assert.deepEqual(B.onlineUrl({}), { url: '', kind: '' });

  const prev = global.PUSPA_CONFIG;
  function link(attrs) {
    const el = { attrs: Object.assign({}, attrs), hidden: false };
    el.getAttribute = (k) => (Object.prototype.hasOwnProperty.call(el.attrs, k) ? el.attrs[k] : null);
    el.setAttribute = (k, v) => { el.attrs[k] = v; };
    el.removeAttribute = (k) => { delete el.attrs[k]; };
    el.hasAttribute = (k) => Object.prototype.hasOwnProperty.call(el.attrs, k);
    Object.defineProperty(el, 'href', { get() { return el.attrs.href || ''; }, set(v) { el.attrs.href = v; } });
    Object.defineProperty(el, 'target', { get() { return el.attrs.target || ''; }, set(v) { el.attrs.target = v; } });
    Object.defineProperty(el, 'rel', { get() { return el.attrs.rel || ''; }, set(v) { el.attrs.rel = v; } });
    return el;
  }
  const online = link({ href: '#booking', 'data-fallback': '#booking' });
  const fresha = link({ href: '#booking' });
  const onlinePanel = link({});
  const freshaPanel = link({});
  const doc = {
    querySelectorAll(sel) {
      return {
        '[data-book-online]': [online],
        '[data-online-panel]': [onlinePanel],
        '[data-fresha-panel]': [freshaPanel],
        '[data-fresha]': [fresha]
      }[sel] || [];
    }
  };
  global.PUSPA_CONFIG = { benotelyUrl: page, freshaEnabled: true, freshaUrl: 'https://www.fresha.com/a/x' };
  B.apply(doc);
  assert.equal(online.attrs.href, page);
  assert.equal(online.attrs.target, '_blank');
  assert.equal(online.attrs.rel, 'noopener noreferrer');
  assert.equal(onlinePanel.hidden, false);
  assert.equal(freshaPanel.hidden, true);
  assert.equal(fresha.attrs.href, '#booking', 'WhatsApp treatment shortcuts are not sent to BeNotely');

  global.PUSPA_CONFIG = { benotelyUrl: '', freshaEnabled: false, freshaUrl: '' };
  B.apply(doc);
  assert.equal(online.attrs.href, '#booking');
  assert.equal(online.attrs.target, undefined);
  assert.equal(onlinePanel.hidden, true);

  global.PUSPA_CONFIG = { benotelyUrl: 'javascript:alert(1)', freshaEnabled: true, freshaUrl: 'https://www.fresha.com/a/x' };
  B.apply(doc);
  assert.equal(online.attrs.href, 'https://www.fresha.com/a/x');
  assert.equal(fresha.attrs.href, 'https://www.fresha.com/a/x');
  assert.equal(fresha.attrs.rel, 'noopener noreferrer');
  assert.equal(freshaPanel.hidden, false);
  assert.equal(onlinePanel.hidden, true);
  global.PUSPA_CONFIG = prev;
});

test('nothing private is committed (public repo)', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const roots = ['../site', '../apps-script', '../docs', '../docs-new', '../tests', '../tools'].map(r => path.join(__dirname, r)).filter(fs.existsSync);
  const files = roots.flatMap(walk).filter(f => /\.(html|js|gs|json|css|txt|xml|md)$/.test(f) && !/node_modules/.test(f) && path.basename(f) !== 'PRIVATE-SETUP-VALUES.md');
  assert.ok(files.some(f => /SETUP\.md$/.test(f)), 'docs were scanned');
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');
    assert.ok(!/[A-Za-z0-9._%+-]+@(gmail|googlemail|outlook|hotmail|yahoo|icloud)\.com/i.test(t), 'email address in ' + f);
    assert.ok(!/docs\.google\.com\/spreadsheets\/d\/|1[A-Za-z0-9_-]{40,}/.test(t), 'possible Sheet ID in ' + f);
  }
});
