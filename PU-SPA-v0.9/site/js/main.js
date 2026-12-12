/* PU-SPA MASSAGE — interactions (v1.0) (vanilla JS, no build step).
   Original v0.4 behaviour (menu, year, date min, WhatsApp request, service preselect) is preserved below. */
(() => {
'use strict';
const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const lerp = (a, b, n) => a + (b - a) * n;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- booking (window.PUSPA_CONFIG, resolved in js/booking.js) ----------
   benotelyUrl: [data-book-online] opens BeNotely in a new tab ("Book Online").
   freshaEnabled + freshaUrl: only when benotelyUrl is empty, so older setups still work.
   Otherwise those links fall back to the on-page WhatsApp form. */
const applyBooking = (scope) => {
  if (window.PUSPA_BOOKING && window.PUSPA_BOOKING.apply) {
    window.PUSPA_BOOKING.apply(scope || document);
    return;
  }
  const cfg = window.PUSPA_CONFIG || {};
  const fresha = cfg.freshaEnabled && /^https?:\/\//.test(cfg.freshaUrl || '') ? cfg.freshaUrl : '';
  if (!fresha) return;
  (scope || document).querySelectorAll('[data-fresha-panel]').forEach(el => { el.hidden = false; });
  (scope || document).querySelectorAll('[data-fresha]').forEach(a => { a.href = fresha; a.target = '_blank'; a.rel = 'noopener noreferrer'; });
};
applyBooking(document);

/* ---------- original v0.4 behaviour ---------- */
const menuBtn = document.getElementById('menuBtn');
const nav = document.getElementById('navlinks');
const header = document.getElementById('siteHeader');
let lenis = null;
const setMenu = (opened) => {
  nav.classList.toggle('open', opened);
  header.classList.toggle('menu-open', opened);
  menuBtn.setAttribute('aria-expanded', String(opened));
  menuBtn.setAttribute('aria-label', opened ? 'Close navigation menu' : 'Open navigation menu');
  document.body.style.overflow = opened ? 'hidden' : '';
  if (lenis) opened ? lenis.stop() : lenis.start();
};
menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
document.querySelectorAll('.nav-book').forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
document.addEventListener('click', (e) => { if (!e.target.closest('.nav-wrap') && nav.classList.contains('open')) setMenu(false); });

document.getElementById('year').textContent = String(new Date().getFullYear());
const dateInput = document.getElementById('date');
const dateNow = new Date();
dateInput.min = new Date(dateNow.getTime() - dateNow.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// v1.0: the WhatsApp message is built in js/dynamic.js (prices, therapist and discount come from the data).
// BeNotely is the primary booking link. This form stays the WhatsApp path (price, therapist, Niki discount).
const form = document.getElementById('bookingForm');
const submitBtn = form.querySelector('.submit-btn');
document.addEventListener('puspa:sent', () => {
  // micro-interaction: arrow turns into a tick briefly
  const use = submitBtn.querySelector('use');
  submitBtn.classList.add('is-sent'); use && use.setAttribute('href', '#i-check');
  setTimeout(() => { submitBtn.classList.remove('is-sent'); use && use.setAttribute('href', '#i-arrow'); }, 2600);
});
// Treatment / therapist preselection from menu, ritual and offer links lives in js/dynamic.js (delegated clicks).

/* ---------- intro loader ---------- */
const finishIntro = () => { setTimeout(() => root.classList.add('photo-settled'), reduceMotion ? 0 : 1900); root.classList.add('is-loaded'); document.querySelectorAll('.hero [data-split], .hero [data-reveal]').forEach(el => el.classList.add('is-in')); };
let seen = false; try { seen = sessionStorage.getItem('puspa-intro') === '1'; sessionStorage.setItem('puspa-intro', '1'); } catch (e) {}
if (reduceMotion || seen) { root.classList.add('skip-intro'); requestAnimationFrame(finishIntro); }
else {
  const start = performance.now();
  const go = () => setTimeout(finishIntro, Math.max(0, 1500 - (performance.now() - start)));
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(go);
  setTimeout(finishIntro, 3500); // safety net
}

/* ---------- split headings into words ---------- */
document.querySelectorAll('[data-split]').forEach(el => {
  let i = 0;
  const walk = (node) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 3) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'word';
          const inner = document.createElement('span'); inner.className = 'word-inner'; inner.style.setProperty('--i', i++); inner.textContent = p;
          w.appendChild(inner); frag.appendChild(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') walk(child);
    });
  };
  walk(el);
});

