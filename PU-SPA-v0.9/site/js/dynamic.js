/* PU-SPA MASSAGE — dynamic content (v1.0). Plain JS, no dependencies.
   - Renders the treatment menu, spa rituals, booking form options, therapist
     discount banner and client reviews from data.
   - Data order: bundled offline copy (fallback-data.js) -> last good copy saved
     in this browser -> live Google Sheet via the Apps Script API.
   - All Sheet / visitor text is inserted with textContent, never innerHTML.
   Runs before main.js (both deferred), so main.js enhances what is rendered here.
   Later re-renders dispatch "puspa:rendered" so main.js can enhance new nodes. */
(function () {
'use strict';
var CFG = window.PUSPA_CONFIG || {};
/* Booking URLs live on PUSPA_CONFIG (benotelyUrl, freshaEnabled, freshaUrl) and are
   applied by js/booking.js. Re-applied after each render so a live menu refresh
   cannot drop them. Missing keys leave prices, therapists and WhatsApp as they are. */
var P = window.PUSPA_PRICING;
var FALLBACK = window.PUSPA_FALLBACK;
var API = /^https:\/\/script\.google\.com\/(macros|a\/macros\/[A-Za-z0-9.-]+)\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(CFG.apiUrl || '').trim()) ? String(CFG.apiUrl).trim() : '';
var STORE_KEY = 'puspa-data-v1';
var STORE_MAX_AGE = 7 * 24 * 3600 * 1000;
var root = document.documentElement;
var SVG = 'http://www.w3.org/2000/svg';
var CAT = { massage: 'massage', waxing: 'waxing', ritual: 'ritual' };
var NUM_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];

var state = { data: null, mode: 'fallback', reviewsLoaded: false, showAllReviews: false };

/* ---------------------------------------------------------------- helpers */
function el(tag, attrs, kids) {
  var n = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function (k) {
    var v = attrs[k];
    if (v === null || v === undefined || v === false) return;
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v === true ? '' : v);
  });
  (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return n;
}
function icon(name, cls) {
  var s = document.createElementNS(SVG, 'svg');
  if (cls) s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  var u = document.createElementNS(SVG, 'use');
  u.setAttribute('href', '#i-' + name);
  s.appendChild(u);
  return s;
}
function arrowLink(attrs) {
  var a = el('a', attrs);
  a.appendChild(icon('arrow'));
  return a;
}
var SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
var IMAGES = ['forearm', 'card-massage', 'feature-massage', 'frangipani', 'hotstone', 'towels', 'facial', 'oil', 'candles', 'stones', 'card-rituals', 'card-gifts', 'hero-bottle'];
var ICONS = ['shoulder', 'pulse', 'layers', 'flower', 'stones', 'foot', 'face', 'jar', 'sparkle', 'heart', 'gift'];

