/**
 * PU-SPA MASSAGE — starting data written by setup().
 * Prices come from the client's Instagram price menu (December 2026).
 * Descriptions are the ones already on the website. Waxing has no description
 * yet: the owner can add one in the dashboard (it shows a "Needs description" tag).
 *
 * The website's offline copy (site/js/fallback-data.js) holds the same data;
 * tests/logic.test.js checks the two match.
 */
var SEED = {
  services: [
    // service_id, service_name, description, category, active, sort_order, icon, image, badge
    ['back-neck-shoulder', 'Back, Neck & Shoulder Massage', 'Targeted relief for tension and stiffness in the upper body.', 'massage', true, 10, 'shoulder', 'forearm', ''],
    ['remedial', 'Remedial Massage', 'A therapeutic treatment designed to reduce muscle pain, improve mobility, and assist recovery.', 'massage', true, 20, 'pulse', 'card-massage', ''],
    ['deep-tissue', 'Deep Tissue Massage', 'Firm-pressure massage focusing on deeper layers of muscle tissue to relieve tension.', 'massage', true, 30, 'layers', 'feature-massage', ''],
    ['balinese', 'Balinese Massage', 'A traditional Indonesian massage combining gentle stretches, acupressure, and aromatherapy for full-body relaxation.', 'massage', true, 40, 'flower', 'frangipani', ''],
    ['hot-stone', 'Hot Stone Massage', 'Warm volcanic stones are used to ease muscle tension, improve circulation, and promote deep relaxation.', 'massage', true, 50, 'stones', 'hotstone', ''],
    ['foot-reflexology', 'Foot Reflexology', 'Pressure-point massage focused on the feet to encourage relaxation and overall wellbeing.', 'massage', true, 60, 'foot', 'towels', ''],
    ['face-totok', 'Face Totok Massage', 'Traditional Indonesian facial acupressure treatment that promotes relaxation and enhances natural radiance.', 'massage', true, 70, 'face', 'facial', ''],
    ['body-scrub', 'Body Scrub', 'Exfoliating body treatment that removes dead skin cells and leaves your skin feeling smooth and refreshed.', 'massage', true, 80, 'jar', 'oil', ''],
    ['wax-under-arm', 'Under Arm Waxing', '', 'waxing', true, 110, 'sparkle', 'candles', ''],
    ['wax-half-legs', 'Half Legs Waxing', '', 'waxing', true, 120, 'sparkle', 'candles', ''],
    ['wax-full-legs', 'Full Legs Waxing', '', 'waxing', true, 130, 'sparkle', 'candles', ''],
    ['relax-ritual', 'Relax Ritual', 'Body Massage + Foot Reflexology', 'ritual', true, 210, 'flower', 'card-rituals', ''],
    ['rejuvenate-ritual', 'Rejuvenate Ritual', 'Body Massage + Foot Reflexology + Face Totok', 'ritual', true, 220, 'flower', 'card-rituals', 'SIGNATURE EXPERIENCE'],
    ['glow-ritual', 'Glow Ritual', 'Body Massage + Body Scrub', 'ritual', true, 230, 'flower', 'card-rituals', '']
  ],
  options: [
    // option_id, service_id, duration_minutes, duration_label, price, active, sort_order
    ['back-neck-shoulder-30', 'back-neck-shoulder', 30, '', 40, true, 1],
    ['remedial-60', 'remedial', 60, '', 70, true, 1],
    ['deep-tissue-60', 'deep-tissue', 60, '', 75, true, 1],
    ['balinese-60', 'balinese', 60, '', 70, true, 1],
    ['hot-stone-60', 'hot-stone', 60, '', 90, true, 1],
    ['foot-reflexology-60', 'foot-reflexology', 60, '', 65, true, 1],
    ['face-totok-60', 'face-totok', 60, '', 55, true, 1],
    ['body-scrub-60', 'body-scrub', 60, '', 65, true, 1],
    ['wax-under-arm-1', 'wax-under-arm', '', '', 45, true, 1],
    ['wax-half-legs-1', 'wax-half-legs', '', '', 60, true, 1],
    ['wax-full-legs-1', 'wax-full-legs', '', '', 110, true, 1],
    ['relax-ritual-90', 'relax-ritual', 90, '', 95, true, 1],
    ['rejuvenate-ritual-105', 'rejuvenate-ritual', 105, '', 115, true, 1],
    ['glow-ritual-105', 'glow-ritual', 105, '', 120, true, 1]
  ],
  staff: [
    // staff_id, staff_name, position, discount_percentage, discount_enabled, active, sort_order
    ['pu-spa', 'PU SPA', 'Senior therapist', 0, false, true, 1],
    ['niki', 'Niki', 'New therapist', 10, true, true, 2]
  ],
  settings: [
    // setting_key, setting_value, notes
    ['whatsapp_number', '61433953379', 'Booking requests go to this WhatsApp number (international format, no + or spaces).'],
    ['promo_enabled', true, 'Show the therapist discount banner under the booking form.'],
    ['promo_text', '', 'Optional. Leave empty to use the automatic wording, e.g. "Enjoy 10% off any treatment when you book with Niki".'],
    ['reviews_enabled', true, 'Allow new reviews to be submitted on the website.'],
    ['price_note', 'Treatment availability and prices may change from time to time.', 'Small note under the treatment menu.']
  ]
};

if (typeof module !== 'undefined' && module.exports) module.exports = { SEED: SEED };
