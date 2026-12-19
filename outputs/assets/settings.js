/* Browser-local preferences and entered text; generated PDFs are not stored. */
(() => {
 const embedded=new URLSearchParams(location.search).get('packet')==='1';
 const key='german-worksheets:settings:v1:'+location.pathname+(embedded?':packet':'');
 const fallbackPage=document.currentScript.dataset.settingsFallback;
 const controls=[...document.querySelectorAll('select[id],input[id],textarea[id]')].filter(el=>
  el.tagName==='SELECT'||['number','checkbox','radio','range','color'].includes(el.type)||el.hasAttribute('data-remember')||
  (el.tagName==='TEXTAREA'&&!embedded&&!['encoded','output'].includes(el.id))
 ).filter(el=>!el.id.startsWith('preset-') && !(embedded&&['orientation','verse-mode'].includes(el.id)));
 let saved={};
 try{
  let stored=localStorage.getItem(key);
  if(stored===null&&fallbackPage&&!embedded){
   const fallbackKey='german-worksheets:settings:v1:'+new URL(fallbackPage,location.href).pathname;
   const previous=JSON.parse(localStorage.getItem(fallbackKey)||'{}');
   // Copy preferences for controls on the new page, without copying passage text.
   stored=JSON.stringify(Object.fromEntries(controls.filter(el=>Object.hasOwn(previous??{},el.id)).map(el=>[el.id,previous[el.id]])));
  }
  const value=JSON.parse(stored||'{}');
  if(value&&typeof value==='object'&&!Array.isArray(value))saved=value;
 }catch{}
 if(document.getElementById('font-style') && !document.getElementById('script-font') && saved['script-font']){
  if(saved['font-style']==='script' && ['Hand','Handschrift'].includes(saved['script-font'])) saved['font-style']=saved['script-font'];
  delete saved['script-font'];
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
 }
 function restore(el){
  const value=saved[el.id];if(value===undefined||value===el.dataset.transient)return false;
  if(el.type==='checkbox'||el.type==='radio'){if(typeof value!=='boolean')return false;el.checked=value;return true}
  if(typeof value!=='string')return false;
  if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===value))return false;
  if(el.type==='number'||el.type==='range'){
   const n=Number(value);if(!value.trim()||!Number.isFinite(n)||(el.min!==''&&n<Number(el.min))||(el.max!==''&&n>Number(el.max)))return false;
  }
  el.value=value;return true;
 }
 // Single-letter choices from the former dropdown now use the letter grid.
 if(document.getElementById('alphabet-checklist') && typeof saved['alphabet-letter']==='string' && /^[A-Z]$/.test(saved['alphabet-letter'])){
  for(const el of controls.filter(c=>c.id.startsWith('practice-letter-')))saved[el.id]=el.value===saved['alphabet-letter'];
  saved['alphabet-letter']='custom';
 }
 controls.forEach(restore);
 let restoring=false;
 function save(event){
  const el=event.target;if(restoring||!controls.includes(el)||el.value===el.dataset.transient)return;
  if(el.id==='print-size' && event.type==='input' && !(el.valueAsNumber>=8 && el.valueAsNumber<=96))return;
  if(el.type==='number'&&(!el.value||!el.validity.valid))return;
  saved[el.id]=(el.type==='checkbox'||el.type==='radio')?el.checked:el.value;
  // These controls update one another; retain their resulting state together.
  if(['size','font-size'].includes(el.id)){
   for(const related of controls.filter(c=>['size','font-size'].includes(c.id)))saved[related.id]=related.value;
  }
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
 }
 document.addEventListener('input',save);document.addEventListener('change',save);
 document.addEventListener('DOMContentLoaded',()=>{
  restoring=true;
  try{
   // Some older generators initialize their own defaults. Restore after that,
   // then notify their existing handlers to update previews and visibility.
   const restored=controls.filter(restore);
   for(const el of restored){
    if(el.id==='font-size'&&document.getElementById('size')?.value!=='custom')continue;
    el.dispatchEvent(new Event(el.tagName==='TEXTAREA'?'input':'change',{bubbles:true}));
   }
  }finally{restoring=false}
 },{once:true});
})();
