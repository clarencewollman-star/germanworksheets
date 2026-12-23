// Run after stamping with Playwright and Chrome installed. No deployed services needed.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const root = path.join(__dirname,'../outputs');
const worker = fs.readFileSync(path.join(root,'sw.js'),'utf8');
const {entries,tools} = JSON.parse(worker.split(';')[0].slice('const release = '.length));
const types = {'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const counts = [];
const hits = {};
const proxyTag = '<script\n    src="https://webstats.wardenhb.com/api/script.js?siteId=bf117de5904c"\n    defer\n></script>';
let proxyEnabled = true;
let interrupt = '', disconnected = false, revision = '';
let newHome;
const server = http.createServer((req,res) => {
  const name = new URL(req.url,'http://localhost').pathname;
  if (disconnected || name === interrupt) { res.writeHead(503); res.end(); return; }
  hits[name] = (hits[name] || 0) + 1;
  if (name === '/api/feedback/analytics/event') {
    let raw = '';
    req.on('data', chunk => raw += chunk);
    req.on('end', () => { counts.push(JSON.parse(raw)); res.end('{}'); });
    return;
  }
  const file = path.join(root,name === '/' ? '/index.html' : name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end(); return;
  }
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
  if (name === '/sw.js' && revision) return res.end(revision);
  if (newHome && (name === '/' || name === '/index.html')) return res.end(newHome);
  if (proxyEnabled && name.endsWith('.html')) {
    return res.end(fs.readFileSync(file,'utf8').replace('</head>',proxyTag+'</head>'));
  }
  res.end(fs.readFileSync(file));
});

const pdf = {
  'handwriting-worksheet-generator':['','print'], 'alphabet-handwriting':['','print'],
  'flashcard-generator':['','save'], 'reading-practice-generator':['','download'],
  'letter-find':['create','save'], 'letter-families-generator':['family-create','family-save'],
  'bible-lookup-generator':['lookup-create','lookup-save'], 'crossword-generator':['generate','download'],
  'wordsearch-generator':['generate','download'], 'bingo-generator':['bingo-create','bingo-save'],
  'packet-builder':['preview-button','download-button'], 'text-converter':['','print-pages']
};
async function download(p,id,ext='pdf') {
  const [file] = await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
  const bytes = fs.readFileSync(await file.path());
  assert(file.suggestedFilename().toLowerCase().endsWith('.'+ext));
  assert.equal(bytes.subarray(0,2).toString(),ext === 'pdf' ? '%P' : 'PK');
  assert(bytes.length > 1000);
}
async function offline(context,value) {
  disconnected = value;
  await context.setOffline(value);
}
async function run(browser,origin) {
  const c = await browser.newContext({acceptDownloads:true,
    userAgent:'Mozilla/5.0 Chrome/140.0 Safari/537.36'});
  const p = await c.newPage();
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('requestfailed', r => {
    // Moving the form into the shared layout restarts the three iframes.
    if (r.url().includes('?packet=1') && r.failure()?.errorText === 'net::ERR_ABORTED') return;
    if (disconnected && !r.url().endsWith('/sw.js')) errors.push([r.url(),r.failure()]);
  });
  const state = text => p.waitForFunction(s => document.querySelector('.gw-offline [role=status]')?.textContent.includes(s),text);
  interrupt = '/assets/bible-1912/40.js';
  await p.goto(origin);
  await p.click('.gw-dismiss');
  await state('paused');
  assert.equal(hits['/assets/bible-1912/1.js'],1);
  interrupt = '';
  await offline(c,true);
  await offline(c,false);
  await state('Available offline');
  assert.equal(hits['/assets/bible-1912/1.js'],1);
  const keys = await p.evaluate(async () => (await (await caches.open('gw-public-v1')).keys()).map(r=>r.url));
  assert.equal(keys.length,entries.length+1);
  assert(await p.evaluate(async tag => (await (await fetch('/index.html')).text()).includes(tag),proxyTag));
  assert(!keys.some(url => /\/admin\b|\/test\.|\/api\/|\/songs\/|\/fibel\.html/.test(url)));
  console.log('PASS interrupted initial download and resume');
  await offline(c,true);
  await p.goto(origin+'/');
  assert.equal(await p.locator('script[src*="webstats."]').count(),0);
  console.log('PASS verified production pages, no counter request offline');
  assert(await p.evaluate(async () => {
    const fonts = await Promise.all(['Hand','Fraktur','Handschrift'].map(f=>document.fonts.load('32px '+f)));
    return fonts.every(f=>f.length && f.every(face=>face.status==='loaded'));
  }));
  await p.evaluate(async paths => {
    for (const src of paths) {
      const img = new Image();
      img.src = src;
      await img.decode();
    }
  },entries.map(([url])=>url).filter(url=>/\.(png|jpg|svg)$/.test(url)));
  assert.equal(await p.locator('.gw-install-banner').count(),0);
  const links = await p.locator('a.tool').evaluateAll(a => a.map(el=>el.getAttribute('href')));
  assert.equal(links.length,tools);
  for (const link of links) {
    const name = link.replace('.html','');
    console.log('Testing offline',name);
    const response = await p.goto(origin+'/'+link);
    assert(response.fromServiceWorker());
    await p.waitForFunction(() => document.querySelector('main') && document.fonts.status === 'loaded');
    if (pdf[name]) {
      const [create,save] = pdf[name];
      if (name === 'handwriting-worksheet-generator' || name === 'alphabet-handwriting') {
        const alphabet = name === 'alphabet-handwriting';
        const family = alphabet ? 'HandschriftTraceDashed' : 'HandschriftTrace';
        if (!alphabet) await p.fill('#source','Die Blume ist schön. Äpfel, Wörter und Füße.');
        await p.selectOption('#hand-font',family);
        await p.waitForFunction(font => [...document.fonts].some(face => face.family === font && face.status === 'loaded')
          && document.querySelector('#pages svg text[font-family="'+font+'"]'),family);
        if (!alphabet) assert.match(await p.inputValue('#encoded'),/Die\$ Blume\$ #ist <ön\$/);
      }
      if (name === 'text-converter') await p.fill('#input','Ein kleiner Test mit Äpfeln und Wasser.');
      if (create) await p.click('#'+create);
      if (name === 'packet-builder') {
        assert.equal(p.frames().length,4);
        await p.locator('#preview figure').nth(2).waitFor();
      }
      await download(p,save);
      if (name === 'text-converter') {
        await download(p,'save-word','docx');
        await download(p,'save-powerpoint','pptx');
      }
    } else if (name === 'bibel') {
      assert.equal(await p.evaluate(async () => {
        await Promise.all(luther1912Catalog.map(b => Luther1912.loadBook(b.id)));
        return Luther1912.books.size;
      }),76);
      await p.locator('.bibel-verse-text').first().click();
      await p.click('#bible-project');
      await p.waitForSelector('dialog[open]');
      await p.keyboard.press('PageDown');
      await p.keyboard.press('Escape');
    } else if (name === 'letter-projector') {
      await p.check('#pictures');
      for (const review of ['alphabet','sounds']) {
        await p.selectOption('#review',review);
        await p.click('#next');
        await p.waitForFunction(() => document.querySelector('#stage img')?.naturalWidth > 0);
      }
    } else throw Error('Add a test for '+name);
    assert.deepEqual(errors,[]);
  }
  for (const route of ['/bibel#40/2','/bingo','/index.html?from=install']) {
    assert((await p.goto(origin+route)).fromServiceWorker());
  }
  console.log('PASS all public pages, downloads, Bible books and projectors');
  const queued = await p.evaluate(() => Object.keys(localStorage).filter(k=>k.startsWith('gw-count:')).length);
  assert(queued >= tools);
  await offline(c,false);
  await p.waitForFunction(() => !Object.keys(localStorage).some(k=>k.startsWith('gw-count:')));
  assert.equal(counts.filter(row=>row.receipt).length,queued);
  assert(!JSON.stringify(counts).includes('Äpfeln'));
  console.log('PASS offline analytics replay');
  const first = entries.find(row=>row[0]==='/index.html');
  // Neither the plain page nor the proxy version may contain other changes.
  newHome = fs.readFileSync(path.join(root,'index.html'),'utf8').replace('</head>',proxyTag+'</head>')+'unexpected';
  revision = worker.replace(first[1],'0'.repeat(64));
  await p.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await p.waitForFunction(() => document.querySelector('.gw-storage').textContent.includes('File mismatch'));
  proxyEnabled = false;
  await offline(c,true);
  assert((await p.goto(origin+'/')).fromServiceWorker());
  await state('Using offline');
  newHome = fs.readFileSync(path.join(root,'index.html'),'utf8').replace('<body>','<body data-updated="yes">');
  const updated = [first[0],createHash('sha256').update(newHome).digest('hex'),Buffer.byteLength(newHome)];
  revision = worker.replace(JSON.stringify(first), JSON.stringify(updated));
  await offline(c,false);
  await state('Update ready');
  assert.equal(await p.locator('body').getAttribute('data-updated'),null);
  assert.equal(await p.evaluate(async () => (await (await fetch('/')).text()).includes('data-updated')),false);
  assert.equal(hits['/assets/bible-1912/1.js'],1);
  await p.close();
  const next = await c.newPage();
  await next.goto(origin);
  await next.waitForFunction(async () => !(await navigator.serviceWorker.ready).waiting);
  assert.equal(await next.locator('body').getAttribute('data-updated'),'yes');
  await next.click('.gw-menu');
  await next.click('.gw-offline summary');
  next.once('dialog', d=>d.accept());
  await next.click('.gw-remove');
  await next.waitForFunction(async () => !await caches.has('gw-public-v1'));
  await next.reload();
  await next.waitForFunction(() => document.querySelector('.gw-offline [role=status]').textContent.includes('off'));
  assert(!await next.evaluate(async () => !!await navigator.serviceWorker.getRegistration('/')));
  await next.click('.gw-menu');
  await next.click('.gw-offline summary');
  await next.click('.gw-check');
  await next.waitForFunction(() => document.querySelector('.gw-offline [role=status]').textContent.includes('Available offline'));
  console.log('PASS bad update fallback, deferred activation and storage opt-out / re-enable');
  await next.close();
  await offline(c,true);
  const fresh = await c.newPage();
  assert((await fresh.goto(origin+'/')).fromServiceWorker());
  await fresh.waitForSelector('a.tool');
  assert((await fresh.goto(origin+'/bibel#40/2')).fromServiceWorker());
  await fresh.waitForSelector('.bibel-verse-text');
  assert.equal(await fresh.locator('#bible-heading').innerText(),'Matthäus 2');
  console.log('PASS reopen offline after closing every tab');
  await offline(c,false);
  await c.close();
  const mobile = await browser.newContext({viewport:{width:375,height:812}, isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15 Safari/604.1'});
  const phone = await mobile.newPage();
  await phone.goto(origin);
  assert((await phone.locator('.gw-install-banner').innerText()).includes('Works offline'));
  await phone.click('.gw-install-banner .btn');
  await phone.waitForSelector('.gw-install-help[open]');
  assert((await phone.locator('.gw-install-help').innerText()).includes('Add to Home Screen'));
  assert((await phone.locator('.gw-install-help').innerText()).includes('Available offline'));
  await phone.click('.gw-install-help button');
  assert(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await phone.addInitScript(() => Object.defineProperty(navigator,'standalone',{value:true}));
  await phone.reload();
  assert(await phone.locator('.gw-install').isHidden());
  console.log('PASS narrow layout, iPhone instructions and standalone mode in Chrome');
  await mobile.close();
}

server.listen(0,'127.0.0.1',async () => {
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
    await run(browser,'http://127.0.0.1:'+server.address().port);
  } catch (error) {
    console.error(error);
    for (const c of browser?.contexts() || []) for (const p of c.pages()) {
      console.error(p.url(),(await p.locator('main').innerText({timeout:1000}).catch(()=>'' )).slice(-420));
      console.error(await p.locator('.gw-offline').textContent({timeout:1000}).catch(()=>''));
    }
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
