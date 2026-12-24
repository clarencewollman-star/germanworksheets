// A tracing path exists for each of these characters, including the joining forms.
const traceCharacters=new Set(" ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÄÖÜäöüß#$<`+ïØàí|óõøÙçéæèúÛ0123456789.,:;!?-'’‘´()/\"“”„‚…\u00a0");
const handFont=document.getElementById('hand-font');
const copyRows=document.getElementById('copy-rows');
const copyNote=document.getElementById('copy-note');
const isFraktur=()=>handFont.value==='Fraktur';
const copyPractice=()=>isFraktur()&&worksheetType?.value!=='missing';
function usesHandschrift(){return isFraktur()||handFont.value.startsWith('Handschrift')}
// Keep the German spelling through wrapping. The model and the student's
// writing have different ligatures, word endings and joining strokes.
function handwritingConvert(text){
 if(isFraktur())return text.normalize('NFC');
 return usesHandschrift()?convertHandschrift(text):convert(text);
}
function loadWritingFonts(){
 const families=isFraktur()?['Fraktur','Handschrift']:[handFont.value];
 return Promise.all(families.map(family=>document.fonts.load('26px '+family)));
}
handFont.addEventListener('change',()=>{
 if(source)encoded.value=handwritingConvert(source.value);
 syncFontOptions();
 printButton.disabled=true;
 loadWritingFonts().then(render);
});