/** Defensive check of anything that came from the network or localStorage. */
function sanitize(d) {
  if (!d || !Array.isArray(d.services) || !Array.isArray(d.staff)) return null;
  var str = function (v, max) { return typeof v === 'string' ? v.slice(0, max) : (v === null || v === undefined ? '' : String(v).slice(0, max)); };
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : NaN; };
  var services = d.services.map(function (s) {
    var opts = (Array.isArray(s.options) ? s.options : []).map(function (o) {
      var price = num(o.price);
      if (!(price >= 0) || !SAFE_ID.test(String(o.id))) return null;
      var m = num(o.minutes);
      return { id: String(o.id), minutes: m > 0 ? Math.round(m) : null, label: str(o.label, 40), price: price };
    }).filter(Boolean);
    return {
      id: str(s.id, 64), name: str(s.name, 80), description: str(s.description, 400),
      category: CAT[s.category] || 'massage', icon: ICONS.indexOf(s.icon) !== -1 ? s.icon : 'flower',
      image: IMAGES.indexOf(s.image) !== -1 ? s.image : 'towels', badge: str(s.badge, 40), options: opts
    };
  }).filter(function (s) { return s.name && s.options.length && SAFE_ID.test(s.id); });
  var staff = d.staff.map(function (p) {
    var pct = num(p.discount);
    return { id: str(p.id, 64), name: str(p.name, 40), position: str(p.position, 60), discount: pct > 0 ? Math.min(pct, 90) : 0 };
  }).filter(function (p) { return p.name && SAFE_ID.test(p.id); });
  if (!services.length || !staff.length) return null;
  var r = d.reviews || {};
  var items = (Array.isArray(r.items) ? r.items : []).map(function (x) {
    var rating = Math.round(num(x.rating));
    return { name: str(x.name, 40), rating: rating >= 1 && rating <= 5 ? rating : 0, text: str(x.text, 1000), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '' };
  }).filter(function (x) { return x.name && x.rating && x.text; });
  var avg = num(r.average), count = Math.max(0, Math.round(num(r.count)) || 0);
  var st = d.settings || {};
  var wa = String(st.whatsapp_number || '').replace(/\D/g, '');
  return {
    source: d.source === 'live' ? 'live' : 'fallback',
    services: services, staff: staff,
    reviews: { count: Math.max(count, items.length), average: avg >= 1 && avg <= 5 ? avg : null, items: items },
    settings: {
      whatsapp_number: wa.length >= 8 && wa.length <= 15 ? wa : '61433953379',
      promo_enabled: st.promo_enabled !== false,
      promo_text: str(st.promo_text, 220),
      reviews_enabled: st.reviews_enabled !== false,
      price_note: str(st.price_note, 200)
    }
  };
}

/* ---------------------------------------------------------- treatment menu */
function treatmentRow(s) {
  var meta;
  if (s.options.length === 1) {
    var o = s.options[0], d = P.durationShort(o);
    meta = el('div', { class: 'treatment-meta' }, [d ? el('span', { text: d }) : null, el('strong', { text: P.formatMoney(Math.round(o.price * 100)) })]);
  } else {
    meta = el('div', { class: 'treatment-meta is-multi' }, s.options.map(function (o) {
      var d = P.durationShort(o);
      return el('div', { class: 'tm-opt' }, [d ? el('span', { text: d }) : null, el('strong', { text: P.formatMoney(Math.round(o.price * 100)) })]);
    }));
  }
  var ic = el('span', { class: 't-icon', 'aria-hidden': 'true' }); ic.appendChild(icon(s.icon));
  return el('article', { class: 'treatment-row', 'data-img': s.image }, [
    ic,
    el('div', { class: 'treatment-text' }, [el('h3', { text: s.name }), s.description ? el('p', { text: s.description }) : null]),
    meta,
    arrowLink({ href: '#booking', class: 'row-arrow', 'data-fresha': true, 'data-service-id': s.id, 'aria-label': 'Request ' + s.name })
  ]);
}

function renderMenu(d) {
  var box = document.querySelector('.treatments-box');
  if (!box) return;
  var intro = box.querySelector('.treatments-intro');
  var nodes = [];
  var massage = d.services.filter(function (s) { return s.category === 'massage'; });
  var waxing = d.services.filter(function (s) { return s.category === 'waxing'; });
  massage.forEach(function (s) { nodes.push(treatmentRow(s)); });
  if (waxing.length) {
    nodes.push(el('div', { class: 'treatments-intro treatments-group', role: 'presentation' }, [el('span', { text: 'WAXING' }), el('span', { text: 'PRICE' })]));
    waxing.forEach(function (s) { nodes.push(treatmentRow(s)); });
  }
  box.replaceChildren.apply(box, [intro].concat(nodes));
  var lead = document.getElementById('treatmentsLead');
  if (lead && massage.length) {
    var word = NUM_WORDS[massage.length] || String(massage.length);
    lead.textContent = lead.textContent.replace(/^\S+(?= ways? to slow down)/, word).replace(/ ways? to/, massage.length === 1 ? ' way to' : ' ways to');
  }
  var note = document.querySelector('#treatments .small-note');
  if (note && d.settings.price_note) note.textContent = d.settings.price_note;
}

