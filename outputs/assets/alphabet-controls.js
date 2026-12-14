// Build the same letter picker on both pages before settings are restored.
(() => {
 const panel=document.getElementById('alphabet-options');
 const type=document.getElementById('worksheet-type');
 if(type && window.parent!==window && new URLSearchParams(location.search).get('packet')==='1')return;
 if(type)type.add(new Option('Alphabet','alphabet'));
 panel.innerHTML=`<div class="actions mt-0">
<div id="alphabet-letter-option"><label for="alphabet-letter">Letters</label><select id="alphabet-letter"><option value="all">Whole alphabet (A–Z)</option><option value="custom">Choose letters</option></select></div>
<div id="alphabet-case-option"><label for="alphabet-case">Letter case</label><select id="alphabet-case"><option value="upper">Uppercase</option><option value="lower">Lowercase</option><option value="both" selected>Uppercase and lowercase</option></select></div>
</div>
<fieldset id="alphabet-custom-option" hidden>
<legend>Letters to practice</legend>
<div class="letter-tools"><span id="letter-count" role="status"></span><button type="button" id="clear-letters">Clear letters</button></div>
<div id="alphabet-checklist"></div>
</fieldset>`;
 const list=document.getElementById('alphabet-checklist');
 for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
  const label=document.createElement('label');
  const box=document.createElement('input');
  box.type='checkbox';
  box.id='practice-letter-'+letter.toLowerCase();
  box.value=letter;
  label.append(box,' '+letter);
  list.append(label);
 }
})();