const source=document.getElementById('source'),encoded=document.getElementById('encoded'),size=document.getElementById('size'),pages=document.getElementById('pages'),status=document.getElementById('status'),warning=document.getElementById('warning'),printButton=document.getElementById('print');
const fontSize=document.getElementById('font-size');
const worksheetType=document.getElementById('worksheet-type');
const alphabetCase=document.getElementById('alphabet-case');
const alphabetLetter=document.getElementById('alphabet-letter');
const alphabetChecklist=document.getElementById('alphabet-custom-option');
const alphabetChoices=alphabetChecklist?[...alphabetChecklist.querySelectorAll('input[type="checkbox"]')]:[];
function alphabetPractice(){return !worksheetType||worksheetType.value==='alphabet'}
// Present short lists as visible choices while keeping the stored select value.
function showModes(select){
 const group=document.createElement('div');
 group.className='practice-modes';
 group.setAttribute('role','group');
 const label=select.labels[0];
 group.setAttribute('aria-label',label.textContent);
 const buttons=[...select.options].map(option=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=option.textContent;
  button.value=option.value;
  button.addEventListener('click',()=>{
   if(select.value===button.value)return;
   select.value=button.value;
   select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  group.append(button);
  return button;
 });
 const sync=()=>buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.value===select.value)));
 select.addEventListener('change',sync);
 select.hidden=true;
 label.hidden=select!==alphabetLetter;
 select.after(group);
 sync();
 return group;
}
const worksheetModes=worksheetType&&showModes(worksheetType);
if(alphabetLetter)showModes(alphabetLetter);
function practiceLetters(){
 return alphabetChoices.filter(choice=>alphabetLetter.value==='all'||choice.checked).map(choice=>choice.value);
}
const includeOriginal=document.getElementById('include-original');
const originalFont=document.getElementById('original-font');
const originalPassageEncoders={Hand:convert,Handschrift:convertHandschrift,HandschriftTrace:convertHandschrift,HandschriftTraceDashed:convertHandschrift,Fraktur:convertFraktur};
function includesOriginalPassage(){return worksheetType?.value==='missing'&&includeOriginal.checked}
function originalPassageFont(){return originalFont.value==='worksheet'?handFont.value:originalFont.value}
const orientation=document.getElementById('orientation');
const printLayout=document.getElementById('print-layout');
const bookletPaper=document.getElementById('booklet-paper');
const bookletCover=document.getElementById('booklet-cover');
const bookletNumbers=document.getElementById('booklet-numbers');
const bookletTitle=document.getElementById('booklet-title');
const bookletName=document.getElementById('booklet-name');
const packetView=new URLSearchParams(location.search).get('packet')==='1';
function foldedBooklet(){return !packetView&&printLayout?.value==='booklet'}
if(printLayout){
 document.getElementById('print-layout-option').hidden=packetView;
 for(const field of [printLayout,bookletPaper,bookletCover,bookletNumbers])field.addEventListener('change',render);
 for(const field of [bookletTitle,bookletName])field.addEventListener('input',render);
}
try{const savedLayout=localStorage.getItem('handwriting-page-layout');if(['portrait','landscape'].includes(savedLayout))orientation.value=savedLayout}catch{}
function pageDimensions(){
 if(foldedBooklet())return bookletPaper.value==='letter'?{w:396,h:612}:{w:612,h:792};
 return orientation.value==='portrait'?{w:612,h:792}:{w:792,h:612};
}
function applyPageLayout(){
 const {w,h}=pageDimensions(),folded=foldedBooklet();
 if(printLayout){
  orientation.parentElement.hidden=folded;
  document.getElementById('booklet-options').hidden=!folded;
  document.getElementById('booklet-print').hidden=!folded;
  document.getElementById('booklet-details').hidden=!bookletCover.checked;
  document.getElementById('booklet-size').textContent='Folded size · '+(w===396?'5½ × 8½':'8½ × 11')+' in';
  document.getElementById('booklet-stock').textContent=bookletPaper.value==='letter'?'Letter':'Tabloid';
 }
 pages.classList.toggle('folded',folded);
 const sheetWidth=folded?2*w:w;
 const dimensions=sheetWidth/72+'in '+h/72+'in';
 document.getElementById('page-layout').textContent='@page{size:'+dimensions+';margin:0}@media print{.page,.page svg{width:'+sheetWidth/72+'in;height:'+h/72+'in}}';
}
orientation.addEventListener('change',()=>{try{localStorage.setItem('handwriting-page-layout',orientation.value)}catch{}render()});
const traceShade=document.getElementById('trace-shade');
try{const savedShade=localStorage.getItem('handwriting-trace-shade');if(['#dedede','#b8b8b8','#909090','#606060','#202020'].includes(savedShade))traceShade.value=savedShade}catch{}
traceShade.addEventListener('change',()=>{try{localStorage.setItem('handwriting-trace-shade',traceShade.value)}catch{}render()});
const repeatCount=document.getElementById('repeat-count'),blankGuides=document.getElementById('blank-guides');
function writingRows(){return Number((copyPractice()?copyRows:blankGuides).value)}
function syncFontOptions(){
 copyRows.parentElement.hidden=!copyPractice();
 blankGuides.parentElement.hidden=copyPractice();
 traceShade.parentElement.hidden=isFraktur();
 copyNote.hidden=!isFraktur();
 copyNote.textContent=copyPractice()?'Read the Fraktur model and copy it in Handschrift on the lines below.':'Fill in the missing words in Handschrift on the red lines.';
 if(worksheetType){
  const label=isFraktur()?'Copy all words':'Trace all words';
  worksheetType.querySelector('[value="trace"]').textContent=label;
  worksheetModes.querySelector('[value="trace"]').textContent=label;
  document.getElementById('handwriting-codes').hidden=worksheetType.value!=='trace'||isFraktur();
 }
}
const presetDefaults={small:30,medium:40,large:50};
const presets={...presetDefaults};
const presetStorageKey='handwriting-size-presets:v2';
try {
 const stored=localStorage.getItem(presetStorageKey);
 const saved=JSON.parse(stored ?? localStorage.getItem('handwriting-size-presets') ?? '{}');
 const oldDefaults={small:20,medium:26,large:34};
 for(const key of Object.keys(presets)){
  const value=saved?.[key];
  // Older browsers saved all three values even when only one had been edited.
  if(stored===null && value===oldDefaults[key])continue;
  if(Number.isInteger(value) && value>=16 && value<=120)presets[key]=value;
 }
}catch{}
function refreshPresets(){
 for(const [key,value] of Object.entries(presets)){
  document.getElementById('preset-'+key).value=value;
  size.querySelector('option[value="'+key+'"]').textContent=key[0].toUpperCase()+key.slice(1)+' · '+value+' pt';
 }
}
refreshPresets();
if(size.value!=='custom')fontSize.value=presets[size.value];
const presetStatus=document.getElementById('preset-status');
for(const key of Object.keys(presets)){
 document.getElementById('preset-'+key).addEventListener('change',event=>{
  presets[key]=Math.max(16,Math.min(120,Math.round(Number(event.target.value)||presetDefaults[key])));
  refreshPresets();
  try {
   const overrides=Object.entries(presets).filter(([name,value])=>value!==presetDefaults[name]);
   localStorage.setItem(presetStorageKey,JSON.stringify(Object.fromEntries(overrides)));
   presetStatus.textContent='Sizes saved.';
  }catch{
   presetStatus.textContent='Sizes updated for this session; browser storage is unavailable.';
  }
  if(size.value===key){fontSize.value=presets[key];render()}
 });
}
const widths={"\u0000": 0, "\r": 500, " ": 504, "!": 507, "\"": 591, "#": 154, "$": 200, "%": 838, "&": 733, "'": 292, "(": 723, ")": 557, "*": 605, "+": 421, ",": 374, "-": 524, ".": 220, "/": 731, "0": 510, "1": 436, "2": 519, "3": 485, "4": 548, "5": 519, "6": 494, "7": 476, "8": 529, "9": 488, ":": 312, ";": 397, "<": 939, "=": 1059, ">": 688, "?": 658, "@": 685, "A": 836, "B": 796, "C": 734, "D": 746, "E": 615, "F": 630, "G": 692, "H": 338, "I": 662, "J": 672, "K": 771, "L": 711, "M": 1305, "N": 910, "O": 550, "P": 701, "Q": 722, "R": 910, "S": 597, "T": 656, "U": 966, "V": 991, "W": 1359, "X": 819, "Y": 1030, "Z": 591, "[": 647, "\\": 788, "]": 598, "^": 750, "_": 863, "`": 488, "a": 572, "b": 477, "c": 291, "d": 439, "e": 465, "f": 341, "g": 603, "h": 332, "i": 296, "j": 301, "k": 550, "l": 392, "m": 764, "n": 526, "o": 445, "p": 493, "q": 573, "r": 520, "s": 408, "t": 487, "u": 526, "v": 653, "w": 833, "x": 515, "y": 655, "z": 483, "{": 691, "|": 630, "}": 833, "~": 836, "\u00a0": 630, "\u00a4": 770, "\u00a7": 637, "\u00a9": 850, "\u00aa": 783, "\u00ab": 796, "\u00ae": 808, "\u00b0": 1083, "\u00b2": 591, "\u00b4": 796, "\u00b5": 983, "\u00b6": 883, "\u00bb": 744, "\u00bc": 861, "\u00bd": 874, "\u00be": 859, "\u00c4": 836, "\u00d4": 446, "\u00d5": 704, "\u00d6": 550, "\u00d8": 520, "\u00d9": 597, "\u00db": 532, "\u00dc": 989, "\u00dd": 372, "\u00df": 705, "\u00e0": 683, "\u00e1": 477, "\u00e4": 574, "\u00e6": 963, "\u00e7": 557, "\u00e8": 1359, "\u00e9": 731, "\u00ea": 515, "\u00ed": 700, "\u00ef": 397, "\u00f3": 646, "\u00f5": 550, "\u00f6": 446, "\u00f8": 550, "\u00fa": 446, "\u00fc": 526, "\u2014": 1025, "\u2018": 655, "\u2019": 296, "\u201a": 374, "\u201c": 591, "\u201d": 591, "\u201e": 627, "\u2020": 780, "\u2022": 244, "\u2026": 814, "\u2030": 1076, "\u20ac": 684}, supported=new Set(Object.keys(widths));
// Manual conventions inferred from the user's examples; editable for word-specific choices.
function width(text,pt){return [...text].reduce((sum,ch)=>sum+((usesHandschrift()?handschriftWidths:widths)[ch]??600),0)*pt/1000}
function writingArea(){
 const {w,h}=pageDimensions();
 return GermanPDF.worksheetArea(w,h,{folded:foldedBooklet()});
}
// Keep the ink clear of both the punch margin and the slant guide.
function writingStart(pt){
 const guideEnd=usesHandschrift()?28+pt*(.214*.72+.08+.981*.62):32+pt*.597;
 return Math.max(writingArea().left,guideEnd);
}
const passageMeasure=document.createElement('canvas').getContext('2d');
passageMeasure.fontKerning='none';
// Fraktur lowercase is much taller than Handschrift at equal point sizes.
// Scale only the printed example. The student's guides and answers stay full size.
const modelSize=pt=>pt*.6;
function scriptBox(text,pt){
 passageMeasure.font=pt+'px '+(isFraktur()?'Handschrift':handFont.value);
 const box=GermanPDF.textBox(passageMeasure,text);
 return {inset:box.inset,width:Math.max(box.width,box.inset+width(text,pt))};
}
function frakturBox(text,pt){
 passageMeasure.font=modelSize(pt)+'px Fraktur';
 return GermanPDF.textBox(passageMeasure,convertFraktur(text));
}
function writingBox(text,pt){
 if(!isFraktur())return scriptBox(text,pt);
 const handwriting=scriptBox(convertHandschrift(text),pt);
 const model=frakturBox(text,pt);
 return {inset:model.inset,width:Math.max(model.width,handwriting.width*1.2)};
}
const referencePattern=/^(?:[1-4]\.?\s*)?[\p{L}\p{M}][\p{L}\p{M} .-]*\s+\d+:\d+(?:[-–]\d+)?(?:,\s*\d+(?:[-–]\d+)?)*$/u;
// A single pasted line break is a space in booklets. Preserve blank lines and
// use the original spelling to identify references even with handwriting codes.
function flowPassage(text,plain=text){
 if(!foldedBooklet()||!text.includes('\n'))return text;
 const lines=text.split(/\r?\n/);
 const original=plain.split(/\r?\n/);
 const paragraphs=[];
 let join=false;
 for(const [i,line] of lines.entries()){
  const prose=line.trim()!==''&&!referencePattern.test((original[i]??line).trim());
  if(join&&prose)paragraphs[paragraphs.length-1]+=' '+line;
  else paragraphs.push(line);
  join=prose;
 }
 return paragraphs.join('\n');
}
function wrapToWidth(text,limit,measure){
 const lines=[];
 for(const paragraph of text.split('\n')){
  let line='';
  for(const word of paragraph.split(/\s+/).filter(Boolean)){
   const joined=line?line+' '+word:word;
   if(measure(joined)<=limit){
    line=joined;
    continue;
   }
   if(line)lines.push(line);
   // A break inside a handwriting code can leave a letter or punctuation on its own.
   if(measure(word)>limit)return null;
   line=word;
  }
  lines.push(line);
 }
 return lines;
}
function wrap(text,pt){
 return wrapToWidth(flowPassage(text,source?.value),writingArea().right-writingStart(pt),line=>writingBox(line,pt).width);
}
function worksheetRows(lines,repeats,blanks){
 const rows=[];
 for(let n=0;n<repeats;n++){
  for(const line of lines){
   rows.push({text:line,guide:!!line});
   if(line)for(let b=0;b<blanks;b++)rows.push({text:'',guide:true});
  }
 }
 return rows;
}

