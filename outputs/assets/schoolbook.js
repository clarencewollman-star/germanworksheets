// Render the directory samples and the two handwriting previews.
(() => {
  if (document.body.classList.contains('gw-embedded')) return;
  const one = selector => document.querySelector(selector);
  const directory = one('#home-directory');
  const isAlphabet = new URLSearchParams(location.search).get('mode') === 'alphabet';
  const icon = path => '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const arrow = icon('M9 5l7 7-7 7');
  const back = icon('M15 5l-7 7 7 7');
  if (directory) decorateDirectory();
  else setupWriting();

  function decorateDirectory() {
    // Each script has its own worksheet guide positions at 100 units per em.
    function ruledSample(plain,width,font='Hand') {
      const handschrift = font === 'Handschrift';
      const encode = handschrift ? convertHandschrift : convert;
      const [top,mid,bottom] = handschrift ? [-60,-21.4,38.1] : [-80,-31,46.6];
      const height = handschrift ? 140 : 180;
      return `<svg class="ruled" viewBox="0 ${handschrift ? -96 : -124} ${width} ${height}" aria-hidden="true">
        <path d="M0 ${top}H${width} M0 ${bottom}H${width}"/>
        <path d="M0 ${mid}H${width}" stroke-dasharray="8 8"/>
        <path class="baseline" d="M0 0H${width}"/>
        <text x="${width/2}" y="0" font-family="${font}" font-size="100" text-anchor="middle"
          font-kerning="none" font-variant-ligatures="none" fill="currentColor">${encode(plain)}</text>
      </svg>`;
    }
    one('.app-header .container-fluid').append(one('.home-art'));
    const pen = one('.pen-sample');
    pen.innerHTML = ruledSample(pen.textContent, 810, 'Handschrift');
    const samples = {
      'handwriting-worksheet-generator': ruledSample('Liebe',294),
      'alphabet-handwriting': ruledSample('A a',250),
      'flashcard-generator': '<div class="mini-flash"><span>Aa</span><img alt="" src="assets/alphabet-reader/a.png"></div>',
      'reading-practice-generator': '<span class="blend">M<span>a</span></span><span class="blend">m<span>a</span></span>',
      'letter-find': '<span class="find">b <b>a</b> d<br><b>a</b> d b</span>',
      'letter-families-generator': '<div class="family-example"><span>B</span><span>'+convertHandschrift('b')+'</span><img alt="" src="assets/alphabet-reader/b.png"></div>',
      'bibel': '<img class="old-book" alt="" src="assets/fibel/reading-images-color/fibel-20-buch.jpg">',
      'bible-lookup-generator': '<div class="verse"><small>1 Mose 1:1</small><br>Am Anfang<br>_____ Gott</div>',
      'crossword-generator': grid('.H...BAUM..U....S...'),
      'wordsearch-generator': grid('OBSTBROTBUCHWIND',4),
      'bingo-generator': grid('A7DM★23BT',3),
      'packet-builder': '<div class="sheets"><b>Aa</b></div>',
      'text-converter': '<span class="convert">Aa</span> '+arrow+' <span class="hand">Aa</span>',
      'letter-projector': '<span class="project">Sch</span>'
    };
    for (const section of directory.querySelectorAll('.gw-tool-group')) {
      const first = section.querySelector('.tool');
      const nav = [...document.querySelectorAll('#gw-sidebar a')].find(link=>link.href===first.href);
      if(nav) section.querySelector('h2').prepend(nav.querySelector('svg').cloneNode(true));
      for (const link of section.querySelectorAll('.tool')) {
        const id = link.getAttribute('href').replace(/\.html$/, '');
        if (!samples[id]) continue;
        const art = document.createElement('div');
        art.className = 'book-sample '+id;
        art.setAttribute('aria-hidden','true');
        art.innerHTML = samples[id];
        link.prepend(art);
        link.querySelector('.tool-arrow').innerHTML = arrow;
      }
    }
    for (const sample of document.querySelectorAll('.hand, .sheets b')) {
      sample.textContent = convert(sample.textContent);
    }
    one('.project').textContent = convertFraktur('Sch');
    const groups = [...directory.children];
    for (let i=0;i<groups.length;i+=2) {
      const column = document.createElement('div');
      column.className = 'book-column';
      column.append(...groups.slice(i,i+2));
      directory.append(column);
    }
    function grid(letters,n=5) {
      return '<div class="mini-grid" style="--columns:'+n+'">'+
        [...letters].map(ch=>ch==='.'?'<i></i>':'<b>'+ch+'</b>').join('')+'</div>';
    }
  }

  function setupWriting() {
    const controls = one('.controls');
    const pages = one('#pages');
    const save = one('#print');
    const status = one('#status');
    const main = one('main');
    main.classList.add('book-writing');
    const work = document.createElement('div');
    work.className = 'book-work';
    controls.before(work);
    work.append(controls);
    controls.insertAdjacentHTML('beforeend','<div class="book-save"><a href="#pages">Preview ↓</a></div>');
    one('.book-save').append(save);
    const actionRow = one('#hand-font').closest('.actions');
    actionRow.classList.add('book-fields');
    work.insertAdjacentHTML('beforeend',`<section class="book-preview" aria-label="Live worksheet">
      <div class="book-bar screen"><h2 tabindex="-1">Page preview</h2>
        <div class="page-steps">
          <button type="button" aria-label="Previous page">${back}</button>
          <span aria-live="polite"></span>
          <button type="button" aria-label="Next page">${arrow}</button>
        </div>
        <button type="button" class="expand-page">${icon('M4 9V4H9M15 4H20V9M4 15V20H9M15 20H20V15')}Enlarge</button>
      </div>
      <div class="book-desk"></div>
    </section>`);
    const desk = one('.book-desk');
    desk.append(pages);
    pages.tabIndex = -1;
    const previewHeading = one('.book-preview h2');
    one('.book-save a').addEventListener('click',event=>{
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      previewHeading.focus({preventScroll:true});
      previewHeading.scrollIntoView({block:'start'});
    });
    status.classList.add('screen');
    one('.book-preview').append(status);
    const steps = one('.page-steps');
    const [prev,next] = steps.querySelectorAll('button');
    const expand = one('.expand-page');
    const large = document.createElement('dialog');
    large.className = 'book-large screen';
    large.setAttribute('aria-label','Enlarged worksheet');
    large.innerHTML = `<div class="book-bar">
      <button type="button" class="sheet-zoom">Zoom in</button>
      <span class="sheet-label">Handwriting</span>
      <button type="button" class="close-large">Close ×</button>
    </div><div class="large-sheet" tabindex="0" role="region" aria-label="Worksheet page"></div>`;
    document.body.append(large);
    const sheet = large.querySelector('.large-sheet');
    const zoom = large.querySelector('.sheet-zoom');
    function setZoom(enlarged) {
      sheet.classList.toggle('zoomed',enlarged);
      zoom.textContent = enlarged ? 'Fit width' : 'Zoom in';
      sheet.scrollTo(0,0);
    }
    zoom.onclick = ()=>setZoom(!sheet.classList.contains('zoomed'));
    let current = 0;
    function update() {
      const count = pages.childElementCount;
      const box = pages.querySelector('svg')?.viewBox.baseVal;
      if (box) desk.style.setProperty('--sheet-ratio',box.width / box.height);
      current = Math.max(0,Math.min(current,count-1));
      Array.from(pages.children).forEach((page,i)=>page.classList.toggle('shown',i===current));
      steps.hidden = count < 2;
      one('.book-save a').hidden = !count;
      steps.querySelector('span').textContent = (current+1)+' of '+count;
      prev.disabled = !current;
      next.disabled = current+1>=count;
      expand.disabled = !count;
      if (large.open) {
        if (!count) return large.close();
        sheet.replaceChildren(pages.children[current].cloneNode(true));
        sheet.scrollTo(0,0);
      }
    }
    prev.onclick = ()=>{ current--; update() };
    next.onclick = ()=>{ current++; update() };
    expand.onclick = ()=>{
      large.querySelector('.book-bar').prepend(steps);
      setZoom(false);
      large.showModal();
      update();
    };
    large.querySelector('.close-large').onclick = ()=>large.close();
    large.onclose = ()=>{expand.before(steps);sheet.replaceChildren()};
    new MutationObserver(update).observe(pages,{childList:true});
    controls.addEventListener('change',()=>{current=0;update()},true);
    controls.addEventListener('input',()=>{current=0;update()},true);
    if (isAlphabet && one('#worksheet-type')) {
      const choose = ()=>one('.practice-modes [value="alphabet"]').click();
      if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',choose,{once:true});
      else choose();
    }
    update();
  }
})();