/* ------------------------------------------------------------- spa rituals */
function renderRituals(d) {
  var grid = document.querySelector('.package-grid');
  if (!grid) return;
  var rituals = d.services.filter(function (s) { return s.category === 'ritual'; });
  if (!rituals.length) return;
  grid.replaceChildren.apply(grid, rituals.map(function (s) {
    var featured = !!s.badge;
    var o = s.options[0];
    var flower = el('img', { class: 'package-flower', src: 'assets/logos/lotus.svg', width: '40', height: '30', alt: '' });
    var priceBox = s.options.length === 1
      ? el('div', {}, [el('strong', { text: P.formatMoney(Math.round(o.price * 100)) }), P.durationShort(o) ? el('small', { text: P.durationShort(o).toUpperCase() }) : null])
      : el('div', { class: 'package-prices' }, s.options.map(function (x) {
          return el('div', {}, [el('strong', { text: P.formatMoney(Math.round(x.price * 100)) }), P.durationShort(x) ? el('small', { text: P.durationShort(x).toUpperCase() }) : null]);
        }));
    var link = el('a', { href: '#booking', 'data-service-id': s.id, 'data-fresha': true, class: 'pill-link' }, ['Request this ritual ', el('span', { 'aria-hidden': 'true', text: '↗' })]);
    return el('article', { class: 'package-card ' + (featured ? 'is-featured' : ''), 'data-tilt': true, 'data-reveal': true }, [
      el('span', { class: 'card-glare', 'aria-hidden': 'true' }),
      featured ? el('span', { class: 'featured-border', 'aria-hidden': 'true' }) : null,
      featured ? el('div', { class: 'package-ribbon', text: s.badge }) : null,
      el('div', { class: 'package-top' }, [el('span', { class: 'eyebrow', text: featured ? 'THE SIGNATURE RITUAL' : 'THE SPA COLLECTION' }), flower]),
      el('h3', { text: s.name }),
      s.description ? el('p', { text: s.description }) : null,
      el('div', { class: 'package-bottom' }, [priceBox, link])
    ]);
  }));
}

/* ---------------------------------------------------------- booking form */
var serviceSelect, staffSelect, summary;
function findOption(optionId) {
  var out = null;
  (state.data ? state.data.services : []).some(function (s) {
    return s.options.some(function (o) { if (o.id === optionId) { out = { service: s, option: o }; return true; } return false; });
  });
  return out;
}
function findStaff(id) { return (state.data ? state.data.staff : []).filter(function (p) { return p.id === id; })[0] || null; }

function renderBookingOptions(d) {
  serviceSelect = document.getElementById('service');
  staffSelect = document.getElementById('therapist');
  if (!serviceSelect || !staffSelect) return;
  var prevSvc = serviceSelect.value, prevStaff = staffSelect.value;
  var groups = [['massage', 'Massage & body treatments'], ['waxing', 'Waxing'], ['ritual', 'Spa rituals']];
  var nodes = [el('option', { value: '', text: 'Choose a treatment' })];
  groups.forEach(function (g) {
    var list = d.services.filter(function (s) { return s.category === g[0]; });
    if (!list.length) return;
    var og = el('optgroup', { label: g[1] });
    list.forEach(function (s) {
      s.options.forEach(function (o) {
        var dur = P.durationShort(o);
        og.appendChild(el('option', { value: o.id, 'data-service-id': s.id, text: s.name + ' — ' + (dur ? dur + ' / ' : '') + P.formatMoney(Math.round(o.price * 100)) }));
      });
    });
    nodes.push(og);
  });
  serviceSelect.replaceChildren.apply(serviceSelect, nodes);
  if (prevSvc && findOption(prevSvc)) serviceSelect.value = prevSvc;

  var staffNodes = [el('option', { value: '', text: 'Choose a therapist' })];
  d.staff.forEach(function (p) {
    staffNodes.push(el('option', { value: p.id, text: p.name + (p.position ? ' — ' + p.position : '') + (p.discount > 0 ? ' · ' + P.formatPct(p.discount) + ' off' : '') }));
  });
  staffSelect.replaceChildren.apply(staffSelect, staffNodes);
  if (prevStaff && findStaff(prevStaff)) staffSelect.value = prevStaff;
  else if (d.staff.length === 1) staffSelect.value = d.staff[0].id;
  updateSummary();
}