/* ---------- scroll reveals ---------- */
const revealEls = document.querySelectorAll('[data-reveal]:not(.hero [data-reveal]), [data-split]:not(.hero [data-split])');
const io = ('IntersectionObserver' in window && !reduceMotion) ? new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
const observeReveal = (els) => els.forEach(el => { if (el.classList.contains('is-in')) return; if (io) io.observe(el); else el.classList.add('is-in'); });
observeReveal(revealEls);

const featurePhoto = document.querySelector('.feature-photo');
if (featurePhoto) {
  const settle = () => featurePhoto.classList.add('photo-settled');
  featurePhoto.addEventListener('transitionend', (e) => { if (e.propertyName === 'clip-path') settle(); });
  if (reduceMotion) settle();
}

/* ---------- treatment thumbnails (shown on screens < 1280px, where the margin preview has no room) ---------- */
const addThumbs = () => document.querySelectorAll('.treatment-row').forEach(row => {
  if (row.querySelector('.t-thumb')) return;
  const thumb = document.createElement('span');
  thumb.className = 't-thumb'; thumb.setAttribute('aria-hidden', 'true');
  thumb.style.backgroundImage = `url('assets/img/${row.dataset.img}.jpg')`;
  const icon = row.querySelector('.t-icon');
  if (icon) { thumb.appendChild(icon.firstElementChild.cloneNode(true)); icon.after(thumb); }
});
addThumbs();

/* ---------- v1.0: content re-rendered from live data (js/dynamic.js) ---------- */
document.addEventListener('puspa:rendered', (e) => {
  applyBooking(document); addThumbs();
  const fresh = [...document.querySelectorAll('[data-reveal]:not(.is-in)')].filter(el => !el.closest('.hero'));
  // anything already on screen appears straight away; the rest animates in on scroll as usual
  fresh.forEach(el => { const r = el.getBoundingClientRect(); if ((e.detail && e.detail.revealNow) || r.top < innerHeight) el.classList.add('is-in'); });
  observeReveal(fresh);
});
document.addEventListener('puspa:modal', (e) => {
  const open = !!(e.detail && e.detail.open);
  document.body.style.overflow = open ? 'hidden' : '';
  if (lenis) open ? lenis.stop() : lenis.start();
});

/* ---------- swipe dots for the mobile discover row ---------- */
const discoverGrid = document.querySelector('.discover-grid');
if (discoverGrid) {
  const cards = [...discoverGrid.querySelectorAll('.discovery-card')];
  const dots = document.createElement('div');
  dots.className = 'swipe-dots'; dots.setAttribute('aria-hidden', 'true');
  dots.innerHTML = cards.map((_, i) => `<span class="${i === 0 ? 'is-active' : ''}"></span>`).join('') + '<i class="swipe-bar"><b></b></i>';
  discoverGrid.after(dots);
  const bar = dots.querySelector('.swipe-bar b');
  const update = () => {
    const max = discoverGrid.scrollWidth - discoverGrid.clientWidth;
    const p = max > 0 ? discoverGrid.scrollLeft / max : 0;
    const idx = Math.round(p * (cards.length - 1));
    dots.querySelectorAll('span').forEach((d, i) => d.classList.toggle('is-active', i === idx));
    bar.style.transform = `scaleX(${Math.max(.12, p)})`;
  };
  discoverGrid.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  dots.querySelectorAll('span').forEach((d, i) => d.addEventListener('click', () => discoverGrid.scrollTo({ left: cards[i].offsetLeft - 20, behavior: reduceMotion ? 'auto' : 'smooth' })));
  update();
}

/* ---------- smooth scrolling (Lenis, desktop only) ---------- */
if (!reduceMotion && finePointer && window.Lenis) {
  lenis = new window.Lenis({ duration: 1.15, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented) return;
    const id = a.getAttribute('href'); if (id.length < 2) return;
    const target = document.querySelector(id); if (!target) return;
    e.preventDefault(); lenis.scrollTo(id === '#home' ? 0 : target, { offset: 0 });
    history.replaceState(null, '', id);
  });
}

