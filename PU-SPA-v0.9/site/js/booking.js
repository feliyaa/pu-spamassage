/* PU-SPA MASSAGE — booking links (no build step).
   Primary: window.PUSPA_CONFIG.benotelyUrl. Every [data-book-online] control
   opens that page in a new tab ("Book Online").
   Legacy: freshaEnabled + freshaUrl are used only when benotelyUrl is empty,
   so an old Fresha config still works and cannot override BeNotely.
   Treatment and ritual [data-fresha] links stay on the WhatsApp form (they
   preselect a treatment for the price calculator) unless Fresha is the
   online booker actually in use.
   With neither URL set, [data-book-online] falls back to data-fallback or #booking. */
(function (root) {
  'use strict';

  function httpUrl(value) {
    var url = String(value == null ? '' : value).trim();
    if (!/^https?:\/\//i.test(url) || /\s/.test(url)) return '';
    try {
      var u = new URL(url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (u.username || u.password) return '';
      return u.href;
    } catch (err) {
      return '';
    }
  }

  function onlineUrl(cfg) {
    var source = cfg || (root && root.PUSPA_CONFIG) || {};
    var benotely = httpUrl(source.benotelyUrl);
    if (benotely) return { url: benotely, kind: 'benotely' };
    if (source.freshaEnabled) {
      var fresha = httpUrl(source.freshaUrl);
      if (fresha) return { url: fresha, kind: 'fresha' };
    }
    return { url: '', kind: '' };
  }

  function apply(scope) {
    var doc = scope && scope.querySelectorAll ? scope : (root && root.document);
    if (!doc || !doc.querySelectorAll) return onlineUrl();
    var online = onlineUrl();
    var nodes = doc.querySelectorAll('[data-book-online]');
    var i, a, panels, freshaLinks;
    for (i = 0; i < nodes.length; i++) {
      a = nodes[i];
      if (online.url) {
        a.href = online.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      } else {
        a.href = a.getAttribute('data-fallback') || '#booking';
        a.removeAttribute('target');
        a.removeAttribute('rel');
      }
    }
    panels = doc.querySelectorAll('[data-online-panel]');
    for (i = 0; i < panels.length; i++) panels[i].hidden = online.kind !== 'benotely';
    panels = doc.querySelectorAll('[data-fresha-panel]');
    for (i = 0; i < panels.length; i++) {
      panels[i].hidden = online.kind !== 'fresha';
      if (online.kind === 'fresha' && panels[i].setAttribute && !panels[i].hasAttribute('data-reveal')) {
        panels[i].setAttribute('data-reveal', '');
      }
    }
    if (online.kind === 'fresha') {
      freshaLinks = doc.querySelectorAll('[data-fresha]');
      for (i = 0; i < freshaLinks.length; i++) {
        freshaLinks[i].href = online.url;
        freshaLinks[i].target = '_blank';
        freshaLinks[i].rel = 'noopener noreferrer';
      }
    }
    return online;
  }

  var api = { httpUrl: httpUrl, onlineUrl: onlineUrl, apply: apply };
  root.PUSPA_BOOKING = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