function alphabetPracticeRows(pt,blanks){
 const letters=practiceLetters();
 const availableWidth=writingArea().right-writingStart(pt);
 const spaceWidth=width(' ',pt)*(isFraktur()?1.2:1);
 const rows=[];
 for(const letter of letters){
  const forms=alphabetCase.value==='both'?[letter,letter.toLowerCase()]:
   [alphabetCase.value==='lower'?letter.toLowerCase():letter];
  const model=forms.map(handwritingConvert).join(' ');
  const modelWidth=isFraktur()?writingBox(model,pt).width:width(model,pt);
  if(isFraktur()&&modelWidth>availableWidth)return {tooWide:model};
  let copies=Math.max(1,Math.floor((availableWidth+spaceWidth)/(modelWidth+spaceWidth)));
  while(copies>1 && writingBox(Array(copies).fill(model).join(' '),pt).width>availableWidth)copies--;
  rows.push({text:Array(copies).fill(model).join(' '),guide:true,model,copies});
  for(let blank=0;blank<blanks;blank++)rows.push({text:'',guide:true});
 }
 if(alphabetLetter.value==='all'&&!foldedBooklet()&&!copyPractice())rows.length-=blanks;
 return rows;
}

function missingWordRows(passage,pt){
 const paragraphs=flowPassage(passage.normalize('NFC').trim()).split(/\r?\n/);
 const lastLine=paragraphs.at(-1);
 const reference=referencePattern.test(lastLine.trim())?paragraphs.pop().trim():'';
 const wordParts=/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*|[^\p{L}\p{M}]+/gu;
 const limit=writingArea().right-writingStart(pt),space=width(' ',pt);
 const rows=[];
 let wordNumber=0;
 for(const paragraph of paragraphs){
  let parts=[],used=0;
  for(const token of paragraph.split(/\s+/).filter(Boolean)){
   // Wrap a whole token so quotation marks and other punctuation stay with its word.
   const tokenParts=token.match(wordParts).map(part=>{
    const text=handwritingConvert(part);
    if(/^\p{L}/u.test(part)&&++wordNumber%2===0){
     const {width:advance}=scriptBox(isFraktur()?convertHandschrift(text):text,pt);
     return {advance:Math.max(pt*1.8,advance*1.25)};
    }
    // Keep the punctuation against the printed word. Only the red blanks
    // need the extra room for the student's handwriting.
    const {width:advance,inset}=isFraktur()?frakturBox(text,pt):scriptBox(text,pt);
    return {advance,text,inset};
   });
   const tokenWidth=tokenParts.reduce((sum,part)=>sum+part.advance,0);
   if(tokenWidth>limit)return {tooWide:token};
   if(parts.length&&used+space+tokenWidth>limit){
    rows.push(parts);
    parts=[];
    used=0;
   }
   if(parts.length)used+=space;
   for(const part of tokenParts){
    parts.push({...part,x:used+(part.inset||0)});
    used+=part.advance;
   }
  }
  rows.push(parts);
 }
 if(wordNumber<2)return {error:'Add at least two words to make a missing-word worksheet.'};
 const referenceLines=reference?wrap(handwritingConvert(reference),pt):[];
 if(!referenceLines)return {tooWide:reference};
 return {rows,referenceLines};
}

