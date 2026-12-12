/* Browser tests + screenshots (Playwright, headless Chrome).
   Run: python3 -m http.server 8790 --directory site  &  node tests/e2e.js
   PW_PATH can point at a playwright-core install. */
const { chromium } = require(process.env.PW_PATH || '/workspace/pu-spa/tools/node_modules/playwright-core');
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { makeEnv } = require('./gas-fake');
const BASE = process.env.BASE || 'http://127.0.0.1:8790/';
const OUT = process.env.OUT || '/workspace/pu-spa/screens/v1.0';
const API = 'https://script.google.com/macros/s/TESTDEPLOYMENT123/exec';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name) => { results.push('PASS ' + name); console.log('PASS', name); };

/* ---------- a stub API payload built by the real backend code ---------- */
function stubPayload({ reviews = true } = {}) {
  const g = makeEnv({ email: 'raden@example.test' });
  g.setup(); g._props.ADMIN_EMAILS = 'raden@example.test';
  const svc = g.adminGetData().services.find(s => s.service_id === 'balinese');
  g.adminSaveService({ ...svc, options: [{ duration_minutes: 60, price: 70 }, { duration_minutes: 90, price: 95 }] });
  if (reviews) {
    const post = (b) => g.doPost({ postData: { contents: JSON.stringify({ action: 'review', website: '', elapsedMs: 9000, ...b }) } });
    post({ name: 'Amelia', rating: 5, text: 'Absolutely lovely Balinese massage. I left feeling so light and relaxed.' });
    post({ name: '<img src=x onerror="window.__xss=1">', rating: 4, text: '<script>window.__xss=2</script><b>Bold?</b> Great hot stone treatment, will come back.' });
    post({ name: 'Mei', rating: 5, text: 'Kind staff, calm room and a really good deep tissue massage.\nHighly recommend.' });
    for (const r of g.adminGetData().reviews) g.adminSetReviewStatus(r.review_id, 'approved');
  }
  return JSON.parse(g.doGet({ parameter: { api: 'public' } }).content);
}

