/* First-party aggregate counts. No IDs, text, filenames, URLs or fingerprints are sent. */
(() => {
  'use strict';
  if (!/^https?:$/.test(location.protocol) || window.top !== window ||
      new URLSearchParams(location.search).get('packet') === '1' ||
      navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' ||
      /bot|crawler|spider|headless|slurp/i.test(navigator.userAgent)) return;

  const pages = {
    '': 'home', 'index.html': 'home', 'handwriting-worksheet-generator.html': 'handwriting',
    'alphabet-handwriting.html': 'alphabet-handwriting',
    'flashcard-generator.html': 'flashcards', 'reading-practice-generator.html': 'reading',
    'letter-find.html': 'letter-find', 'bibel': 'bible', 'bibel.html': 'bible',
    'bible-lookup-generator.html': 'bible-lookup', 'crossword-generator.html': 'crossword',
    'wordsearch-generator.html': 'wordsearch', 'bingo': 'bingo', 'bingo-generator.html': 'bingo',
    'packet-builder.html': 'packet', 'text-converter.html': 'text-converter',
    'letter-projector.html': 'letter-projector', 'alphabetical-order-generator.html': 'alphabetical-order',
    'syllable-practice-generator.html': 'syllable-practice', 'letter-families-generator.html': 'letter-families',
    'fibel': 'fibel', 'fibel.html': 'fibel', 'song-projector.html': 'song-projector'
  };
  const path = location.pathname.replace(/^\/+|\/+$/g, '');
  const page = Object.hasOwn(pages, path) ? pages[path] : null;
  if (!page) return;
  const events = new Set(['view', 'create', 'pdf', 'word', 'powerpoint', 'song_play', 'project']);
  let last = 0;
  function record(event) {
    if (!events.has(event)) return;
    try {
      const now = Date.now();
      let previous = last;
      // A timestamp in this tab only estimates visits; it is never sent to the server.
      try { previous = Math.max(previous, Number(sessionStorage.getItem('gw-activity-time')) || 0); }
      catch (_) { /* Storage may be disabled. */ }
      const visit = !previous || now - previous >= 30 * 60 * 1000;
      last = now;
      try { sessionStorage.setItem('gw-activity-time', String(now)); } catch (_) {}
      // Best effort only. Analytics cannot block a worksheet or expose user input.
      fetch('/api/feedback/analytics/event', {
        method: 'POST', credentials: 'same-origin', keepalive: true, referrerPolicy: 'no-referrer',
        headers: {'Content-Type': 'application/json', 'X-Feedback-Request': '1'},
        body: JSON.stringify({page, event, visit})
      }).catch(() => {});
    } catch (_) { /* Ignore unavailable analytics. */ }
  }
  window.GermanAnalytics = Object.freeze({record});
  record('view');
  window.addEventListener('pageshow', event => { if (event.persisted) record('view'); });
  if (page === 'fibel') {
    // Existing Fibel PDFs are opened directly rather than generated in the browser.
    const pdfLink = event => {
      if (!event.isTrusted || (event.type === 'auxclick' && event.button !== 1)) return;
      const link = event.target.closest?.('a[href]');
      if (!link) return;
      const url = new URL(link.href);
      if (url.origin === location.origin && /^\/assets\/fibel\/.+\.pdf$/i.test(url.pathname)) record('pdf');
    };
    document.addEventListener('click', pdfLink);
    document.addEventListener('auxclick', pdfLink);
  }
})();
