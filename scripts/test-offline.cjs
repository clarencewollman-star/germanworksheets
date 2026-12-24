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
          await p.selectOption('#hand-font','Fraktur');
          await p.waitForFunction(() => document.fonts.check('40px Handschrift') &&
            document.fonts.check('24px Fraktur') && document.querySelector('#pages text[font-family="Fraktur"]'));
          assert.equal(await p.locator('#pages text[font-family="Fraktur"]').first().getAttribute('font-size'),'24');
          assert(await p.evaluate(() => {
            const lines = [...document.querySelectorAll('#pages svg:first-child line')];
            const baseline = lines.find(line=>line.getAttribute('stroke')==='#ff9297');
            const middle = lines.find(line=>line.hasAttribute('stroke-dasharray'));
            return Math.abs(baseline.getAttribute('y1')-middle.getAttribute('y1')-40*.214)<.001;
          }), 'Medium keeps 40 pt Handschrift guides with 24 pt Fraktur');
          await p.selectOption('#copy-rows','2');
          if (!alphabet) await p.fill('#source','Die Blume ist schön. '.repeat(14));
          assert(await p.evaluate(() => [...document.querySelectorAll('#pages svg')].every(svg => {
            const examples = [...new Set([...svg.querySelectorAll('text[font-family="Fraktur"]')].map(el=>+el.getAttribute('y')))];
            const guides = [...svg.querySelectorAll('line[stroke="#ff9297"]')].map(el=>+el.getAttribute('y1'));
            return examples.length && guides.length===examples.length*2 &&
              examples.every((y,i)=>y<guides[2*i] && (!i||y>guides[2*i-1]));
          })), 'Each Fraktur example needs two writing rows on the same page');
          if (!alphabet) {
            assert(await p.evaluate(() => {
              const pt=Number(fontSize.value), limit=writingArea().right-writingStart(pt);
              const lines=wrap(source.value,pt);
              return lines.join(' ')===source.value.trim() && lines.every(line=>
                scriptBox(convertHandschrift(line),pt).width*1.2<=limit && frakturBox(line,pt).width<=limit);
            }), 'Fraktur line must allow room for Handschrift');
            await p.fill('#source','Der Schmetterling fliegt.');
            await p.click('button[value="missing"]');
            assert(await p.evaluate(() => {
              const line=document.querySelector('.missing-word-line');
              return +line.getAttribute('x2')-line.getAttribute('x1')>=
                scriptBox(convertHandschrift('Schmetterling'),Number(fontSize.value)).width*1.25-.01;
            }), 'Missing words need handwritten answer space');
            await p.click('button[value="trace"]');
          }
          await download(p,save);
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
  // Leave both the old homepage and a real edited worksheet open during an upgrade.
  const worksheet = await c.newPage();
  await worksheet.goto(origin+'/handwriting-worksheet-generator.html');
  const draft = 'Meine Zeile bleibt hier.';
  await worksheet.fill('#source',draft);
  await worksheet.evaluate(() => { window.draftWasOpen = true; });
  const oldStyle = entries.find(([url])=>url.includes('/generated/home.'));
  newHome = fs.readFileSync(path.join(root,'index.html'),'utf8')
    .replace('<body>','<body data-updated="yes">')
    .replace(/<link[^>]+href="assets\/generated\/home\.[^"]+"[^>]*>/,'');
  assert(!newHome.includes(oldStyle[0].slice(1)));
  const updated = [first[0],createHash('sha256').update(newHome).digest('hex'),Buffer.byteLength(newHome)];
  const oldRelease = JSON.parse(worker.split(';')[0].slice('const release = '.length));
  const changed = {...oldRelease,version:'99.0.1',entries:entries.filter(row=>row!==oldStyle).map(row=>row===first?updated:row)};
  revision = worker.replace(JSON.stringify(oldRelease), JSON.stringify(changed));
  await offline(c,false);
  await p.waitForFunction(() => document.querySelector('.gw-offline small').textContent==='Version 99.0.1');
  await state('Available offline');
  assert.equal(await p.locator('.gw-update-notice').count(),0);
  assert(!/close all|update ready/i.test(await p.locator('.gw-offline').textContent()));
  assert.equal(await p.locator('body').getAttribute('data-updated'),null);
  assert.equal(await p.evaluate(async () => (await (await fetch('/')).text()).includes('data-updated')),true);
  assert.equal(hits['/assets/bible-1912/1.js'],1);
  await offline(c,true);
  assert(await worksheet.evaluate(() => window.draftWasOpen));
  assert.equal(await worksheet.inputValue('#source'),draft);
  await download(worksheet,'print');
  assert(await p.evaluate(async url => (await fetch(url)).ok,oldStyle[0]));
  const next = await c.newPage();
  assert((await next.goto(origin)).fromServiceWorker());
  await next.waitForFunction(async () => !(await navigator.serviceWorker.ready).waiting);
  assert.equal(await next.locator('body').getAttribute('data-updated'),'yes');
  await worksheet.close();
  await p.close();
  await offline(c,false);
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
  console.log('PASS bad update fallback, automatic activation with an open worksheet and storage opt-out / re-enable');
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
  // Use the real homepage and stylesheet for the separate mobile layout check.
  newHome = undefined;
  revision = '';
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