function preparePassage(text,pt,omitWords){
 if(alphabetPractice())return alphabetPracticeRows(pt,writingRows());
 if(omitWords){
  const exercise=missingWordRows(source.value,pt);
  if(exercise.error||exercise.tooWide)return exercise;
  if(includesOriginalPassage()){
   exercise.original=originalPassageLines(source.value,pt);
   if(!exercise.original.lines)return {tooWide:'The original passage'};
  }
  return exercise;
 }
 const lines=wrap(text,pt);
 if(lines)return {lines};
 const limit=writingArea().right-writingStart(pt);
 const words=text.match(/\S+/g);
 const index=words.findIndex(word=>writingBox(word,pt).width>limit);
 const plain=source.value.match(/\S+/g)?.[index];
 return {tooWide:plain&&handwritingConvert(plain)===words[index]?plain:'A word'};
}

const fitSize=document.getElementById('fit-size');
fitSize?.addEventListener('click',()=>{
 fontSize.value=fitSize.value;
 document.getElementById('custom-size').hidden=false;
 fontSize.dispatchEvent(new Event('change',{bubbles:true}));
 fontSize.focus();
});
function showFitError(word,text,pt,omitWords){
 size.setAttribute('aria-invalid','true');
 size.setAttribute('aria-describedby','warning');
 // Check the entire exercise, including the wider spaces used for missing words.
 let low=16,high=pt-1;
 while(low<=high){
  const mid=Math.floor((low+high)/2);
  const trial=preparePassage(text,mid,omitWords);
  if(trial.tooWide||trial.error)high=mid-1;
  else low=mid+1;
 }
 const subject=word==='A word'||word==='The original passage'?word:'“'+word+'”';
 const message=subject+' won’t fit at '+pt+' pt.';
 if(high>=16){
  warning.textContent=message+' Use a smaller size to keep words together.';
  fitSize.value=high;
  fitSize.textContent='Use '+high+' pt';
  fitSize.hidden=false;
 }else{
  warning.textContent=message+' Shorten the text or choose a wider page.';
 }
}

const ns='http://www.w3.org/2000/svg';
function node(tag,attrs,text){const e=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e}

function worksheetPage(pageWidth,pageHeight,label,studentFields=true){
 const page=document.createElement('div');
 page.className='page';
 const svg=node('svg',{viewBox:'0 0 '+pageWidth+' '+pageHeight,role:'img','aria-label':label+' page '+(pages.children.length+1)});
 svg.append(node('rect',{width:pageWidth,height:pageHeight,fill:'white'}));
 if(studentFields&&!foldedBooklet()){
  const {left,right,top}=writingArea();
  const y=top+12;
  svg.append(node('text',{x:left,y,'font-family':'Arial,sans-serif','font-size':10,fill:'#555'},'Name: __________________________'));
  svg.append(node('text',{x:right-1,y,'text-anchor':'end','font-family':'Arial,sans-serif','font-size':10,fill:'#555'},'Datum: __________________'));
 }
 page.append(svg);
 pages.append(page);
 return svg;
}