/* ---------- scroll-driven UI: progress, header, back-to-top, parallax ---------- */
const progressBar = document.getElementById('progressBar');
const toTop = document.getElementById('toTop');
const parallaxEls = reduceMotion ? [] : [...document.querySelectorAll('[data-parallax]')];
let lastY = window.scrollY, ticking = false;
const onScroll = () => {
  const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight;
  const p = max > 0 ? y / max : 0;
  progressBar.style.transform = `scaleX(${p})`;
  header.classList.toggle('is-scrolled', y > 40);
  if (!nav.classList.contains('open')) header.classList.toggle('is-hidden', y > 500 && y > lastY + 2);
  if (y < lastY - 2) header.classList.remove('is-hidden');
  lastY = y;
  toTop.classList.toggle('is-on', y > innerHeight * 0.8);
  toTop.style.setProperty('--p', String(100 - p * 100));
  parallaxEls.forEach(el => {
    const r = el.parentElement.getBoundingClientRect();
    if (r.bottom < -200 || r.top > innerHeight + 200) return;
    const center = r.top + r.height / 2 - innerHeight / 2;
    el.style.translate = `0 ${(center * parseFloat(el.dataset.parallax)).toFixed(1)}px`;
  });
  ticking = false;
};
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
toTop.addEventListener('click', (e) => { if (!lenis) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); } });

