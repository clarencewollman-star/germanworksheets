(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const labels = {missing:'Needs lyrics', draft:'Draft', ready:'Ready', processed:'Processed', skipped:'Skipped'};
  const collator = new Intl.Collator(undefined, {numeric:true, sensitivity:'base'});
  let songs = [], selected = null, dirty = false, busy = false, limit = 250, objectUrl = null;
  const localFiles = new Map();
  const stateOf = song => song.state === 'draft' && !song.lyrics.trim() ? 'missing' : song.state;
  const filename = song => song.filePath.split('/').at(-1);
  const status = message => { el('queue-status').textContent = message; };
  function signedOut() {
    el('queue-private').hidden = true;
    el('queue-auth').hidden = false;
    el('queue-auth').replaceChildren('Please sign in to view your private song list. ');
    const link = document.createElement('a'); link.href = '/admin'; link.textContent = 'Sign in to Admin';
    el('queue-auth').append(link);
    songs = []; selected = null; dirty = false;
    el('queue-lyrics').value = ''; el('queue-title').value = '';
    el('queue-list').replaceChildren(); el('queue-editor').hidden = true;
    releaseAudio(); localFiles.clear();
  }
  async function api(path = '', data) {
    const response = await fetch('/api/feedback/song-queue' + path, data === undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json','X-Feedback-Request':'1'}, body:JSON.stringify(data)
    });
    if (response.status === 401) { signedOut(); throw new Error('Please sign in again.'); }
    const value = await response.json();
    if (!response.ok) throw new Error(value.error || 'Could not load the song list.');
    return value;
  }
  const readySongs = () => songs.filter(song => song.state === 'ready' && song.lyrics.trim());
  function badge(song) {
    const mark = document.createElement('span'), state = stateOf(song);
    mark.className = 'queue-badge'; mark.dataset.state = state; mark.textContent = labels[state]; return mark;
  }
  function totals() {
    const counts = {all:songs.length, missing:0, draft:0, ready:0, processed:0, skipped:0};
    for (const song of songs) counts[stateOf(song)]++;
    el('queue-totals').replaceChildren(...Object.entries(counts).map(([key,n])=>{
      const item = document.createElement('div'), count = document.createElement('strong');
      item.className = 'queue-total'; count.textContent = n; item.append(count, key==='all'?'Total':labels[key]); return item;
    }));
    el('queue-export').disabled = !readySongs().length || busy;
  }
  function filtered() {
    const query = el('queue-search').value.trim().toLocaleLowerCase();
    const filter = el('queue-filter').value;
    return songs.filter(song => (filter==='all'||stateOf(song)===filter) &&
      (!query||[song.title,song.filePath].some(value=>value.toLocaleLowerCase().includes(query))));
  }
  function list() {
    const all = filtered(), visible = all.slice(0,limit);
    el('queue-list').replaceChildren(...visible.map(song=>{
      const row = document.createElement('button'); row.type='button'; row.className='queue-row';
      row.setAttribute('aria-current',String(selected?.id===song.id));
      const title=document.createElement('strong');title.textContent=song.title;
      const file=document.createElement('small');file.textContent=filename(song);
      row.append(title,file,badge(song)); row.addEventListener('click',()=>openSong(song.id).catch(report)); return row;
    }));
    if (!visible.length) el('queue-list').textContent = songs.length ? 'No songs match this filter.' : 'Choose an MP3 folder to get started.';
    el('queue-list-count').textContent = all.length ? 'Showing '+visible.length+' of '+all.length : '';
    el('queue-more').hidden = all.length<=limit;
    totals();
  }
  function releaseAudio() {
    const audio=el('queue-audio'); audio.pause(); audio.removeAttribute('src'); audio.load(); audio.hidden=true;
    if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
  }
  function audioPreview(song) {
    releaseAudio();
    const file=localFiles.get(song.filePath), audio=el('queue-audio');
    el('queue-audio-note').hidden=!!file;
    if(file){objectUrl=URL.createObjectURL(file);audio.src=objectUrl;audio.hidden=false;}
  }
  function fill(song) {
    selected=song;dirty=false;
    el('queue-editor').hidden=!song;el('queue-empty').hidden=!!song;
    el('queue-editor-status').textContent='';
    if (!song) {releaseAudio();return;}
    el('queue-title').value=song.title;el('queue-lyrics').value=song.lyrics;
    el('queue-state').value=song.state;el('queue-file').textContent=song.filePath;
    const mark=el('queue-editor-badge');mark.dataset.state=stateOf(song);mark.textContent=labels[stateOf(song)];
    const link=el('queue-projector');link.hidden=!song.publishedId;
    if(song.publishedId)link.href='song-projector.html?song='+encodeURIComponent(song.publishedId);
    audioPreview(song);
    list();
  }
  function report(error) { status(error.message || String(error)); }
  function editorReport(error) { el('queue-editor-status').textContent=error.message||String(error); }
  async function load() {
    const result=await api();
    songs=result.songs.sort((a,b)=>collator.compare(a.filePath,b.filePath));
    el('queue-auth').hidden=true; el('queue-private').hidden=false;
    if(!el('queue-source').value){
      const locations=[...new Set(songs.map(song=>song.sourceFolder).filter(Boolean))];
      if(locations.length===1)el('queue-source').value=locations[0];
    }
    list();
  }
  function setBusy(value) {
    busy=value;
    for(const id of ['queue-save','queue-ready','queue-next','queue-choose','queue-refresh','queue-title','queue-lyrics','queue-state','queue-source'])el(id).disabled=value;
    el('queue-export').disabled=value||!readySongs().length;
  }
  async function save(state=el('queue-state').value) {
    if(!selected)return;
    if(busy)throw new Error('Please wait for the current save.');
    const selectedId=selected.id;
    setBusy(true);
    try {
      const result=await api('/update',{id:selectedId,revision:selected.revision,title:el('queue-title').value,lyrics:el('queue-lyrics').value,state});
      songs=songs.map(song=>song.id===selectedId?result:song);
      selected=result;dirty=false;el('queue-state').value=result.state;
      const mark=el('queue-editor-badge');mark.dataset.state=stateOf(result);mark.textContent=labels[stateOf(result)];
      el('queue-editor-status').textContent='Saved — '+labels[stateOf(result)]+'.';
      list();
    } finally {setBusy(false);}
  }
  async function openSong(id) {
    if(busy)return;
    if(dirty)await save();
    const next=songs.find(song=>song.id===id);
    if(next)fill(next);
  }
  async function saveAndNext() {
    const rows=filtered(), index=rows.findIndex(song=>song.id===selected?.id);
    const next=rows[index+1];
    await save();
    if(next)fill(songs.find(song=>song.id===next.id));
    else el('queue-editor-status').textContent='Saved. You are at the end of this list.';
  }
  el('queue-editor').addEventListener('submit',e=>{e.preventDefault();save().catch(editorReport);});
  el('queue-ready').addEventListener('click',()=>save('ready').catch(editorReport));
  el('queue-next').addEventListener('click',()=>saveAndNext().catch(editorReport));
  for(const id of ['queue-title','queue-lyrics','queue-state'])el(id).addEventListener('input',()=>{dirty=true;el('queue-editor-status').textContent='Unsaved changes';});
  el('queue-filter').addEventListener('change',()=>{limit=250;list();});
  el('queue-search').addEventListener('input',()=>{limit=250;list();});
  el('queue-more').addEventListener('click',()=>{limit+=250;list();});
  el('queue-refresh').addEventListener('click',async()=>{
    try{if(dirty)await save();await load();if(selected)fill(songs.find(song=>song.id===selected.id));status('Song list refreshed.');}catch(error){report(error);}
  });
  el('queue-choose').addEventListener('click',()=>el('queue-folder').click());
  el('queue-folder').addEventListener('change',async()=>{
    const files=[...el('queue-folder').files].filter(file=>/\.mp3$/i.test(file.name));
    el('queue-folder').value='';
    if(!files.length){status('No MP3 recordings were found in that folder.');return;}
    try {
      if(dirty)await save();
      setBusy(true);status('Reading '+files.length+' recording names…');
      const sourceFolder=el('queue-source').value.trim();
      let added=0;
      for(let i=0;i<files.length;i+=300){
        const chunk=files.slice(i,i+300).map(file=>({filePath:file.webkitRelativePath||file.name,size:file.size,modified:file.lastModified}));
        const result=await api('/import',{files:chunk,sourceFolder}); added+=result.added;
      }
      for(const file of files)localFiles.set(file.webkitRelativePath,file);
      await load();
      const item=selected?songs.find(song=>song.id===selected.id):songs.find(song=>stateOf(song)==='missing')||songs[0];
      fill(item);
      status('Found '+files.length+' MP3s. Added '+added+' new recordings. Existing lyrics were kept.');
    }catch(error){report(error);}finally{setBusy(false);}
  });
  el('queue-export').addEventListener('click',async()=>{
    try{
      if(dirty)await save();
      const ready=readySongs();
      if(!ready.length)return status('No songs are marked ready.');
      const blob=new Blob([JSON.stringify({schema:1,songs:ready},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download='song-queue-ready.json';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      status('Exported '+ready.length+' ready songs. Nothing has been processed or uploaded.');
    }catch(error){report(error);}
  });
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  if(location.protocol==='file:'){
    el('queue-auth').textContent='Open /admin/songs on the running website or local server to use your private queue.';
  }else load().then(()=>status('Nothing is processed automatically. Prepare lyrics until you are ready.')).catch(error=>{
    if(error.message!=='Please sign in again.')el('queue-auth').textContent=error.message;
  });
})();