function nameLine(svg,x,y,end,label){
 svg.append(node('text',{x,y,'font-family':'Arial','font-size':10,fill:'#555'},label),
  node('line',{x1:x+34,x2:end,y1:y+1,y2:y+1,stroke:'#777','stroke-width':.6}));
}

function drawBookletCover(svg,w,h){
 const ink='#203952',gold='#b08848';
 function centered(text,y,pt,family){
  svg.append(node('text',{x:w/2,y,'text-anchor':'middle','font-size':pt,'font-family':family,fill:ink},text));
 }
 function rule(y){
  svg.append(node('line',{x1:w*.16,x2:w*.84,y1:y,y2:y,stroke:gold,'stroke-width':1}));
 }
 const title=bookletTitle.value.trim()||'Mein Schreibheft';
 const serif='Georgia,serif';
 let size=w/12,lines;
 while(size>0){
  passageMeasure.font=size+'px '+serif;
  lines=wrapToWidth(title,w*.8,line=>GermanPDF.textBox(passageMeasure,line).width);
  if(lines&&lines.length<=3)break;
  size-=1;
 }
 rule(h*.18);
 lines.forEach((line,i)=>centered(line,h*.33+(i-(lines.length-1)/2)*size*1.16,size,serif));
 const pt=w*.115,baseline=h*.56;
 drawWritingGuides(svg,w,baseline,pt);
 centered(isFraktur()?convertFraktur('Aa Bb Cc'):handwritingConvert('Aa Bb Cc'),baseline,isFraktur()?modelSize(pt):pt,handFont.value);
 const name=bookletName.value.trim();
 if(name){
  passageMeasure.font='20px Arial';
  centered(name,h*.78,Math.min(20,20*w*.74/GermanPDF.textBox(passageMeasure,name).width),'Arial');
 }else nameLine(svg,w*.18,h*.78,w*.82,'Name');
 rule(h*.84);
}

function finishBooklet(w,h){
 const content=[...pages.children];
 if(bookletNumbers.checked)content.forEach((page,index)=>{
  page.firstChild.append(node('text',{x:w/2,y:h-19,'font-family':'Arial','font-size':10,'text-anchor':'middle',fill:'#555'},index+1));
 });
 function blank(){
  const svg=worksheetPage(w,h,'Blank',false);
  svg.parentElement.classList.add('blank');
 }
 if(bookletCover.checked){
  const cover=worksheetPage(w,h,'Cover',false);
  drawBookletCover(cover,w,h);
  blank();
  pages.prepend(cover.parentElement,pages.lastElementChild);
  blank(); // Keep the back cover blank too.
 }
 while(pages.childElementCount%4)blank();
 const count=pages.childElementCount,sheets=count/4;
 for(const [i,page] of [...pages.children].entries()){
  const svg=page.firstChild;
  svg.setAttribute('aria-label',svg.getAttribute('aria-label').replace(/page \d+$/,'page '+(i+1)));
 }
 status.textContent=count+' booklet pages · '+sheets+' '+(bookletPaper.value==='letter'?'Letter':'Tabloid')+' sheet'+(sheets===1?'':'s');
}

// Compose the two halves in points so PDF and browser printing use identical
// sheet order and never shrink the chosen handwriting size.
function bookletSpreads(w,h){
 return GermanPDF.bookletSides([...pages.querySelectorAll('svg')]).map(([left,right])=>{
  const spread=node('svg',{viewBox:'0 0 '+(2*w)+' '+h});
  for(const half of [left,right]){
   for(const item of half.children){
    const copy=item.cloneNode(true);
    if(half===right){
     for(const key of copy.tagName==='line'?['x1','x2']:['x']){
      copy.setAttribute(key,Number(copy.getAttribute(key))+w);
     }
    }
    spread.append(copy);
   }
  }
  return spread;
 });
}
window.addEventListener('beforeprint',()=>{
 if(!foldedBooklet()||document.getElementById('booklet-sheets'))return;
 const {w,h}=pageDimensions();
 const sheets=document.createElement('div');
 sheets.id='booklet-sheets';
 for(const svg of bookletSpreads(w,h)){
  const side=document.createElement('div');
  side.className='page';
  side.append(svg);
  sheets.append(side);
 }
 pages.after(sheets);
});
window.addEventListener('afterprint',()=>document.getElementById('booklet-sheets')?.remove());

function drawWritingGuides(svg,pageWidth,baseline,pt){
 const isHandschrift=usesHandschrift();
 const blue='#a4e9f8',red='#ff9297',left=24,right=pageWidth-24;
 const top=baseline-pt*(isHandschrift?.6:.8),bottom=baseline+pt*(isHandschrift?.381:.466),mid=baseline-pt*(isHandschrift?.214:.31);
 for(const [y,color,dash] of [[top,blue,false],[mid,blue,true],[baseline,red,false],[bottom,blue,false]]){
  const attrs={x1:left,x2:right,y1:y,y2:y,stroke:color,'stroke-width':.5};
  if(dash)attrs['stroke-dasharray']='3.5 3.5';
  svg.append(node('line',attrs));
 }
 // HANDSHFT's t/l downstrokes rise about 1 unit for 0.62 units across (~58 degrees).
 const marker=isHandschrift?(baseline-mid)*.72:pt*.22;
 const markerY=isHandschrift?mid+((baseline-mid)-marker)/2:baseline-pt*.265;
 const slantStart=isHandschrift?left+marker+pt*.08:left+pt*.28;
 const slantEnd=isHandschrift?slantStart+(bottom-top)*.62:left+pt*.597;
 svg.append(node('line',{x1:slantStart,y1:bottom,x2:slantEnd,y2:top,stroke:blue,'stroke-width':.5}));
 for(const x of [left,right-marker])svg.append(node('rect',{x,y:markerY,width:marker,height:marker,fill:blue}));
}

