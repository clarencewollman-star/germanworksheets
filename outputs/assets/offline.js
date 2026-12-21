// Loaded only on public pages. The worksheets also run directly from disk.
(() => {
  'use strict';
  const sidebar = document.querySelector('#gw-sidebar .sidebar-wrapper');
  if (!sidebar || window.top !== window || !window.isSecureContext ||
      !/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator) || !window.caches) return;

  const sw = navigator.serviceWorker;
  const optOut = 'gw-offline-disabled';
  const bannerKey = 'gw-install-seen';
  const store = 'gw-public-v1';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const disabled = () => read(optOut) === 'yes';
  const panel = document.createElement('section');
  panel.className = 'gw-offline';
  panel.setAttribute('aria-label','Offline access');
  panel.innerHTML = `
    <button type="button" class="btn btn-outline-secondary gw-install">Install app</button>
    <details>
      <summary><span role="status" aria-live="polite"></span></summary>
      <div class="gw-storage"></div>
      <button type="button" class="gw-check">Check for updates</button>
      <button type="button" class="gw-remove">Remove offline files</button>
    </details>
    <small>Version ${window.GermanWorksheetsVersion}</small>`;
  sidebar.append(panel);
  const item = selector => panel.querySelector(selector);
  const label = item('[role=status]');
  const storage = item('.gw-storage');
  const check = item('.gw-check');
  const remove = item('.gw-remove');
  const install = item('.gw-install');
  const standalone = matchMedia('(display-mode: standalone)');
  const installed = () => standalone.matches || navigator.standalone || read('gw-installed') === 'yes';
  let promptEvent, banner;
  function hideBanner() { banner?.remove(); }
  function syncInstalled() {
    install.hidden = !!installed();
    if (install.hidden) hideBanner();
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    try { localStorage.removeItem('gw-installed'); } catch {}
    syncInstalled();
  });
  window.addEventListener('appinstalled', () => {
    try { localStorage.setItem('gw-installed','yes'); } catch {}
    install.hidden = true;
    hideBanner();
  });
  standalone.addEventListener('change', syncInstalled);
  syncInstalled();
  async function offerInstall() {
    hideBanner();
    if (promptEvent) {
      const event = promptEvent;
      promptEvent = null;
      try {
        await event.prompt();
        if ((await event.userChoice).outcome === 'accepted') install.hidden = true;
        return;
      } catch { /* Browser menu instructions are also available. */ }
    }
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const help = apple
      ? 'In Safari, tap Share, then Add to Home Screen. If you see Open as Web App, turn it on. Tap Add.'
      : /Android/.test(navigator.userAgent)
        ? 'In Chrome, open the ⋮ menu and choose Add to Home screen, then Install.'
        : /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent)
          ? 'In Safari on Mac, choose File → Add to Dock.'
          : 'In Chrome or Edge, look for the install icon in the address bar, or choose Install from the browser menu.';
    const dialog = document.createElement('dialog');
    dialog.className = 'gw-install-help';
    dialog.setAttribute('aria-labelledby','gw-install-title');
    dialog.innerHTML = `
      <h2 id="gw-install-title">Install German Worksheets</h2>
      <p><strong>Works offline.</strong> You can make worksheets, read the Bible and use the projectors without internet.</p>
      <p class="gw-install-steps"></p>
      <p>Open the app while connected to the internet. Wait until the menu says <strong>Available offline</strong> before disconnecting.</p>
      <form method="dialog"><button class="btn btn-primary">Done</button></form>`;
    dialog.querySelector('.gw-install-steps').textContent = help;
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  install.onclick = offerInstall;
  const directory = document.querySelector('.gw-home #home-directory');
  if (directory && !installed() && !read(bannerKey)) {
    banner = document.createElement('aside');
    banner.className = 'gw-install-banner';
    banner.innerHTML = `
      <img src="assets/gw-180.png" alt="" width="38" height="38">
      <div><strong>German Worksheets</strong><span>Works offline after the first download.</span></div>
      <button type="button" class="btn btn-primary">Install app</button>
      <button type="button" class="gw-dismiss" aria-label="Dismiss installation suggestion">×</button>`;
    banner.querySelector('.btn').onclick = offerInstall;
    banner.querySelector('.gw-dismiss').onclick = hideBanner;
    directory.before(banner);
    try { localStorage.setItem(bannerKey,'yes'); } catch {}
  }

  let ready, partial, progress = '', issue = '', waiting = false, checking = false;
  const mb = bytes => (bytes / 1e6).toFixed(1) + ' MB';
  function render() {
    const off = disabled();
    const available = navigator.onLine ? 'Available offline' : 'Using offline files';
    label.textContent = off ? 'Offline access off' : waiting ? 'Update ready' :
      progress || (ready ? available : issue || 'Preparing offline access…');
    const lines = [];
    if (ready && !off) {
      lines.push(ready.tools + ' tools · ' + mb(ready.total));
      if (ready.updated) lines.push('Updated ' + new Date(ready.updated).toLocaleDateString());
    } else if (partial && !off) {
      lines.push(mb(partial.bytes) + ' of ' + mb(partial.total) + ' saved');
    }
    if (waiting) lines.push('Close all German Worksheets tabs to use the update next time.');
    else if (issue && (ready || off)) lines.push(issue);
    if (issue === 'File mismatch') lines.push('A file on the server differs from this release. Try again in a few minutes.');
    else if (issue === 'More storage needed') lines.push('Free up space on this device and try again.');
    else if (!off && !ready && !waiting && issue) lines.push('Reconnect to resume or try again.');
    storage.textContent = lines.join('\n');
    check.disabled = checking || waiting || !!progress;
    check.textContent = off ? 'Enable offline access' : progress ? 'Downloading…' : checking ? 'Checking…' :
      ready ? 'Check for updates' : 'Resume download';
    remove.hidden = off;
  }

  const observed = new WeakSet();
  function watch(reg) {
    if (observed.has(reg)) return;
    observed.add(reg);
    function observeWorker() {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (disabled()) return;
        if (worker.state === 'installed' && reg.active) waiting = true;
        if (worker.state === 'redundant' && !waiting && !issue) issue = 'Download paused';
        if (['installed','redundant','activated'].includes(worker.state)) progress = '';
        render();
      });
    }
    reg.addEventListener('updatefound', observeWorker);
    observeWorker();
  }
  sw.addEventListener('message', event => {
    const data = event.data;
    if (disabled() || data?.type !== 'gw-offline') return;
    if (data.state === 'ready') {
      ready = data;
      if (event.source === sw.controller && !waiting && partial?.version === data.version) progress = '';
    } else if (data.state === 'loading') {
      partial = data;
      progress = (ready ? 'Updating' : 'Preparing offline access') + ' · ' + data.percent + '%';
      issue = '';
    } else {
      partial = data;
      progress = '';
      issue = data.state === 'full' ? 'More storage needed' :
        data.state === 'mismatch' ? 'File mismatch' : 'Download paused';
    }
    render();
  });
  sw.addEventListener('controllerchange', () => {
    waiting = false;
    if (!disabled()) sw.controller?.postMessage('gw-status');
  });
  async function refresh(manual = false) {
    if (checking || disabled()) return;
    checking = true;
    issue = '';
    render();
    try {
      let reg = await sw.getRegistration('/');
      if (disabled()) return;
      if (!reg) {
        reg = await sw.register('/sw.js', {updateViaCache:'none'});
        if (disabled()) {
          await reg.unregister();
          await caches.delete(store);
          return;
        }
        watch(reg);
      } else {
        watch(reg);
        reg.active?.postMessage('gw-status');
        const due = Date.now() - Number(read('gw-update-check') || 0) >= 300000;
        if (navigator.onLine && !reg.installing && !reg.waiting && (manual || due)) {
          await reg.update();
          if (!reg.installing) {
            try { localStorage.setItem('gw-update-check',String(Date.now())); } catch {}
          }
        }
      }
      waiting = !!reg.waiting;
      if (manual && !reg.installing && !waiting) issue = navigator.onLine ? 'Up to date' : 'Reconnect to check for updates.';
    } catch {
      issue = ready ? 'Update check unavailable' : 'Download paused';
    } finally {
      checking = false;
      render();
    }
  }
  remove.onclick = async () => {
    if (!confirm('Remove offline files from this device? Your worksheet settings will stay. You’ll need internet until you enable offline access again.')) return;
    try {
      localStorage.setItem(optOut, 'yes');
      const reg = await sw.getRegistration('/');
      if (reg) await reg.unregister();
      await caches.delete(store);
      ready = partial = null;
      waiting = false;
      progress = issue = '';
    } catch { issue = 'Could not remove all offline files.'; }
    render();
  };
  check.onclick = () => {
    try { localStorage.removeItem(optOut); } catch {}
    refresh(true);
  };
  window.addEventListener('storage', e => {
    if (e.key !== optOut) return;
    ready = partial = null;
    progress = issue = '';
    waiting = false;
    render();
    refresh();
  });
  window.addEventListener('online', () => { render(); refresh(true); });
  window.addEventListener('offline', render);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => {
    if (navigator.onLine && !document.hidden && !waiting) refresh();
  }, 300000);
  render();
  refresh();
})();
