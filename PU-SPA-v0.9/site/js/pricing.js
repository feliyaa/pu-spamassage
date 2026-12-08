/* PU-SPA MASSAGE — pricing + WhatsApp message (v1.0).
   Twin of apps-script/Logic.gs (computePrice / formatMoney). tests/logic.test.js
   runs both against the same cases so the website and the Sheet always agree. */
(function (root) {
  'use strict';
  var MAX_DISCOUNT = 90;

  function computePrice(price, discountPct) {
    var base = Math.round(Number(price) * 100);
    var pct = Number(discountPct) || 0;
    if (pct < 0) pct = 0;
    if (pct > MAX_DISCOUNT) pct = MAX_DISCOUNT;
    var finalCents = Math.round(base * (100 - pct) / 100);
    return { originalCents: base, discountPct: pct, discountCents: base - finalCents, finalCents: finalCents };
  }

  function formatMoney(cents) {
    var c = Math.round(Number(cents) || 0);
    var neg = c < 0; c = Math.abs(c);
    var s = c % 100 === 0 ? String(c / 100) : (Math.floor(c / 100) + '.' + ('0' + (c % 100)).slice(-2));
    return (neg ? '-$' : '$') + s;
  }

  function formatPct(p) { return (Math.round(Number(p) * 100) / 100) + '%'; }

  /** "60 mins" for the menu, "60 minutes" for the WhatsApp message. */
  function durationShort(opt) { return opt.label || (opt.minutes ? opt.minutes + ' mins' : ''); }
  function durationLong(opt) { return opt.label || (opt.minutes ? opt.minutes + ' minutes' : ''); }

  /** One shared quote for the on-page summary and the WhatsApp message. */
  function quote(service, option, staff) {
    var q = computePrice(option.price, staff ? staff.discount : 0);
    return {
      treatment: service.name,
      duration: durationLong(option),
      therapist: staff ? staff.name : '',
      original: formatMoney(q.originalCents),
      discount: q.discountPct > 0 ? formatPct(q.discountPct) : 'None',
      saving: formatMoney(q.discountCents),
      final: formatMoney(q.finalCents),
      hasDiscount: q.discountPct > 0 && q.discountCents > 0,
      cents: q
    };
  }

  /** The text that opens in WhatsApp. Plain text; WhatsApp does not render HTML. */
  function buildWhatsAppMessage(f, qt) {
    var lines = ['Hello PU SPA & Massage, I would like to request a booking.', '',
      'Name: ' + f.name,
      'Phone: ' + f.phone,
      'Treatment: ' + qt.treatment];
    if (qt.duration) lines.push('Duration: ' + qt.duration);
    lines.push('Therapist: ' + qt.therapist,
      'Original price: ' + qt.original,
      'Discount: ' + qt.discount,
      'Final price: ' + qt.final,
      'Number of guests: ' + f.guests,
      'Preferred date: ' + f.date,
      'Preferred time: ' + f.time,
      'Notes: ' + (f.notes || 'None'),
      '',
      'Please confirm availability.');
    return lines.join('\n');
  }

  var api = { computePrice: computePrice, formatMoney: formatMoney, formatPct: formatPct, durationShort: durationShort,
    durationLong: durationLong, quote: quote, buildWhatsAppMessage: buildWhatsAppMessage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PUSPA_PRICING = api;
})(this);