/* ---------- marquee speeds up with scroll velocity ---------- */
const marqueeTrack = document.querySelector('.marquee-track');
if (marqueeTrack && !reduceMotion && marqueeTrack.getAnimations) {
  let lastS = window.scrollY, boost = 0;
  const tick = () => {
    const anim = marqueeTrack.getAnimations()[0];
    const v = Math.abs(window.scrollY - lastS); lastS = window.scrollY;
    boost = lerp(boost, Math.min(v * 0.35, 6), .08);
    if (anim) anim.playbackRate = 1 + boost;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- active nav link + sliding pill ---------- */
const navLinks = [...nav.querySelectorAll('a[href^="#"]')].filter(a => !a.closest('.nav-booking'));
const indicator = nav.querySelector('.nav-indicator');
const moveIndicator = (link) => {
  if (!indicator) return;
  if (!link) { indicator.style.opacity = '0'; return; }
  indicator.style.opacity = '1';
  indicator.style.width = link.offsetWidth + 'px';
  indicator.style.transform = `translateX(${link.offsetLeft}px)`;
};
const sections = navLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
if ('IntersectionObserver' in window) {
  const visible = new Map();
  const sio = new IntersectionObserver(entries => {
    entries.forEach(en => visible.set(en.target, en.isIntersecting ? en.intersectionRatio : 0));
    let best = null, bestR = 0;
    visible.forEach((r, s) => { if (r > bestR) { bestR = r; best = s; } });
    navLinks.forEach(a => a.classList.toggle('is-active', best && a.getAttribute('href') === '#' + best.id));
    moveIndicator(navLinks.find(a => a.classList.contains('is-active')));
  }, { threshold: [0, .15, .3, .5, .7], rootMargin: '-30% 0px -40% 0px' });
  sections.forEach(s => sio.observe(s));
}
window.addEventListener('resize', () => moveIndicator(navLinks.find(a => a.classList.contains('is-active'))));

/* ---------- pointer effects (desktop, fine pointer, motion allowed) ---------- */
if (finePointer && !reduceMotion) {
  root.classList.add('has-cursor');
  const cursor = document.querySelector('.cursor');
  const dot = document.getElementById('cursorDot'), ring = document.getElementById('cursorRing');
  const preview = document.getElementById('treatPreview'), previewInner = preview.firstElementChild;
  let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my, px = mx, py = my, shown = false;
  window.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; if (!shown) { rx = mx; ry = my; px = mx; py = my; shown = true; } cursor.classList.remove('is-hidden'); }, { passive: true });
  document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
  document.querySelectorAll('iframe').forEach(f => f.addEventListener('pointerenter', () => cursor.classList.add('is-hidden')));
  document.addEventListener('pointerover', (e) => {
    const t = e.target;
    cursor.classList.toggle('is-view', !!t.closest('[data-cursor="view"]'));
    cursor.classList.toggle('is-link', !t.closest('[data-cursor="view"]') && !!t.closest('a, button, select, label, .treatment-row'));
    cursor.classList.toggle('is-text', !!t.closest('input:not([type="date"]):not([type="time"]), textarea'));
    cursor.classList.toggle('is-dark', !!t.closest('.feature-band, .booking-copy, .staff-promo, .footer, .announcement, .package-card.is-featured'));
  });
  // treatment row image preview
  const imgFor = (name) => `url('assets/img/${name}.jpg')`;
  const tBox = document.querySelector('.treatments-box');
  tBox.addEventListener('pointerover', (e) => { const row = e.target.closest('.treatment-row'); if (!row) { preview.classList.remove('is-on'); return; } previewInner.style.backgroundImage = imgFor(row.dataset.img); preview.classList.add('is-on'); });
  tBox.addEventListener('pointerleave', () => preview.classList.remove('is-on'));
  // preload preview images
  const preloadPreviews = () => document.querySelectorAll('.treatment-row').forEach(row => { const i = new Image(); i.src = `assets/img/${row.dataset.img}.jpg`; });
  preloadPreviews();
  // the preview sits in the page margin beside the menu (never over the text); hidden when there is no room
  const box = document.querySelector('.treatments-box');
  let pvScale = .6, pvRot = 0;
  const loop = () => {
    rx = lerp(rx, mx, .18); ry = lerp(ry, my, .18);
    dot.style.transform = `translate3d(${mx}px,${my}px,0)`;
    ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    const on = preview.classList.contains('is-on');
    if (on || preview.style.opacity !== '0') {
      const br = box.getBoundingClientRect(), w = preview.offsetWidth, h = preview.offsetHeight;
      const roomR = innerWidth - br.right, roomL = br.left;
      const room = Math.max(roomR, roomL), fit = Math.min(1, (room - 32) / w);
      const side = (fit * w < 120 || innerWidth < 1280) ? 0 : roomL >= roomR - 1 ? -1 : 1; // prefer the left margin (floating buttons live on the right)
      const tx = side === 1 ? br.right + roomR / 2 - w / 2 : side === -1 ? roomL / 2 - w / 2 : -9999;
      const slack = h * (1 - fit) / 2;
      const ty = clamp(clamp(my - h / 2, br.top - slack, br.bottom - h + slack), 70 - slack, innerHeight - h + slack - 20);
      const ny = lerp(py, ty, .12);
      pvRot = lerp(pvRot, clamp((ty - py) * .08, -6, 6), .1);
      py = ny; px = tx;
      pvScale = lerp(pvScale, on && side ? fit : fit * .6, .14);
      preview.style.transform = `translate3d(${px}px,${py}px,0) rotate(${pvRot}deg) scale(${pvScale})`;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // magnetic buttons
  const bindMagnetic = (scope) => scope.querySelectorAll('[data-magnetic]').forEach(el => {
    if (el.dataset.boundMag) return; el.dataset.boundMag = '1';
    const strength = 0.28;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
      el.style.transition = 'transform .25s cubic-bezier(.22,1,.36,1)';
      el.style.transform = `translate(${x * strength}px,${y * strength * 1.3}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transition = 'transform .7s cubic-bezier(.22,1,.36,1)'; el.style.transform = ''; });
  });
  bindMagnetic(document);

  // tilt + spotlight cards
  const bindTilt = (scope) => scope.querySelectorAll('[data-tilt]').forEach(card => {
    if (card.dataset.boundTilt) return; card.dataset.boundTilt = '1';
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.transition = 'transform .15s ease-out, box-shadow .5s, border-color .4s, opacity 1s, translate 1s';
      card.style.transform = `perspective(1000px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 7}deg) translateY(-4px)`;
      card.style.setProperty('--mx', (x * 100) + '%'); card.style.setProperty('--my', (y * 100) + '%');
    });
    card.addEventListener('pointerleave', () => { card.style.transition = 'transform .8s cubic-bezier(.22,1,.36,1), box-shadow .5s, border-color .4s'; card.style.transform = ''; });
  });
  bindTilt(document);
  document.addEventListener('puspa:rendered', () => { bindMagnetic(document); bindTilt(document); preloadPreviews(); });

  // hero mouse parallax for decorations
  const hero = document.querySelector('.hero');
  const depthEls = [...hero.querySelectorAll('[data-depth]')];
  let hx = 0, hy = 0, thx = 0, thy = 0;
  hero.addEventListener('pointermove', (e) => { thx = e.clientX / innerWidth - .5; thy = e.clientY / innerHeight - .5; });
  hero.addEventListener('pointerleave', () => { thx = 0; thy = 0; });
  const heroLoop = () => {
    hx = lerp(hx, thx, .06); hy = lerp(hy, thy, .06);
    depthEls.forEach(el => { const d = parseFloat(el.dataset.depth); el.style.translate = `${(hx * d * 22).toFixed(2)}px ${(hy * d * 22).toFixed(2)}px`; });
    requestAnimationFrame(heroLoop);
  };
  requestAnimationFrame(heroLoop);
}
})();
