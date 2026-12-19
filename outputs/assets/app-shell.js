/* Shared AdminLTE presentation. Generator logic stays in its existing modules. */
(() => {
  const main=document.querySelector('main');
  if(!main)return;
  const embedded=new URLSearchParams(location.search).get('packet')==='1';
  document.body.classList.add('gw-ui','schoolbook');
  for(const el of main.querySelectorAll('select'))el.classList.add('form-select');
  for(const el of main.querySelectorAll('textarea,input:not([type=checkbox]):not([type=radio])'))el.classList.add('form-control');
  for(const el of main.querySelectorAll('input[type=checkbox],input[type=radio]'))el.classList.add('form-check-input');
  for(const el of main.querySelectorAll('button:not([data-projector-stage])'))el.classList.add('btn',el.classList.contains('primary')?'btn-primary':'btn-outline-secondary');
  for(const el of main.querySelectorAll('.panel,.controls'))el.classList.add('card');
  if(embedded){document.body.classList.add('gw-embedded');return}
  const groups=[
    {name:'Writing',items:[['handwriting-worksheet-generator.html','Handwriting from Text','pen'],['alphabet-handwriting.html','Alphabet Handwriting','letters']]},
    {name:'Reading & Vocabulary',items:[['flashcard-generator.html','Flashcards','cards'],['reading-practice-generator.html','Sound Blending','sound'],['letter-find.html','Letter Recognition','letter'],['letter-families-generator.html','Buchstabenfamilien','scissors']]},
    {name:'Bible',items:[['bibel.html','Luther Bible 1912','book'],['bible-lookup-generator.html','Bible Lookup','lookup']]},
    {name:'Puzzles',items:[['crossword-generator.html','Crossword','crossword'],['wordsearch-generator.html','Word Search','search'],['bingo-generator.html','Bingo','grid']]},
    {name:'Packets',items:[['packet-builder.html','Packet Builder','stack']]},
    {name:'Classroom Tools',items:[['text-converter.html','Text Converter','convert'],['letter-projector.html','Letter Projector','screen']]}
  ];
  const icons={
    home:'M3 11 12 3 21 11 M5 10V21H10V15H14V21H19V10',
    pen:'M4 15 16 3 20 7 8 19 3 20Z M13 6 17 10 M12 20H21',
    letters:'M2 19 7 5 12 19 M4 14H10 M15 12Q21 9 21 14V19 M21 15Q13 14 15 18Q17 21 21 18',
    cards:'M3 8H18V20H3Z M6 5H21V17 M7 12H14 M7 16H11',
    sound:'M3 10V14 M7.5 6V18 M12 3V21 M16.5 7V17 M21 10V14',
    letter:'M4 6V3H8 M16 3H20V6 M4 18V21H8 M16 21H20V18 M8 17 12 7 16 17 M10 14H14',
    scissors:'M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M8 8l13 12 M8 16 21 4',
    book:'M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20',
    lookup:'M10 20H4V3H18V8 M8 7H14 M18 15A4 4 0 1 0 10 15A4 4 0 1 0 18 15 M17 18 21 22',
    crossword:'M9 3H15V9H21V15H15V21H9V15H3V9H9Z M9 9H15V15H9Z',
    search:'M17 10A7 7 0 1 0 3 10A7 7 0 1 0 17 10 M15 15 21 21 M7 8H13 M7 12H11',
    grid:'M3 3H21V21H3Z M9 3V21 M15 3V21 M3 9H21 M3 15H21',
    stack:'M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17',
    convert:'M3 7H21L17 3 M21 17H3L7 21',
    screen:'M2 4H22 M4 4V16H20V4 M12 16V21 M8 21H16'
  };
  const items=[['index.html','All Worksheets','home',''],...groups.flatMap(group=>group.items.map(item=>[...item,group.name]))];
  const filename=location.pathname.split('/').pop()||'index.html';
  const current={bibel:'bibel.html',bingo:'bingo-generator.html'}[filename]||filename;
  const siteName='germanworksheets.com';
  document.title=current==='index.html'?siteName:document.title.replace(/ · German Worksheets$/,'')+' · '+siteName;
  document.body.classList.add('sidebar-collapse','layout-fixed','sidebar-expand-lg','bg-body-tertiary');
  const wrapper=document.createElement('div');wrapper.className='app-wrapper';
  const navbar=document.createElement('nav');navbar.className='app-header navbar navbar-expand bg-body';navbar.setAttribute('aria-label','Page navigation');
  navbar.innerHTML='<div class="container-fluid"><button class="btn gw-menu" type="button" data-lte-toggle="sidebar" aria-label="Toggle navigation" aria-controls="gw-sidebar"></button><a class="gw-brand-title" href="index.html"></a></div>';
  const brand=navbar.querySelector('.gw-brand-title');
  const icon = path => '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  brand.innerHTML = `<img src="assets/worksheet-mark.svg#header" width="36" height="43" alt="">${siteName}`;
  navbar.querySelector('.gw-menu').innerHTML = icon('M3 6H21M3 12H21M3 18H21');
  const sidebar=document.createElement('aside');sidebar.id='gw-sidebar';sidebar.className='app-sidebar bg-body-secondary shadow';
  sidebar.innerHTML='<div class="sidebar-brand"></div><div class="sidebar-wrapper"><nav aria-label="Worksheet tools"><ul class="nav sidebar-menu flex-column" role="list"></ul></nav></div>';
  const list=sidebar.querySelector('ul');
  let previousGroup='';
  for(const [href,label,icon,group] of items){
    if(group&&group!==previousGroup){
      previousGroup=group;
      const heading=document.createElement('li');
      heading.className='nav-header gw-group-label';
      heading.textContent=group;
      list.append(heading);
    }
    const li=document.createElement('li');
    li.className='nav-item';
    const a=document.createElement('a');
    a.className='nav-link'+(href===current?' active':'');
    a.href=href;
    if(href===current)a.setAttribute('aria-current','page');
    a.innerHTML='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[icon]+'"/></svg>';
    const text=document.createElement('p');
    text.textContent=label;
    a.append(text);
    li.append(a);
    list.append(li);
  }
  main.classList.add('app-main');
  const footer=document.createElement('footer');footer.className='app-footer';
  const oldVersion=document.getElementById('app-version');if(oldVersion)oldVersion.remove();
  const version=document.createElement('span');version.id='app-version';version.className='float-end';footer.append(version);
  wrapper.append(navbar,sidebar,main,footer);document.body.append(wrapper);
  for(const a of main.querySelectorAll(':scope > a:not(.tool),:scope > header > a'))a.hidden=true;
  if(current==='index.html'){
    main.classList.add('gw-home');
    document.body.classList.add('gw-home-page');
    const directory=main.querySelector('#home-directory');
    const cards=new Map([...directory.querySelectorAll('.tool')].map(card=>[card.getAttribute('href'),card]));
    for(const [index,group]of groups.entries()){
      const section=document.createElement('section');section.className='gw-tool-group';
      const heading=document.createElement('h2');heading.id='tool-group-'+index;heading.textContent=group.name;section.setAttribute('aria-labelledby',heading.id);
      const grid=document.createElement('div');grid.className='gw-tools';
      for(const [href]of group.items){const card=cards.get(href);if(!card)continue;grid.append(card)}
      section.append(heading,grid);directory.append(section);
    }
  }
  // Show a consistent way back on public tools. Keep private and test navigation separate.
  if(items.slice(1).some(([href])=>href===current)){
    const heading=main.querySelector('h1');
    const back=document.createElement('a');
    back.href='index.html';
    back.className='book-back screen';
    back.innerHTML=icon('M15 5l-7 7 7 7')+'All worksheets';
    heading.before(back);
  }
  for(const back of main.querySelectorAll(':scope > div > a[href="test.html"]')){
    back.classList.add('book-back','screen');
    back.innerHTML=icon('M15 5l-7 7 7 7')+'Test pages';
  }
  const admin=main.querySelector('#inbox,#analytics-private,#queue-private');
  if(admin){
    const tabs=document.createElement('nav');
    tabs.className='gw-admin-tabs';
    tabs.setAttribute('aria-label','Admin');
    for(const [id,label,url] of [['inbox','Feedback','/admin'],['analytics-private','Analytics','/admin/analytics'],['queue-private','Song preparation','/admin/songs']]){
      const link=document.createElement('a');
      link.href=url;
      link.textContent=label;
      if(admin.id===id)link.setAttribute('aria-current','page');
      tabs.append(link);
    }
    admin.prepend(tabs);
  }
  const menu=navbar.querySelector('button');
  // A closed menu keeps the worksheet at full width on both sides of the breakpoint.
  matchMedia('(min-width:992px)').addEventListener('change',()=>requestAnimationFrame(()=>document.body.classList.add('sidebar-collapse')));
  const close=document.createElement('button');
  close.type='button';
  close.className='btn gw-menu d-lg-none';
  close.textContent='Close ×';
  close.addEventListener('click',()=>{menu.click();menu.focus({preventScroll:true})});
  sidebar.querySelector('.sidebar-brand').append(close);
  const updateMenu=()=>{const mobile=matchMedia('(max-width: 991.98px)').matches;const expanded=mobile?document.body.classList.contains('sidebar-open'):!document.body.classList.contains('sidebar-collapse');menu.setAttribute('aria-expanded',String(expanded));sidebar.inert=!expanded};
  new MutationObserver(updateMenu).observe(document.body,{attributes:true,attributeFilter:['class']});window.addEventListener('resize',updateMenu);updateMenu();
  document.addEventListener('keydown',e=>{if(!e.defaultPrevented&&e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'&&!document.querySelector('dialog[open]')&&!document.fullscreenElement){menu.click();menu.focus()}});

  // Keep the generator's own PDF handler and validation as the source of truth.
  const save=main.querySelector('button[data-preview]');
  if(save){
    const preview=document.getElementById(save.dataset.preview);
    const create=document.getElementById(save.dataset.create);
    const initialLabel=create?.textContent;
    const end=document.createElement('div');
    end.className='gw-preview-actions screen';
    end.innerHTML='<button type="button" class="btn btn-outline-secondary">↑ Back to settings</button><button type="button" class="btn btn-primary">Save PDF</button>';
    preview.after(end);
    const [back,repeat]=end.querySelectorAll('button');
    back.addEventListener('click',()=>{
      const heading=main.querySelector('h1');
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    });
    repeat.addEventListener('click',()=>save.click());
    const jump=document.createElement('button');
    jump.type='button';
    jump.className='btn gw-preview-jump screen';
    jump.textContent='Preview ↓';
    jump.addEventListener('click',()=>{
      preview.tabIndex=-1;
      preview.focus({preventScroll:true});
      preview.scrollIntoView({block:'start'});
    });
    if(create&&save.dataset.again)save.after(jump);
    const emphasize=(button,active)=>{
      button.classList.toggle('primary',active);
      button.classList.toggle('btn-primary',active);
      button.classList.toggle('btn-outline-secondary',!active);
    };
    function syncPreview(){
      const ready=!!preview.childElementCount&&!preview.hidden;
      end.hidden=jump.hidden=!ready;
      repeat.disabled=save.matches(':disabled');
      if(create){
        emphasize(create,!ready);
        emphasize(save,ready);
        create.textContent=ready&&save.dataset.again?save.dataset.again:initialLabel;
      }
    }
    const observer=new MutationObserver(syncPreview);
    observer.observe(save,{attributes:true,attributeFilter:['disabled']});
    observer.observe(preview,{childList:true,attributes:true,attributeFilter:['hidden']});
    const fieldset=save.closest('fieldset');
    if(fieldset)observer.observe(fieldset,{attributes:true,attributeFilter:['disabled']});
    syncPreview();
  }
})();
