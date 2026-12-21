/* First-party counts. No visitor IDs, text, filenames, URLs or fingerprints. */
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
  const prefix = 'gw-count:';
  let flushing = false;
  function send(data) {
    return fetch('/api/feedback/analytics/event', {
      method: 'POST', credentials: 'same-origin', keepalive: true, referrerPolicy: 'no-referrer',
      headers: {'Content-Type': 'application/json', 'X-Feedback-Request': '1'},
      body: JSON.stringify(data)
    });
  }
  // Each delayed count gets a single-use receipt so two tabs or a lost
  // response can retry without inflating the dashboard.
  async function flush() {
    if (flushing || !navigator.onLine) return;
    flushing = true;
    try {
      for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix))) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const {page,event,visit,day} = JSON.parse(raw);
        const response = await send({page,event,visit,day,receipt:key.slice(prefix.length)});
        if (!response.ok && response.status !== 400) break;
        localStorage.removeItem(key);
        await new Promise(resolve => setTimeout(resolve, 150));
      }
    } catch { /* Leave unsent counts for the next connection. */ }
    finally { flushing = false; }
  }
  window.addEventListener('online', flush);
  window.addEventListener('pageshow', flush);
  setInterval(() => { if (!document.hidden) flush(); }, 60000);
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
      const data = {page,event,visit};
      const queue = () => {
        try {
          const receipt = Array.from(crypto.getRandomValues(new Uint8Array(16)),
            b => b.toString(16).padStart(2,'0')).join('');
          const day = new Date(now).toISOString().slice(0,10);
          localStorage.setItem(prefix + receipt, JSON.stringify({...data,day}));
        } catch { /* Storage may be disabled or full. */ }
      };
      if (!navigator.onLine) queue();
      else send(data).then(response => {
        if (response.status === 429 || response.status >= 500) queue();
      }).catch(queue);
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