function updateSummary() {
  summary = summary || document.getElementById('priceSummary');
  if (!summary || !serviceSelect) return;
  var picked = findOption(serviceSelect.value), staff = findStaff(staffSelect.value);
  summary.classList.toggle('is-empty', !picked);
  summary.classList.toggle('has-discount', false);
  if (!picked) {
    summary.replaceChildren(el('p', { class: 'ps-hint', text: 'Choose a treatment and therapist to see your price.' }));
    return;
  }
  var q = P.quote(picked.service, picked.option, staff);
  var rows = [
    el('div', { class: 'ps-line ps-treat' }, [el('span', { text: q.treatment + (q.duration ? ' · ' + P.durationShort(picked.option) : '') }), el('span', { class: 'ps-orig', text: q.original })])
  ];
  if (staff && q.hasDiscount) {
    summary.classList.add('has-discount');
    rows.push(el('div', { class: 'ps-line ps-disc' }, [el('span', { text: 'With ' + staff.name + ' · ' + q.discount + ' off' }), el('span', { text: '−' + q.saving })]));
  } else if (staff) {
    rows.push(el('div', { class: 'ps-line ps-muted' }, [el('span', { text: 'With ' + staff.name }), el('span', { text: 'No discount' })]));
  }
  rows.push(el('div', { class: 'ps-line ps-total' }, [el('span', { text: staff ? 'Your price' : 'Price' }), el('strong', { text: q.final })]));
  if (!staff) rows.push(el('p', { class: 'ps-hint', text: 'Choose a therapist to see any discount.' }));
  if (state.mode === 'fallback') rows.push(el('p', { class: 'ps-note', text: 'Showing our standard price list. We\'ll confirm your price when we reply.' }));
  summary.replaceChildren.apply(summary, rows);
  summary.classList.remove('ps-pulse'); void summary.offsetWidth; summary.classList.add('ps-pulse');
}

function onBookingSubmit(event) {
  var form = event.currentTarget;
  event.preventDefault();
  if (!form.reportValidity()) return;
  var data = new FormData(form);
  var picked = findOption(String(data.get('service')));
  var staff = findStaff(String(data.get('therapist')));
  if (!picked || !staff) { form.reportValidity(); return; }
  var msg = P.buildWhatsAppMessage({
    name: String(data.get('name')).trim(), phone: String(data.get('phone')).trim(), guests: data.get('guests'),
    date: data.get('date'), time: data.get('time'), notes: String(data.get('notes') || '').trim()
  }, P.quote(picked.service, picked.option, staff));
  var url = 'https://wa.me/' + state.data.settings.whatsapp_number + '?text=' + encodeURIComponent(msg);
  window.PUSPA_LAST_WHATSAPP = { url: url, message: msg };
  window.open(url, '_blank', 'noopener,noreferrer');
  document.dispatchEvent(new CustomEvent('puspa:sent'));
}

/* Preselect a treatment / therapist when a menu, ritual or promo link is followed. */
document.addEventListener('click', function (e) {
  var link = e.target.closest && e.target.closest('a[data-service-id], a[data-staff-id]');
  if (!link || !serviceSelect) return;
  if (link.dataset.serviceId) {
    var opt = [].filter.call(serviceSelect.options, function (o) { return o.dataset.serviceId === link.dataset.serviceId; })[0];
    if (opt) { serviceSelect.value = opt.value; flash(serviceSelect); }
  }
  if (link.dataset.staffId && findStaff(link.dataset.staffId)) { staffSelect.value = link.dataset.staffId; flash(staffSelect); }
  updateSummary();
});
function flash(sel) { var f = sel.closest('.field'); if (!f) return; f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); }

