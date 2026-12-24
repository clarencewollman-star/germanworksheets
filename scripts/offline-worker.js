// stamp-version.cjs prepends the exact public files for this release.
// One cache, content-addressed entries. Switch only after every file verifies.
const store = 'gw-public-v1';
const files = new Map(release.entries.map(([path, hash, bytes, proxyHash]) =>
  [path, {hash, bytes, proxyHash, key: location.origin + path + '?gw=' + hash + '&bytes=' + bytes +
    (proxyHash ? '&proxy=' + proxyHash : '')}]));
const aliases = {'/':'/index.html', '/bingo':'/bingo-generator.html', '/bibel':'/bibel.html'};
const total = release.entries.reduce((sum, entry) => sum + entry[2], 0);
const stamp = location.origin + '/.gw-ready-' + release.version;
let job;

async function notify(state, details = {}) {
  const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
  for (const client of clients) client.postMessage({type:'gw-offline', version:release.version,
    tools:release.tools, total, state, ...details});
}

async function prepare(cache) {
  const saved = new Set((await cache.keys()).map(r => r.url));
  const queue = [...files].filter(([, file]) => !saved.has(file.key));
  const missing = queue.length;
  let bytes = total - queue.reduce((sum, [, file]) => sum + file.bytes, 0);
  let last = -1;
  async function progress() {
    const percent = Math.min(99, Math.floor(bytes * 100 / total));
    if (percent === last) return;
    last = percent;
    await notify('loading', {percent, bytes});
  }
  const controller = new AbortController();
  async function download() {
    while (queue.length && !controller.signal.aborted) {
      const [url, file] = queue.shift();
      const response = await fetch(url, {cache:'no-store', redirect:'error', signal:controller.signal});
      if (response.status !== 200) throw Error('Unavailable file ' + url);
      // Reject incomplete transfers, captive portal pages and mixed deployments.
      const data = await response.clone().arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
      const hash = Array.from(digest, b => b.toString(16).padStart(2,'0')).join('');
      if (hash !== file.hash && hash !== file.proxyHash) {
        throw new DOMException('Unexpected contents for ' + url, 'DataError');
      }
      await cache.put(file.key, response);
      bytes += file.bytes;
      await progress();
    }
  }
  try {
    await progress();
    await Promise.all(Array.from({length:4}, download));
    if (missing || !saved.has(stamp))
      await cache.put(stamp, new Response(String(Date.now())));
  } catch (error) {
    controller.abort();
    const state = error.name === 'QuotaExceededError' ? 'full' :
      error.name === 'DataError' ? 'mismatch' : 'paused';
    await notify(state, {bytes});
    throw error;
  }
}

function build(cache) {
  if (!job) job = prepare(cache).finally(() => { job = null; });
  return job;
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(store).then(build).then(() => self.skipWaiting()));
});

async function status() {
  const cache = await caches.open(store);
  const keys = await cache.keys();
  const saved = new Set(keys.map(r => r.url));
  if (!saved.has(stamp) || ![...files.values()].every(f => saved.has(f.key))) await build(cache);
  const updated = Number(await (await cache.match(stamp))?.text());
  await notify('ready', {updated});
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(store);
    const keep = new Set([stamp, ...Array.from(files.values(), f => f.key)]);
    const stale = (await cache.keys()).filter(key => !keep.has(key.url));
    // A page may still be loading when control changes. Keep the previous
    // pages' immutable scripts and styles for one upgrade, but never old HTML.
    const previousAssets = new Set();
    for (const key of stale) {
      if (!new URL(key.url).pathname.endsWith('.html')) continue;
      const html = await (await cache.match(key))?.text();
      for (const [asset] of (html || '').matchAll(/assets\/generated\/[\w.-]+\.[a-f0-9]{12}\.(?:js|css)/g)) {
        previousAssets.add('/' + asset);
      }
    }
    for (const key of stale) {
      if (!previousAssets.has(new URL(key.url).pathname)) await cache.delete(key);
    }
    await self.clients.claim();
    await status();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'gw-status') event.waitUntil(status());
});

// Keep the server's traffic counter online. Offline pages should never wait
// for its external script. Only edit a copy of an already verified response.
async function serve(file, request) {
  const hit = await caches.match(file.key, {cacheName:store}).catch(() => null);
  if (!hit) return fetch(request);
  if (!file.proxyHash || navigator.onLine !== false) return hit;
  const headers = new Headers(hit.headers);
  headers.delete('Content-Encoding');
  headers.delete('Content-Length');
  return new Response((await hit.text()).replace(release.statsTag, ''), {headers});
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname === '/bingo/' || url.pathname === '/bibel/') {
    event.respondWith(Response.redirect(location.origin + url.pathname.slice(0,-1) + url.search, 302));
    return;
  }
  // Query parameters such as packet=1 belong to the page, not its file.
  const file = files.get(aliases[url.pathname] || url.pathname);
  if (!file && /^\/assets\/generated\/[\w.-]+\.[a-f0-9]{12}\.(js|css)$/.test(url.pathname)) {
    event.respondWith(caches.match(request, {cacheName:store, ignoreSearch:true})
      .then(hit => hit || fetch(request)));
    return;
  }
  if (!file) return;
  event.respondWith(serve(file, request));
});