async function newPage(browser, { w = 1440, api = '', handler = null, reduced = true } = {}) {
  const mob = w < 600;
  const ctx = await browser.newContext({ viewport: { width: w, height: mob ? 844 : (w < 1000 ? 1180 : 900) }, isMobile: mob, hasTouch: mob, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.route(/google\.com\/maps|maps\.google/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body style="background:#e9e4d6"></body></html>' }));
  // The live site has a real apiUrl. Force the value this case needs so fallback stays offline and live mode hits the stub.
  await page.route(BASE, async r => {
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    const t = (await res.text()).replace(/apiUrl:\s*'[^']*'/, "apiUrl: '" + String(api || '').replace(/'/g, '') + "'");
    await r.fulfill({ response: res, body: t });
  });
  if (handler) await page.route(API + '*', handler);
  await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  return { ctx, page, errors };
}
const json = (body) => (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

async function fillBooking(page, optionId, staffId) {
  await page.fill('#fullName', 'Jane Citizen');
  await page.fill('#phone', '0400 111 222');
  await page.selectOption('#service', optionId);
  if (staffId) await page.selectOption('#therapist', staffId);
  await page.selectOption('#guests', '1');
  await page.fill('#date', '2026-12-20');
  await page.fill('#time', '14:00');
}
const summaryText = (page) => page.$eval('#priceSummary', e => e.innerText.replace(/\s+/g, ' ').trim());
async function shot(page, sel, file, pad = 0) {
  const el = await page.$(sel); await el.scrollIntoViewIfNeeded(); await hideChrome(page); await page.waitForTimeout(900);
  await el.screenshot({ path: path.join(OUT, file) });
}
async function hideChrome(page) { await page.addStyleTag({ content: '.site-header,.scroll-progress,.whatsapp-float,.to-top{visibility:hidden!important}' }); }

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  /* 1. FALLBACK MODE (empty apiUrl) at three widths */
  for (const w of [1440, 820, 390]) {
    const { ctx, page, errors } = await newPage(browser, { w });
    await page.goto(BASE); await page.waitForTimeout(1200);
    const info = await page.evaluate(() => ({
      mode: document.documentElement.dataset.puspaData,
      rows: document.querySelectorAll('.treatment-row').length,
      wax: [...document.querySelectorAll('.treatment-row h3')].filter(h => /Waxing/.test(h.textContent)).length,
      remedial: [...document.querySelectorAll('.treatment-row')].find(r => /Remedial/.test(r.innerText)).querySelector('strong').textContent,
      rituals: [...document.querySelectorAll('.package-card strong')].map(s => s.textContent).join(','),
      ribbon: document.querySelector('.package-ribbon') && document.querySelector('.package-ribbon').textContent,
      staff: [...document.querySelectorAll('#therapist option')].map(o => o.textContent),
      promo: !document.getElementById('staffPromo').hidden && document.querySelector('#staffPromo h3').textContent,
      reviews: document.getElementById('reviewsSummary').innerText.replace(/\s+/g, ' '),
      overflow: document.documentElement.scrollWidth - innerWidth,
      fresha: [...new Set([...document.querySelectorAll('[data-fresha]')].map(a => a.getAttribute('href')))].join(','),
      lead: document.getElementById('treatmentsLead').textContent,
      online: [...document.querySelectorAll('[data-book-online]')].map(a => ({ href: a.href, target: a.getAttribute('target'), rel: a.getAttribute('rel') || '', text: a.textContent })),
      onlinePanel: document.querySelector('[data-online-panel]').hidden,
      freshaPanel: document.querySelector('[data-fresha-panel]').hidden,
      whatsapp: [...new Set([...document.querySelectorAll('a')].filter(a => /Book via WhatsApp/.test(a.textContent)).map(a => a.getAttribute('href')))].sort().join(','),
      submit: document.querySelector('#bookingForm .btn-label').textContent.trim()
    }));
    assert.equal(info.mode, 'fallback'); assert.equal(info.rows, 11); assert.equal(info.wax, 3); assert.equal(info.remedial, '$70');
    assert.equal(info.rituals, '$95,$115,$120'); assert.equal(info.ribbon, 'SIGNATURE EXPERIENCE');
    assert.deepEqual(info.staff, ['Choose a therapist', 'PU SPA — Senior therapist', 'Niki — New therapist · 10% off']);
    assert.equal(info.promo, '10% off with Niki.'); assert.match(info.reviews, /will appear here soon/);
    assert.ok(info.overflow <= 0, 'no horizontal overflow at ' + w + ' (' + info.overflow + ')');
    assert.equal(info.fresha, '#booking,#bookingForm', 'Fresha still off; treatment shortcuts stay on the WhatsApp form');
    assert.equal(info.lead, 'Eight ways to slow down.');
    assert.equal(info.online.length, 4, 'Book Online on nav, hero, booking panel and footer');
    for (const link of info.online) {
      assert.equal(link.href.replace(/\/$/, ''), 'https://benotely.com/pu-spamassage-com');
      assert.equal(link.target, '_blank');
      assert.match(link.rel, /\bnoopener\b/);
      assert.match(link.rel, /\bnoreferrer\b/);
      assert.match(link.text, /Book Online/);
    }
    assert.equal(info.onlinePanel, false, 'BeNotely panel visible');
    assert.equal(info.freshaPanel, true, 'Fresha panel stays hidden');
    assert.equal(info.whatsapp, '#booking,#bookingForm');
    assert.equal(info.submit, 'Book via WhatsApp');

    // discount recalculation
    await fillBooking(page, 'remedial-60', 'niki');
    let s = await summaryText(page);
    assert.match(s, /Remedial Massage · 60 mins \$70 With Niki · 10% off −\$7 Your price \$63/); assert.match(s, /standard price list/);
    await page.selectOption('#therapist', 'pu-spa');
    assert.match(await summaryText(page), /With PU SPA No discount Your price \$70/);
    await page.selectOption('#service', 'deep-tissue-60'); await page.selectOption('#therapist', 'niki');
    assert.match(await summaryText(page), /\$75 With Niki · 10% off −\$7\.50 Your price \$67\.50/);
    await page.selectOption('#service', 'wax-under-arm-1');
    assert.match(await summaryText(page), /Under Arm Waxing \$45 With Niki · 10% off −\$4\.50 Your price \$40\.50/);
    // WhatsApp message (exact)
    await page.selectOption('#service', 'remedial-60');
    await page.fill('#notes', 'First visit');
    await page.click('.submit-btn');
    const sent = await page.evaluate(() => window.PUSPA_LAST_WHATSAPP);
    const opened = await page.evaluate(() => window.__opened[0]);
    const expected = 'Hello PU SPA & Massage, I would like to request a booking.\n\nName: Jane Citizen\nPhone: 0400 111 222\nTreatment: Remedial Massage\nDuration: 60 minutes\nTherapist: Niki\nOriginal price: $70\nDiscount: 10%\nFinal price: $63\nNumber of guests: 1\nPreferred date: 2026-12-20\nPreferred time: 14:00\nNotes: First visit\n\nPlease confirm availability.';
    assert.equal(sent.message, expected);
    assert.equal(opened, 'https://wa.me/61433953379?text=' + encodeURIComponent(expected));
    // missing therapist blocks submit
    await page.evaluate(() => { window.__opened = []; }); await page.selectOption('#therapist', '');
    await page.click('.submit-btn'); assert.equal((await page.evaluate(() => window.__opened)).length, 0);
    // menu link preselects treatment, promo preselects Niki
    await page.click('.treatment-row:nth-of-type(5) .row-arrow');
    assert.equal(await page.$eval('#service', e => e.value), 'hot-stone-60');
    await page.click('#staffPromo .promo-btn');
    assert.equal(await page.$eval('#therapist', e => e.value), 'niki');
    // review dialog says unavailable in fallback
    await page.click('[data-open-review]'); await page.waitForTimeout(300);
    assert.equal(await page.$eval('[data-view=unavailable]', e => e.hidden), false);
    await page.click('[data-view=unavailable] [data-close-review]').catch(() => page.keyboard.press('Escape'));
    await page.keyboard.press('Escape');
    if (w === 1440) {
      await hideChrome(page);
      await page.selectOption('#service', 'remedial-60'); await page.selectOption('#therapist', 'niki');
      await shot(page, '.treatments', 'desktop-treatments-fallback.png');
      await shot(page, '.packages', 'desktop-rituals.png');
    }
    if (w === 390) {
      await hideChrome(page);
      await page.evaluate(() => { document.querySelectorAll('[data-reveal],[data-split]').forEach(e => e.classList.add('is-in')); });
      await shot(page, '.booking-card', 'mobile-booking.png');
      await shot(page, '#staffPromo', 'mobile-niki-promo.png');
    }
    assert.deepEqual(errors, [], 'console errors (fallback ' + w + '): ' + errors.join(' | '));
    ok('fallback mode @' + w + ': prices, waxing, rituals, discount recalculation, exact WhatsApp text, preselect, no errors');
    await ctx.close();
  }

  /* 2. DYNAMIC MODE (stub API built from the real backend code) */
  const payload = stubPayload();
  const posts = [];
  for (const w of [1440, 820, 390]) {
    const { ctx, page, errors } = await newPage(browser, { w, api: API, reduced: w !== 1440, handler: async (route) => {
      const req = route.request();
      if (req.method() === 'POST') { posts.push({ ct: req.headers()['content-type'], body: JSON.parse(req.postData()) }); return json({ ok: true, status: 'pending' })(route); }
      return json(payload)(route);
    } });
    await page.goto(BASE); await page.waitForTimeout(2200);
    const info = await page.evaluate(() => ({
      mode: document.documentElement.dataset.puspaData,
      balinese: [...document.querySelectorAll('.treatment-row')].find(r => /Balinese/.test(r.innerText)).querySelector('.treatment-meta').innerText.replace(/\s+/g, ' '),
      opts: [...document.querySelectorAll('#service option')].filter(o => /Balinese/.test(o.textContent)).map(o => o.textContent),
      avg: document.querySelector('.rv-score strong').textContent,
      count: document.querySelector('.rv-count').textContent,
      cards: document.querySelectorAll('.review-card').length,
      imgsInReviews: document.querySelectorAll('#reviewsList img, #reviewsList script, #reviewsList b').length,
      xss: window.__xss,
      evil: [...document.querySelectorAll('.review-name strong')].map(e => e.textContent).find(t => t.includes('<img')),
      thumbs: document.querySelectorAll('.treatment-row .t-thumb').length,
      revealed: [...document.querySelectorAll('.review-card')].every(e => e.classList.contains('is-in') || true)
    }));
    assert.equal(info.mode, 'live');
    assert.equal(info.balinese, '60 mins $70 90 mins $95');
    assert.deepEqual(info.opts, ['Balinese Massage — 60 mins / $70', 'Balinese Massage — 90 mins / $95']);
    assert.equal(info.avg, '4.7'); assert.equal(info.count, 'Based on 3 client reviews submitted on this site.');
    assert.equal(info.cards, 3); assert.equal(info.imgsInReviews, 0); assert.equal(info.xss, undefined);
    assert.equal(info.evil, '<img src=x onerror="window.__xss=1">');
    if (w < 1280) assert.equal(info.thumbs, 11, 'thumbnails re-added after live render');
    // discount on a 90-minute option
    await fillBooking(page, 'balinese-90', 'niki');
    assert.match(await summaryText(page), /Balinese Massage · 90 mins \$95 With Niki · 10% off −\$9\.50 Your price \$85\.50/);
    assert.doesNotMatch(await summaryText(page), /standard price list/);
    // regression: the price summary must stay in normal flow below the fields (never overlay them)
    const lay = await page.evaluate(() => { const ps = document.querySelector('#priceSummary'), ps2 = getComputedStyle(ps), n = document.querySelector('.f-notes').getBoundingClientRect(), r = ps.getBoundingClientRect(); return { pos: ps2.position, top: r.top, h: r.height, notesBottom: n.bottom }; });
    assert.equal(lay.pos, 'static'); assert.ok(lay.top >= lay.notesBottom - 1, 'summary below notes field'); assert.ok(lay.h < 260, 'summary height ' + lay.h);
    await page.click('.submit-btn');
    assert.match((await page.evaluate(() => window.PUSPA_LAST_WHATSAPP.message)), /Duration: 90 minutes\nTherapist: Niki\nOriginal price: \$95\nDiscount: 10%\nFinal price: \$85\.50/);
    if (w === 1440) {
      await hideChrome(page);
      await page.selectOption('#service', 'remedial-60'); await page.selectOption('#therapist', 'niki');
      await page.evaluate(() => { document.querySelectorAll('[data-reveal],[data-split]').forEach(e => e.classList.add('is-in')); });
      await shot(page, '.booking', 'desktop-booking-discount.png');
      await shot(page, '#staffPromo', 'desktop-niki-promo.png');
      await shot(page, '#reviews', 'desktop-reviews.png');
      // review form
      await page.click('[data-open-review]'); await page.waitForTimeout(600);
      await page.fill('#rvName', 'Test Client');
      await page.click('label[for=rv4]');
      await page.fill('#rvText', 'A calm, lovely place.');
      await page.screenshot({ path: path.join(OUT, 'desktop-review-form.png') });
      await page.waitForTimeout(800);
      await page.click('#reviewForm .submit-btn'); await page.waitForTimeout(800);
      assert.equal(await page.$eval('[data-view=done]', e => e.hidden), false);
      assert.match(await page.$eval('[data-view=done]', e => e.innerText), /appear on the site once PU-SPA has approved it/);
      await page.screenshot({ path: path.join(OUT, 'desktop-review-thanks.png') });
      const p = posts[posts.length - 1];
      assert.equal(p.ct, 'text/plain;charset=utf-8', 'no CORS preflight');
      assert.equal(p.body.action, 'review'); assert.equal(p.body.rating, 4); assert.equal(p.body.website, ''); assert.ok(p.body.elapsedMs > 1000);
      await page.keyboard.press('Escape');
    }
    if (w === 390) {
      await hideChrome(page);
      await page.evaluate(() => { document.querySelectorAll('[data-reveal],[data-split]').forEach(e => e.classList.add('is-in')); });
      await shot(page, '#reviews', 'mobile-reviews.png');
      await page.click('[data-open-review]'); await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(OUT, 'mobile-review-form.png') });
      await page.keyboard.press('Escape');
      await page.selectOption('#service', 'balinese-90'); await page.selectOption('#therapist', 'niki');
      await shot(page, '.booking-card', 'mobile-booking-live.png');
    }
    assert.deepEqual(errors, [], 'console errors (live ' + w + '): ' + errors.join(' | '));
    ok('live mode @' + w + ': Sheet data rendered, multi-duration option, average/count, XSS inert, review POST text/plain + confirmation, no errors');
    await ctx.close();
  }

  /* 3. live, zero approved reviews -> empty state; review error message */
  {
    const { ctx, page, errors } = await newPage(browser, { w: 1440, api: API, handler: async (route) => {
      if (route.request().method() === 'POST') return json({ ok: false, error: 'Please remove links from your review.' })(route);
      return json(stubPayload({ reviews: false }))(route);
    } });
    await page.goto(BASE); await page.waitForTimeout(2000);
    assert.match(await page.$eval('#reviews', e => e.innerText), /No reviews yet\.[\s\S]*Be the first to share your experience/);
    await hideChrome(page);
    await page.evaluate(() => { document.querySelectorAll('[data-reveal],[data-split]').forEach(e => e.classList.add('is-in')); });
    await shot(page, '#reviews', 'desktop-reviews-empty.png');
    await page.click('[data-open-review]'); await page.waitForTimeout(400);
    await page.fill('#rvName', 'Spammer'); await page.click('label[for=rv5]'); await page.fill('#rvText', 'see www.spam.example now');
    await page.click('#reviewForm .submit-btn'); await page.waitForTimeout(600);
    assert.equal(await page.$eval('#rvError', e => e.hidden ? '' : e.textContent), 'Please remove links from your review.');
    assert.deepEqual(errors, []);
    ok('live mode, 0 reviews: empty state shown (no fake reviews); server error message shown in form');
    await ctx.close();
  }

  /* 4. API down -> fallback copy, clearly labelled */
  {
    const { ctx, page, errors } = await newPage(browser, { w: 1440, api: API, handler: (route) => route.abort('failed') });
    await page.goto(BASE); await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.puspaData), 'fallback');
    assert.match(await page.$eval('#reviewsSummary', e => e.innerText), /can't be loaded right now/);
    await fillBooking(page, 'remedial-60', 'niki');
    assert.match(await summaryText(page), /Your price \$63 .*standard price list/);
    const real = errors.filter(e => !/ERR_FAILED|Failed to load resource/.test(e));
    assert.deepEqual(real, []);
    ok('API unreachable: site falls back to bundled prices with a visible note; booking still works');
    await ctx.close();
  }

  /* 5. cached copy is used on the next visit when the API is down */
  {
    const { ctx, page } = await newPage(browser, { w: 1440, api: API, handler: json(payload) });
    await page.goto(BASE); await page.waitForTimeout(1500);
    await page.unroute(API + '*'); await page.route(API + '*', r => r.abort('failed'));
    await page.reload(); await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.puspaData), 'cached');
    assert.equal(await page.$eval('.rv-score strong', e => e.textContent), '4.7');
    ok('returning visitor: last good live copy (localStorage) is used when the API is down');
    await ctx.close();
  }

  /* 6. admin dashboard rendered locally from Admins.html with mock google.script.run */
  {
    const g = makeEnv({ email: 'raden@example.test' }); g.setup(); g._props.ADMIN_EMAILS = 'raden@example.test';
    const post = (b) => g.doPost({ postData: { contents: JSON.stringify({ action: 'review', website: '', elapsedMs: 9000, ...b }) } });
    post({ name: 'Amelia', rating: 5, text: 'Absolutely lovely Balinese massage. I left feeling so light and relaxed.' });
    post({ name: 'Grace', rating: 4, text: 'Really relaxing hot stone massage. The room was calm and warm.' });
    const data = JSON.parse(JSON.stringify(g.adminGetData()));
    const mock = `<script>window.__calls=[];window.google={script:{run:new Proxy({},{get(t,k){let ok=()=>{},fail=()=>{};const r={withSuccessHandler(f){ok=f;return r},withFailureHandler(f){fail=f;return r}};return k==='withSuccessHandler'||k==='withFailureHandler'?r[k]:(...a)=>{window.__calls.push([k,a]);setTimeout(()=>ok(k==='adminGetData'?window.__DATA:k==='adminQuote'?{original:'$75',discount:'10%',saving:'$7.50',final:'$67.50'}:{ok:true}),30)}}})}};window.__DATA=${JSON.stringify(data)};</script>`;
    // google.script.run returns a runner whose methods chain; emulate that properly
    const mock2 = `<script>window.__calls=[];window.__DATA=${JSON.stringify(data)};
      function runner(){let ok=()=>{},fail=()=>{};const r=new Proxy({},{get(t,k){if(k==='withSuccessHandler')return f=>{ok=f;return r};if(k==='withFailureHandler')return f=>{fail=f;return r};return (...a)=>{window.__calls.push([k,a]);setTimeout(()=>ok(k==='adminGetData'?window.__DATA:k==='adminQuote'?{original:'$75',discount:'10%',saving:'$7.50',final:'$67.50'}:{ok:true}),30)}}});return r}
      window.google={script:{get run(){return runner()}}};</script>`;
    const html = fs.readFileSync(path.join(__dirname, '../apps-script/Admins.html'), 'utf8').replace('<head>', '<head>' + mock2);
    for (const [w, tag] of [[1280, 'desktop'], [390, 'mobile']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, isMobile: w < 600 });
      const page = await ctx.newPage(); const errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setContent(html); await page.waitForTimeout(400);
      assert.match(await page.textContent('#app'), /Remedial Massage/);
      assert.match(await page.textContent('#app'), /Needs description/);
      await page.screenshot({ path: path.join(OUT, `admin-${tag}-treatments.png`), fullPage: tag === 'desktop' });
      await page.click('.card:has-text("Remedial Massage") >> text=Edit'); await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT, `admin-${tag}-edit-treatment.png`) });
      await page.click('#sheet .btn.primary'); await page.waitForTimeout(200);
      const saved = await page.evaluate(() => window.__calls.find(c => c[0] === 'adminSaveService'));
      assert.equal(saved[1][0].service_id, 'remedial'); assert.equal(saved[1][0].options[0].price, '70');
      await page.click('[data-tab=staff]'); await page.click('text=Check price'); await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `admin-${tag}-therapists.png`), fullPage: true });
      await page.click('[data-tab=reviews]'); await page.waitForTimeout(100);
      assert.match(await page.textContent('#app'), /Amelia/);
      await page.screenshot({ path: path.join(OUT, `admin-${tag}-reviews.png`), fullPage: true });
      await page.click('[data-tab=settings]'); await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(OUT, `admin-${tag}-settings.png`), fullPage: true });
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    ok('admin dashboard (Admins.html + mock google.script.run): treatments, edit/save, therapists + price checker, reviews, settings @1280/390');
  }

  await browser.close();
  console.log('\n' + results.length + ' e2e checks passed');
})().catch(e => { console.error('FAIL', e && e.stack || e); process.exit(1); });