/* ------------------------------------------------- therapist discount banner */
function renderPromo(d) {
  var box = document.getElementById('staffPromo');
  if (!box) return;
  var promoStaff = d.staff.filter(function (p) { return p.discount > 0; });
  if (!d.settings.promo_enabled || !promoStaff.length) { box.hidden = true; return; }
  box.hidden = false;
  var p = promoStaff[0];
  var pct = P.formatPct(p.discount);
  var text = d.settings.promo_text || ('Enjoy ' + pct + ' off any treatment when you book with ' + p.name + (p.position ? ', our ' + p.position.toLowerCase() : '') + '.');
  var ic = el('span', { class: 'promo-icon', 'aria-hidden': 'true' }); ic.appendChild(icon('percent'));
  var btn = el('a', { class: 'btn btn-light promo-btn', href: '#bookingForm', 'data-staff-id': p.id, 'data-magnetic': true }, [el('span', { class: 'btn-label', text: 'Book with ' + p.name }), ' ', el('span', { class: 'btn-arrow', 'aria-hidden': 'true' }, [icon('arrow')])]);
  box.replaceChildren(
    ic,
    el('div', { class: 'promo-copy' }, [el('span', { class: 'eyebrow light', text: 'THERAPIST OFFER' }), el('h3', {}, [pct + ' off ', el('em', { text: 'with ' + p.name + '.' })]), el('p', { text: text })]),
    btn
  );
}

/* ------------------------------------------------------------------ reviews */
function starRow(n, cls) {
  var wrap = el('span', { class: cls || 'stars', role: 'img', 'aria-label': n + ' out of 5 stars' });
  for (var i = 1; i <= 5; i++) wrap.appendChild(el('span', { class: i <= Math.round(n) ? 'on' : '', 'aria-hidden': 'true', text: '★' }));
  return wrap;
}
function fmtDate(iso) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + m[1];
}
function renderReviews(d) {
  var summaryBox = document.getElementById('reviewsSummary'), list = document.getElementById('reviewsList'), more = document.getElementById('reviewsMore');
  if (!summaryBox || !list) return;
  var r = d.reviews;
  var live = state.mode === 'live' || state.mode === 'cached';
  if (!live) {
    // fallback: we don't know the reviews, so say so instead of claiming there are none
    summaryBox.replaceChildren(el('div', { class: 'rv-score is-empty' }, [el('strong', { text: '–' }), starRow(0)]),
      el('p', { class: 'rv-count', text: API ? 'Client reviews can\'t be loaded right now. Please check back soon.' : 'Client reviews will appear here soon.' }));
    list.replaceChildren(); if (more) more.hidden = true;
    return;
  }
  if (!r.count || !r.items.length) {
    summaryBox.replaceChildren(el('div', { class: 'rv-score is-empty' }, [el('strong', { text: '–' }), starRow(0)]),
      el('p', { class: 'rv-count', text: 'No reviews yet.' }));
    list.replaceChildren(el('div', { class: 'rv-empty' }, [el('img', { src: 'assets/logos/lotus.svg', alt: '', width: '56', height: '42' }),
      el('h3', { text: 'Be the first to share your experience.' }),
      el('p', { text: 'Visited PU-SPA? We would love to hear how it felt.' })]));
    if (more) more.hidden = true;
    return;
  }
  summaryBox.replaceChildren(
    el('div', { class: 'rv-score' }, [el('strong', { text: r.average.toFixed(1) }), starRow(r.average)]),
    el('p', { class: 'rv-count', text: 'Based on ' + r.count + ' client review' + (r.count === 1 ? '' : 's') + ' submitted on this site.' })
  );
  var limit = state.showAllReviews ? r.items.length : 6;
  list.replaceChildren.apply(list, r.items.slice(0, limit).map(function (x, i) {
    return el('article', { class: 'review-card', 'data-reveal': true, style: '--d:' + (i % 3) * 90 + 'ms' }, [
      el('div', { class: 'review-top' }, [starRow(x.rating), x.date ? el('time', { datetime: x.date, text: fmtDate(x.date) }) : null]),
      el('p', { class: 'review-text', text: x.text }),
      el('div', { class: 'review-name' }, [el('span', { class: 'review-avatar', 'aria-hidden': 'true', text: x.name.trim().charAt(0).toUpperCase() }), el('strong', { text: x.name })])
    ]);
  }));
  if (more) { more.hidden = r.items.length <= 6 || state.showAllReviews; }
}