function drawWorksheetText(svg,text,x,y,pt,fill,family=handFont.value||'Hand'){
 svg.append(node('text',{x,y,'font-family':family,'font-size':pt,fill,'font-kerning':'none','font-variant-ligatures':'none'},text));
}

function drawModel(svg,text,x,baseline,pt){
 if(isFraktur())drawWorksheetText(svg,convertFraktur(text),x,baseline,modelSize(pt),'#202020');
 else drawWorksheetText(svg,text,x,baseline,pt,traceShade.value);
}

function drawCopyRow(svg,row,baseline,pt){
 const left=writingStart(pt);
 if(!row.model){
  drawModel(svg,row.text,left+writingBox(row.text,pt).inset,baseline,pt);
  return;
 }
 // Space the alphabet examples over the writing line, keeping each case
 // pair together even when the printed letters are particularly narrow.
 const slot=(writingArea().right-left)/row.copies;
 const {inset}=frakturBox(row.model,pt);
 const cue=measureFrakturCapitalCue(passageMeasure,row.model,modelSize(pt));
 for(let j=0;j<row.copies;j++){
  const x=left+j*slot+inset;
  drawModel(svg,row.model,x,baseline,pt);
  if(cue){
   const right=x+passageMeasure.measureText(row.model).actualBoundingBoxRight;
   drawWorksheetText(svg,cue.text,right+cue.gap,baseline-pt*.04,modelSize(pt)*.36,'#202020');
  }
 }
}

function writingLayout(pt){
 const isHandschrift=usesHandschrift();
 const area=writingArea();
 const booklet=foldedBooklet();
 // Leave clearance for letters that rise slightly above the top guide.
 const firstBaseline=area.top+(booklet?5:30)+pt*(isFraktur()?.73:isHandschrift?.6:.8);
 const lastBaseline=area.bottom-pt*.55;
 const pitch=pt*(isHandschrift?1.25:1.6);
 // Preserve a practice row when it fits by trimming only the gap between guides.
 const span=lastBaseline-firstBaseline;
 const capacity=Math.floor(span/(pitch*.97))+1;
 // Use complete example/practice groups, sharing leftover space between rows.
 const groupSize=booklet||isFraktur()?1+writingRows():1;
 const perPage=capacity-capacity%groupSize;
 const step=Math.min(booklet?pitch*1.2:pitch,span/(perPage-1));
 const inset=booklet?(span-step*(perPage-1))/2:0;
 return {firstBaseline:firstBaseline+inset,lastBaseline:lastBaseline-inset,step,perPage,groupSize};
}

function renderTracing(lines,pt,pageWidth,pageHeight,label='Tracing worksheet',fillPage=false){
 const {firstBaseline,step,perPage,groupSize}=writingLayout(pt);
 if(fillPage){
  if(lines.length<perPage)lines=Array.from({length:perPage},(_,index)=>lines[index%lines.length]);
  else if(!foldedBooklet()&&!copyPractice())while(!lines.at(-1).text)lines.pop();
 }
 let offset=0;
 while(offset<lines.length){
  // A page break already separates paragraphs, even on a one-example page.
  if((foldedBooklet()||copyPractice())&&!lines[offset].guide){offset++;continue}
  const svg=worksheetPage(pageWidth,pageHeight,label);
  for(let i=0;i<perPage;i++){
   if(copyPractice()&&offset>=lines.length)break;
   const row=lines[offset]||{text:'',guide:true};
   // Empty paragraphs can leave fewer than a full group of rows on this page.
   if(row.text&&i+groupSize>perPage)break;
   // Don't leave a Bible reference on its own when two groups fit.
   if(copyPractice()&&i>0&&i+2*groupSize>perPage&&row.text&&
      referencePattern.test(lines[offset+groupSize]?.text||''))break;
   offset++;
   if(!row.guide)continue;
   const baseline=firstBaseline+i*step;
   if(copyPractice()&&row.text){
    // Tie each model visually to the first writing row beneath it.
    drawCopyRow(svg,row,baseline+step-pt*.98,pt);
    continue;
   }
   drawWritingGuides(svg,pageWidth,baseline,pt);
   if(row.text)drawModel(svg,row.text,writingStart(pt)+writingBox(row.text,pt).inset,baseline,pt);
  }
 }
}

function originalPassageLines(text,pt){
 const selectedFont=originalPassageFont();
 const family=selectedFont==='Arial'?'Arial, sans-serif':selectedFont;
 const area=writingArea();
 const modelSize=Math.min(pt,22);
 const paragraph=flowPassage(text.normalize('NFC').trim());
 const content=originalPassageEncoders[selectedFont]?.(paragraph)??paragraph;
 passageMeasure.font=modelSize+'px '+family;
 passageMeasure.fontKerning='none';
 const lines=wrapToWidth(content,area.width,line=>GermanPDF.textBox(passageMeasure,line).width);
 return {lines,modelSize,family};
}
function renderOriginalPassage({lines,modelSize,family},pageWidth,pageHeight){
 const area=writingArea(),firstBaseline=area.top+modelSize;
 passageMeasure.font=modelSize+'px '+family;
 const originalPage=()=>worksheetPage(pageWidth,pageHeight,'Original passage',false);
 let svg=originalPage(),y=firstBaseline;
 for(const line of lines){
  if(line){
   const metrics=passageMeasure.measureText(line);
   const topBaseline=Math.max(firstBaseline,area.top+metrics.actualBoundingBoxAscent);
   y=Math.max(y,topBaseline);
   if(y+Math.max(modelSize*.55,metrics.actualBoundingBoxDescent)>area.bottom){
    svg=originalPage();
    y=topBaseline;
   }
   const x=area.left+Math.max(0,metrics.actualBoundingBoxLeft);
   drawWorksheetText(svg,line,x,y,modelSize,'#202020',family);
  }
  y+=modelSize*1.45;
 }
}