/* review form (in a <dialog>) */
var dialog, reviewForm, openedAt = 0;
function setupReviewDialog() {
  dialog = document.getElementById('reviewDialog');
  reviewForm = document.getElementById('reviewForm');
  if (!dialog || !reviewForm) return;
  document.querySelectorAll('[data-open-review]').forEach(function (b) { b.addEventListener('click', openReview); });
  dialog.querySelectorAll('[data-close-review]').forEach(function (b) { b.addEventListener('click', closeReview); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) closeReview(); });
  dialog.addEventListener('close', function () { document.dispatchEvent(new CustomEvent('puspa:modal', { detail: { open: false } })); });
  var text = reviewForm.querySelector('#rvText'), counter = document.getElementById('rvCounter');
  text.addEventListener('input', function () { counter.textContent = text.value.length + ' / 1000'; });
  reviewForm.addEventListener('submit', submitReview);
  var more = document.getElementById('reviewsMore');
  if (more) more.addEventListener('click', function () { state.showAllReviews = true; renderReviews(state.data); document.dispatchEvent(new CustomEvent('puspa:rendered', { detail: { root: document.getElementById('reviews') } })); });
}
function reviewView(name) {
  dialog.querySelectorAll('[data-view]').forEach(function (v) { v.hidden = v.dataset.view !== name; });
}
function openReview() {
  if (!dialog) return;
  var available = !!API && state.data.settings.reviews_enabled && (state.mode === 'live' || state.mode === 'cached');
  reviewView(available ? 'form' : 'unavailable');
  var err = document.getElementById('rvError'); err.hidden = true;
  openedAt = Date.now();
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  document.dispatchEvent(new CustomEvent('puspa:modal', { detail: { open: true } }));
  var first = dialog.querySelector(available ? '#rvName' : '[data-close-review]'); if (first) first.focus();
}
function closeReview() { if (dialog.open && typeof dialog.close === 'function') dialog.close(); else { dialog.removeAttribute('open'); document.dispatchEvent(new CustomEvent('puspa:modal', { detail: { open: false } })); } }

function submitReview(e) {
  e.preventDefault();
  var err = document.getElementById('rvError'), btn = reviewForm.querySelector('[type=submit]');
  err.hidden = true;
  var rating = reviewForm.querySelector('input[name=rating]:checked');
  if (!reviewForm.reportValidity()) return;
  if (!rating) { err.textContent = 'Please choose a star rating.'; err.hidden = false; return; }
  var body = {
    action: 'review',
    name: reviewForm.elements.name.value.trim(),
    rating: Number(rating.value),
    text: reviewForm.elements.text.value.trim(),
    website: reviewForm.elements.website.value,   // honeypot: real people never fill this
    elapsedMs: Date.now() - openedAt
  };
  btn.disabled = true; btn.classList.add('is-loading'); btn.querySelector('.btn-label').textContent = 'Sending…';
  var ctrl = 'AbortController' in window ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
  // text/plain keeps this a "simple" request, so browsers skip the CORS preflight Apps Script can't answer
  fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
    .then(function (res) { return res.json(); })
    .then(function (res) {
      if (!res || !res.ok) throw new Error(res && res.error ? String(res.error).slice(0, 200) : 'Something went wrong.');
      reviewForm.reset(); document.getElementById('rvCounter').textContent = '0 / 1000';
      reviewView('done');
      var ok = dialog.querySelector('[data-view=done] [data-close-review]'); if (ok) ok.focus();
    })
    .catch(function (x) {
      err.textContent = x && x.name === 'AbortError' ? 'This is taking too long. Please check your connection and try again.'
        : (x && x.message && x.message !== 'Failed to fetch' ? x.message : 'We couldn\'t send your review right now. Please try again later.');
      err.hidden = false;
    })
    .then(function () { clearTimeout(timer); btn.disabled = false; btn.classList.remove('is-loading'); btn.querySelector('.btn-label').textContent = 'Send review'; });
}

/* -------------------------------------------------------------- render all */
function updateWhatsAppLinks(d) {
  document.querySelectorAll('a[href^="https://wa.me/"]').forEach(function (a) {
    a.href = a.href.replace(/^https:\/\/wa\.me\/\d+/, 'https://wa.me/' + d.settings.whatsapp_number);
  });
}
function renderAll(d) {
  state.data = d;
  root.setAttribute('data-puspa-data', state.mode);
  renderMenu(d); renderRituals(d); renderBookingOptions(d); renderPromo(d); renderReviews(d); updateWhatsAppLinks(d);
  if (window.PUSPA_BOOKING && window.PUSPA_BOOKING.apply) window.PUSPA_BOOKING.apply(document);
}

var signature = function (d) { return JSON.stringify([d.services, d.staff, d.reviews, d.settings]); };

function load() {
  var initial = sanitize(FALLBACK);
  state.mode = 'fallback';
  if (API) {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (saved && saved.api === API && Date.now() - saved.at < STORE_MAX_AGE) {
        var s = sanitize(saved.data);
        if (s) { initial = s; state.mode = 'cached'; }
      }
    } catch (err) { /* private mode etc. */ }
  }
  if (!initial) return; // nothing usable: leave the static HTML as it is
  renderAll(initial);

  var form = document.getElementById('bookingForm');
  if (form) form.addEventListener('submit', onBookingSubmit);
  if (serviceSelect) serviceSelect.addEventListener('change', updateSummary);
  if (staffSelect) staffSelect.addEventListener('change', updateSummary);
  setupReviewDialog();

  if (!API) { if (window.console) console.info('[PU-SPA] No apiUrl set: showing the built-in price list (fallback mode).'); return; }
  var ctrl = 'AbortController' in window ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
  root.classList.add('puspa-loading');
  // cache-busting param + no-store: the browser never serves an old copy; the server cache is cleared on every admin save
  fetch(API + (API.indexOf('?') === -1 ? '?' : '&') + 'api=public&t=' + Date.now(), { redirect: 'follow', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
    .then(function (json) {
      var d = sanitize(json && json.ok ? json : null);
      if (!d) throw new Error('Bad data');
      try { localStorage.setItem(STORE_KEY, JSON.stringify({ api: API, at: Date.now(), data: json })); } catch (err) { /* ignore */ }
      var changed = signature(d) !== signature(state.data) || state.mode !== 'live';
      var wasFallback = state.mode === 'fallback';
      state.mode = 'live';
      if (changed) {
        renderAll(d);
        document.dispatchEvent(new CustomEvent('puspa:rendered', { detail: { root: document, revealNow: !wasFallback } }));
      } else root.setAttribute('data-puspa-data', 'live');
    })
    .catch(function (err) {
      if (window.console) console.warn('[PU-SPA] Live data unavailable, using ' + state.mode + ' copy.', err && err.message);
      if (state.mode === 'fallback') { renderReviews(state.data); }
      root.setAttribute('data-puspa-data', state.mode);
    })
    .then(function () { clearTimeout(timer); root.classList.remove('puspa-loading'); });
}

window.PUSPA_DYNAMIC = { state: state, sanitize: sanitize, updateSummary: updateSummary };
load();
})();