function renderMissingWords(exercise,pt,repeats,blanks,pageWidth,pageHeight){
 const {firstBaseline,lastBaseline,step,groupSize}=writingLayout(pt);
 const x=writingStart(pt);
 const referenceLines=exercise.referenceLines;
 const newPage=()=>worksheetPage(pageWidth,pageHeight,'Missing-word worksheet');
 let svg=newPage(),baseline=firstBaseline;
 function ensureRow(count=1){
  if(baseline+(count-1)*step<=lastBaseline+1e-9)return;
  svg=newPage();
  baseline=firstBaseline;
 }
 for(let repeat=0;repeat<repeats;repeat++){
  for(const parts of exercise.rows){
   if(!parts.length){
    baseline+=step;
    continue;
   }
   ensureRow(groupSize);
   drawWritingGuides(svg,pageWidth,baseline,pt);
   for(const part of parts){
    const start=x+part.x;
    if(part.text!==undefined)drawModel(svg,part.text,start,baseline,pt);
    else svg.append(node('line',{class:'missing-word-line',x1:start,x2:start+part.advance,y1:baseline,y2:baseline,stroke:'#b63238','stroke-width':1.35}));
   }
   baseline+=step;
   for(let blank=0;blank<blanks;blank++){
    ensureRow();
    drawWritingGuides(svg,pageWidth,baseline,pt);
    baseline+=step;
   }
  }
  for(const line of referenceLines){
   ensureRow();
   drawWritingGuides(svg,pageWidth,baseline,pt);
   drawModel(svg,line,x+writingBox(line,pt).inset,baseline,pt);
   baseline+=step;
  }
 }
}

function render(){
 applyPageLayout();
 const {w:pageWidth,h:pageHeight}=pageDimensions();
 const pt=Math.max(16,Math.min(120,Number(fontSize.value)||presets.medium));
 const omitWords=worksheetType?.value==='missing';
 const blanks=writingRows();
 const practiceRows=alphabetPractice()?alphabetPracticeRows(pt,blanks):null;
 const text=practiceRows?.tooWide||(practiceRows?practiceRows.map(row=>row.text).join('\n'):
  (omitWords||isFraktur()?handwritingConvert(source.value):encoded.value));
 const alphabet=handFont.value.startsWith('HandschriftTrace')?traceCharacters:
  usesHandschrift()?new Set(Object.keys(handschriftWidths)):supported;
 const checkText=isFraktur()?convertHandschrift(text):text;
 const missing=[...new Set([...checkText].filter(ch=>!alphabet.has(ch)&&!['\n','\r','\t'].includes(ch)))];
 if(fitSize)fitSize.hidden=true;
 size.removeAttribute('aria-invalid');
 size.removeAttribute('aria-describedby');
 warning.textContent='';
 status.textContent='';
 pages.replaceChildren();
 printButton.disabled=true;
 if(practiceRows?.tooWide){
  if(fitSize)showFitError(practiceRows.tooWide,text,pt,false);
  else warning.textContent='Choose a smaller size to keep the letters together.';
  return;
 }
 if(missing.length){
  warning.textContent='Replace these characters before printing. This font cannot show '+missing.join(' ');
  return;
 }
 if(!text.trim()){
  if(practiceRows)status.textContent='Choose at least one letter to create a worksheet.';
  else warning.textContent='Add text to create a worksheet.';
  return;
 }
 const repeats=Math.max(1,Math.min(100,Math.round(Number(repeatCount?.value)||1)));
 if(practiceRows){
  renderTracing(practiceRows,pt,pageWidth,pageHeight,'Alphabet practice',alphabetLetter.value!=='all');
 }else{
  const exercise=preparePassage(text,pt,omitWords);
  if(exercise.tooWide){
   showFitError(exercise.tooWide,text,pt,omitWords);
   return;
  }
  if(exercise.error){
   warning.textContent=exercise.error;
   return;
  }
  if(exercise.original)renderOriginalPassage(exercise.original,pageWidth,pageHeight);
  if(omitWords)renderMissingWords(exercise,pt,repeats,blanks,pageWidth,pageHeight);
  else renderTracing(worksheetRows(exercise.lines,repeats,blanks),pt,pageWidth,pageHeight,copyPractice()?'Fraktur copywork':'Tracing worksheet');
 }
 if(foldedBooklet())finishBooklet(pageWidth,pageHeight);
 else status.textContent=pages.children.length+' '+orientation.value+' page'+(pages.children.length===1?'':'s');
 printButton.disabled=false;
}

function syncWorksheetType(){
 const letters=alphabetPractice();
 const omitWords=worksheetType.value==='missing';
 document.getElementById('alphabet-options').hidden=!letters;
 // Packet Builder supplies the passage and has no letter picker.
 document.getElementById('worksheet-text').hidden=letters||!alphabetLetter;
 document.getElementById('repeat-option').hidden=letters;
 document.getElementById('original-passage-option').hidden=!omitWords;
 document.getElementById('original-font-option').hidden=!includesOriginalPassage();
 syncFontOptions();
}
function refreshOriginalPassage(){
 syncWorksheetType();
 if(includesOriginalPassage())document.fonts.load('22px '+originalPassageFont()).then(render);
 render();
}
if(alphabetLetter){
 const clearLetters=document.getElementById('clear-letters');
 const syncLetterSelection=()=>{
  alphabetChecklist.hidden=alphabetLetter.value!=='custom';
  const count=alphabetChoices.filter(choice=>choice.checked).length;
  document.getElementById('letter-count').textContent=count+' selected';
  clearLetters.disabled=!count;
 };
 clearLetters.addEventListener('click',()=>{
  for(const choice of alphabetChoices){
   if(!choice.checked)continue;
   choice.checked=false;
   choice.dispatchEvent(new Event('input',{bubbles:true}));
  }
  syncLetterSelection();
  render();
  alphabetChoices[0].focus({preventScroll:true});
 });
 syncLetterSelection();
 alphabetCase.addEventListener('change',render);
 alphabetLetter.addEventListener('change',()=>{syncLetterSelection();render()});
 alphabetChecklist.addEventListener('change',()=>{syncLetterSelection();if(alphabetLetter.value==='custom')render()});
}
if(worksheetType){
 syncWorksheetType();
 worksheetType.addEventListener('change',refreshOriginalPassage);
 includeOriginal.addEventListener('change',refreshOriginalPassage);
 originalFont.addEventListener('change',refreshOriginalPassage);
 repeatCount.addEventListener('input',render);
 repeatCount.addEventListener('change',()=>{
  repeatCount.value=Math.max(1,Math.min(100,Math.round(Number(repeatCount.value)||1)));
  render();
 });
 source.addEventListener('input',()=>{encoded.value=handwritingConvert(source.value);render()});
 encoded.addEventListener('input',render);
}
syncFontOptions();
copyRows.addEventListener('change',render);
blankGuides.addEventListener('change',render);
size.addEventListener('change',()=>{document.getElementById('custom-size').hidden=size.value!=='custom';if(size.value==='custom'){fontSize.focus();return}fontSize.value=presets[size.value];render()});
function updateSize(value){const pt=Math.max(16,Math.min(120,Math.round(Number(value)||presets.medium)));fontSize.value=pt;size.value='custom';render()}
fontSize.addEventListener('input',()=>{if(fontSize.value&&Number(fontSize.value)>=16&&Number(fontSize.value)<=120)updateSize(fontSize.value)});fontSize.addEventListener('change',()=>updateSize(fontSize.value));printButton.addEventListener('click',downloadWorksheetPDF);
loadWritingFonts().then(()=>{
 if(source)encoded.value=handwritingConvert(source.value);
 render();
}).catch(()=>{status.textContent='The handwriting font could not load. Reopen the file in Edge or Chrome.'});
async function exportHandwritingPages(){
 await loadWritingFonts();
 if(includesOriginalPassage())await document.fonts.load('22px '+originalPassageFont());
 await document.fonts.ready;
 render();
 if(printButton.disabled)throw new Error(warning.textContent||'Add text to create a worksheet.');
 const {w,h}=pageDimensions();
 if(foldedBooklet())return GermanPDF.fromSVG(bookletSpreads(w,h),2*w,h);
 return GermanPDF.fromSVG([...pages.querySelectorAll('svg')].map(s=>s.cloneNode(true)),w,h);
}
async function downloadWorksheetPDF(){
 printButton.disabled=true;
 printButton.textContent='Creating PDF…';
 try{
  let title;
  if(alphabetPractice()){
   const letters=alphabetLetter.value==='all'?'A-Z':practiceLetters().join(' ');
   title='Alphabet '+letters+' - '+alphabetCase.selectedOptions[0].textContent;
  }else{
   title=source.value.trim().split(/\s+/).slice(0,3).join(' ').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').slice(0,100);
  }
  const result=await exportHandwritingPages();
  const suffix=foldedBooklet()?' - Booklet '+(bookletPaper.value==='letter'?'Letter':'Tabloid'):'';
  GermanPDF.download(GermanPDF.fromPages(result),'HW '+(title||'Worksheet')+suffix+'.pdf');
 }catch(e){warning.textContent=e.message}
 finally{printButton.textContent='Save PDF';render()}
}

if(worksheetType)window.GermanGenerator={setText(text){if(source.value!==text){source.value=text;source.dispatchEvent(new Event("input",{bubbles:true}))}},async exportPages(shared,layout,groupVerses=false,groupSize=1){const previous=orientation.value,originalText=source.value,originalEncoded=encoded.value;try{if(layout)orientation.value=layout;if(!groupVerses)return {pages:await exportHandwritingPages()};const verses=originalText.trim().split(/\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*/).filter(v=>v.trim()),result=[];const size=Number.isInteger(groupSize)&&groupSize>0?groupSize:1;
 for(let start=0;start<verses.length;start+=size){
   source.value=verses.slice(start,start+size).join('\n\n');
   encoded.value=handwritingConvert(source.value);
   const pages=await exportHandwritingPages();
   result.push(...pages.map(page=>({...page,verse:start+1})));
 }
 return {pages:result}}finally{source.value=originalText;encoded.value=originalEncoded;orientation.value=previous;render()}}};
