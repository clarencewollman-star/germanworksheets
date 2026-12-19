
const words=document.getElementById('words'),style=document.getElementById('style'),size=document.getElementById('size'),pages=document.getElementById('pages'),status=document.getElementById('status'),error=document.getElementById('error'),save=document.getElementById('save');
const frakturSupported=new Set([" ", "!", "\"", "#", "$", "%", "&", "'", "(", ")", "*", "+", ",", "-", ".", "/", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ":", ";", "<", "=", ">", "?", "@", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "[", "\\", "]", "^", "_", "`", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z", "{", "|", "}", "~", "\u00a0", "\u00a1", "\u00a2", "\u00a3", "\u00a4", "\u00a5", "\u00a6", "\u00a7", "\u00a8", "\u00a9", "\u00aa", "\u00ab", "\u00ac", "\u00ad", "\u00ae", "\u00af", "\u00b0", "\u00b1", "\u00b2", "\u00b3", "\u00b4", "\u00b5", "\u00b6", "\u00b8", "\u00b9", "\u00ba", "\u00bb", "\u00bc", "\u00bd", "\u00be", "\u00bf", "\u00c0", "\u00c1", "\u00c2", "\u00c3", "\u00c4", "\u00c5", "\u00c6", "\u00c7", "\u00c8", "\u00c9", "\u00ca", "\u00cb", "\u00cc", "\u00cd", "\u00ce", "\u00cf", "\u00d0", "\u00d1", "\u00d2", "\u00d3", "\u00d4", "\u00d5", "\u00d6", "\u00d7", "\u00d8", "\u00d9", "\u00da", "\u00db", "\u00dc", "\u00dd", "\u00de", "\u00df", "\u00e0", "\u00e1", "\u00e2", "\u00e3", "\u00e4", "\u00e5", "\u00e6", "\u00e7", "\u00e8", "\u00e9", "\u00ea", "\u00eb", "\u00ec", "\u00ed", "\u00ee", "\u00ef", "\u00f0", "\u00f1", "\u00f2", "\u00f3", "\u00f4", "\u00f5", "\u00f6", "\u00f7", "\u00f8", "\u00f9", "\u00fa", "\u00fb", "\u00fc", "\u00fd", "\u00fe", "\u00ff", "\u0152", "\u0153", "\u0160", "\u0161", "\u0178", "\u0192", "\u02c6", "\u02dc", "\u2013", "\u2014", "\u2018", "\u2019", "\u201a", "\u201c", "\u201d", "\u201e", "\u2020", "\u2021", "\u2022", "\u2026", "\u2030", "\u2039", "\u203a", "\u2122", "\u2219"]);
const formatted=document.getElementById('formatted');
const supported=new Set(["\u0000","\r"," ","!","\"","#","$","%","&","'","(",")","*","+",",","-",".","/","0","1","2","3","4","5","6","7","8","9",":",";","<","=",">","?","@","A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","[","\\","]","^","_","`","a","b","c","d","e","f","g","h","i","j","k","l","m","n","o","p","q","r","s","t","u","v","w","x","y","z","{","|","}","~"," ","¤","§","©","ª","«","®","°","²","´","µ","¶","»","¼","½","¾","Ä","Ô","Õ","Ö","Ø","Ù","Û","Ü","Ý","ß","à","á","ä","æ","ç","è","é","ê","í","ï","ó","õ","ö","ø","ú","ü","—","‘","’","‚","“","”","„","†","•","…","‰","€"]);let ready=false;
const cardSet=document.getElementById('card-set');
const pictureCase=document.getElementById('picture-case');
const showPictures=document.getElementById('show-pictures');
const cardsPerPage=document.getElementById('cards-per-page');
const showLetterNames=document.getElementById('show-letter-names');
const silentHShow=document.getElementById('silent-h-show');
const letterNames={
 a:'A',b:'Be',c:'Ce',d:'De',e:'E',f:'Ef',g:'Ge',h:'Ha',i:'I',j:'Jot',k:'Ka',l:'El',m:'Em',
 n:'En',o:'O',p:'Pe',q:'Ku',r:'Er',s:'Es',t:'Te',u:'U',v:'Vau',w:'We',x:'Ix',y:'Ypsilon',z:'Zett',
 ä:'Ä',ö:'Ö',ü:'Ü',ß:'Eszett'
};
function letterName(label){
 // The two forms on a paired card share a name, including long and round s.
 const forms=label.replace(/[ſÝ]/g,'s').toLowerCase().split(/\s+/);
 const letter=forms[0];
 return letter.length===1&&forms.every(form=>form===letter)?letterNames[letter]:undefined;
}
// Look up the unencoded word so that mixed levels and every font use the same number.
const levelByWord=new Map(Object.entries(sightWordLevels).flatMap(
 ([level,words])=>words.map(word=>[word,level])
));
function pairedLabel(upper,lower){return upper+' '+lower+(lower==='s'?' ſ':'')}
function pictureLabel(card){
 if(cardSet.value==='colors')return card.name;
 if(cardSet.value==='alphabet'){
  const [lower,upper]=card.forms;
  return upper?pairedLabel(upper,lower):lower;
 }
 return [...card.forms].reverse().join(' ');
}
function withLongS(cards,isS,makeCard){
 const index=cards.findIndex(isS);
 if(index<0)return cards;
 return [...cards.slice(0,index+1),makeCard(cards[index]),...cards.slice(index+1)];
}
function alphabetDeck(cards,letterCase){
 if(letterCase==='paired')return cards;
 const uppercase=cards.map(card=>({...card,forms:[card.forms[1]]}));
 if(letterCase==='upper')return uppercase;
 const lowercase=withLongS(
  cards.map(card=>({...card,forms:[card.forms[0]]})),
  card=>card.forms[0]==='s',
  card=>({...card,forms:['ſ']})
 );
 return letterCase==='separate'?[...uppercase,...lowercase]:lowercase;
}
function encodeCard(word){
 const encode=style.value==='Handschrift'?convertHandschrift:style.value==='script'?convert:
  style.value==='fraktur'&&(cardSet.value!=='words'||!formatted.checked)?convertFraktur:text=>text;
 const longS={Handschrift:'Ý',script:'Ý',fraktur:'s',print:'ſ'}[style.value];
 return word.split('ſ').map(part=>encode(part)).join(longS);
}
pictureCase.addEventListener('change',render);
silentHShow.addEventListener('change',render);
sightLevel.addEventListener('change',render);
const readerDecks={
 alphabet:[...'abcdefghijklmnopqrstuvwxyz'].map(key=>({key,forms:[key,key.toUpperCase()]})),
 sounds:Object.entries(readerCards).map(([key,forms])=>({key,forms}))
};
const pictureDecks=new Map();
function pictureDeck(kind){
 if(pictureDecks.has(kind))return pictureDecks.get(kind);
 const folder=kind==='alphabet'?'alphabet-reader':'doppellaute-reader';
 const pending=Promise.all(readerDecks[kind].map(async ({key,forms})=>{
  const image=new Image();
  image.src=readerPictures[folder+'/'+key];
  await image.decode();
  return {forms,image};
 }));
 pictureDecks.set(kind,pending);
 pending.catch(()=>pictureDecks.delete(kind));
 return pending;
}
let deck=[];
let selection=0;
async function selectDeck(){
 const revision=++selection;
 const kind=cardSet.value;
 const readerDeck=readerDecks[kind];
 document.getElementById('show-pictures-control').hidden=!readerDeck;
 document.getElementById('picture-case-control').hidden=kind!=='alphabet';
 document.getElementById('color-choices').hidden=kind!=='colors';
 document.getElementById('silent-h-control').hidden=kind!=='silent-h';
 document.getElementById('sight-level-control').hidden=kind!=='sight-words';
 const custom=kind==='words';
 document.getElementById('word-controls').hidden=!custom;
 document.getElementById('formatted-label').hidden=!custom||style.value!=='fraktur';
 deck=readerDeck&&!showPictures.checked?readerDeck:[];
 render();
 if(!readerDeck||!showPictures.checked)return;
 try{
  const loaded=await pictureDeck(kind);
  if(revision!==selection)return;
  deck=loaded;
  render();
 }catch{if(revision===selection)error.textContent='Could not load the reader pictures. Reopen the page to try again.'}
}
cardSet.addEventListener('change',selectDeck);
showPictures.addEventListener('change',selectDeck);
cardsPerPage.addEventListener('change',render);
showLetterNames.addEventListener('change',render);
function render(){
if(!ready)return;
for(const previous of pages.querySelectorAll("canvas"))previous.width=0;
pages.replaceChildren();error.textContent='';
const kind=cardSet.value;
const perPage=Number(cardsPerPage.value);
const columns=perPage/3;
const cardWidth=612/columns;
const cardHeight=264;
document.getElementById('cutting-directions').textContent=columns===2
 ?'Cut down the center at 4¼ inches from the left and across at 3⅔ and 7⅓ inches from the top.'
 :'Cut across at 3⅔ and 7⅓ inches from the top.';
const readerDeck=readerDecks[kind];
const illustrated=kind==='colors'||Boolean(readerDeck&&showPictures.checked);
const cards=kind==='colors'?selectedColors():kind==='alphabet'?alphabetDeck(deck,pictureCase.value):deck;
const presetWords={'silent-h':silentHDecks[silentHShow.value],'sight-words':selectedSightWords()}[kind];
const list=presetWords??(kind==='colors'||readerDeck?cards.map(pictureLabel)
 :words.value.split(/\r?\n/).map(s=>s.trim().normalize('NFC')).filter(Boolean));
const names=kind==='alphabet'||kind==='words'?list.map(letterName):[];
document.getElementById('show-letter-names-control').hidden=kind!=='alphabet'&&!names.some(Boolean);
save.disabled=true;
if(!list.length){
 status.textContent=kind==='colors'?'Choose at least one color.':illustrated?'Loading pictures…':'Add words to create cards.';
 return;
}
if(list.length>300){
 error.textContent='Please use up to 300 cards at a time.';
 return;
}
const handschrift=style.value==='Handschrift',script=style.value==='script',fraktur=style.value==='fraktur';
const pt=Math.max(16,Math.min(160,Number(size.value)||64));
const converted=list.map(label=>{
 if(kind!=='sounds')return [encodeCard(label)];
 return label.split(' ').map(form=>encodeCard(form==='_st'?'st':form));
});
if(script||fraktur||handschrift){
 const glyphs=handschrift?new Set(Object.keys(handschriftWidths)):fraktur?frakturSupported:supported;
 const missing=[...new Set(converted.flat().join('').split('').filter(char=>!glyphs.has(char)))];
 if(missing.length){
  error.textContent='This font does not include: '+missing.join(' ')+'. Use Print or change these characters.';
  return;
 }
}
let fitted=0;
const family=handschrift?'Handschrift':script?'Hand':fraktur?'Fraktur':'Arial';
const textWidth=(illustrated?306:540)/columns;
const cornerLabels=kind==='sight-words'?list.map(word=>levelByWord.get(word)):
 showLetterNames.checked?names:[];
const uniformTextHeight=kind==='sight-words'?194:216;
const uniformSize=kind==='colors'||Boolean(presetWords);
let deckSize=pt;
if(uniformSize){
 const measure=document.createElement('canvas').getContext('2d');
 measure.font=pt+'px '+family;
 for(const [word] of converted){
  const m=measure.measureText(word);
  const width=Math.max(m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight);
  const height=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  deckSize=Math.min(deckSize,pt*Math.min(1,textWidth/Math.max(1,width),uniformTextHeight/Math.max(1,height)));
 }
}

function drawSheet(canvas,start,scale){
canvas.width=612*scale;canvas.height=792*scale;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Flashcards: '+list.slice(start,start+perPage).join(', '));
const c=canvas.getContext('2d');c.scale(scale,scale);c.fillStyle='white';c.fillRect(0,0,612,792);
c.strokeStyle='#a0a0a0';c.lineWidth=.5;c.setLineDash([4,4]);
c.beginPath();
for(const y of [cardHeight,cardHeight*2]){
 c.moveTo(18,y);c.lineTo(594,y);
}
if(columns===2){
 c.moveTo(cardWidth,18);c.lineTo(cardWidth,774);
}
c.stroke();c.setLineDash([]);
converted.slice(start,start+perPage).forEach((lines,i)=>{
const left=i%columns*cardWidth;
const top=Math.floor(i/columns)*cardHeight;
const cornerLabel=cornerLabels[start+i];
const contentCenterY=top+(cornerLabel?121:132);
const textHeight=cornerLabel?194:216;
const gap=lines.length>1?24:0;
const label=list[start+i];
const finalSt=kind==='sounds'&&label==='_st';
let actual=deckSize;
c.font=actual+'px '+family;
let measurements=lines.map(line=>c.measureText(line));
const inkHeight=metrics=>metrics.reduce((height,m)=>height+m.actualBoundingBoxAscent+m.actualBoundingBoxDescent,0);
let cue=fraktur?measureFrakturCapitalCue(c,label,actual):null;
if(!uniformSize){
 const width=Math.max(...measurements.map(m=>Math.max(m.width,m.actualBoundingBoxLeft+m.actualBoundingBoxRight)))
  +(finalSt ? .58*actual : 0)+(cue?.width??0);
 const height=inkHeight(measurements);
 if(width>textWidth)fitted++;
 actual*=Math.min(1,textWidth/Math.max(1,width),(textHeight-gap)/Math.max(1,height));
 c.font=actual+'px '+family;
 measurements=lines.map(line=>c.measureText(line));
 cue=fraktur?measureFrakturCapitalCue(c,label,actual):null;
}
c.fillStyle='#202822';if(illustrated){
 if(kind==='colors'){c.fillStyle=cards[start+i].hex;c.beginPath();c.roundRect(left+370/columns,top+52,194/columns,160,12/columns);c.fill();c.strokeStyle='#999';c.lineWidth=.7;c.stroke();c.fillStyle='#202822';}else{
 const image=cards[start+i].image;
 const scale=Math.min(206/columns/image.naturalWidth,(cornerLabel?192:207)/image.naturalHeight);
 const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
 c.drawImage(image,left+467/columns-w/2,contentCenterY-h/2,w,h);
 }
}
const lead=finalSt ? .58*actual : 0;
const centerX=left+(illustrated?354/columns:cardWidth)/2;
let lineTop=contentCenterY-(inkHeight(measurements)+gap)/2;
lines.forEach((line,index)=>{
 const m=measurements[index];
 const x=centerX+(lead+m.actualBoundingBoxLeft-m.actualBoundingBoxRight-(cue?.width??0))/2;
 const y=lineTop+m.actualBoundingBoxAscent;
 if(finalSt)c.fillRect(x-m.actualBoundingBoxLeft-lead,y-.035*actual,.5*actual,.035*actual);
 c.fillText(line,x,y);
 if(cue){
  drawFrakturCapitalCue(c,cue,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent,
   m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
 }
 lineTop=y+m.actualBoundingBoxDescent+gap;
});
if(cornerLabel){
 c.save();
 c.textAlign='right';
 // Inset from both the paper edge and the bottom cut of each card.
 const right=left+cardWidth-(columns===2?16:24);
 const baseline=top+cardHeight-24;
 if(kind==='sight-words'){
  c.font='bold 13px Arial, sans-serif';
  c.fillStyle='#646a70';
  c.fillText(cornerLabel,right,baseline);
 }else{
  c.font='italic 13px Arial, sans-serif';
  const padding=8;
  const pillHeight=21;
  const labelWidth=c.measureText(cornerLabel).width;
  const pillWidth=Math.max(26,labelWidth+2*padding);
  c.fillStyle='white';
  c.strokeStyle='black';
  c.lineWidth=.75;
  c.beginPath();
  c.roundRect(right-pillWidth,baseline-15,pillWidth,pillHeight,pillHeight/2);
  c.fill();
  c.stroke();
  c.fillStyle='black';
  const textRight=right-(pillWidth-labelWidth)/2;
  c.fillText(cornerLabel,textRight,baseline);
 }
 c.restore();
}
});
}
// Keep large decks light enough for phone previews. Reuse one full-size
// sheet for the PDF so the entire deck never needs to be in memory at 3x.
const previewScale=list.length>30?1:2;
for(let start=0;start<list.length;start+=perPage){
 const canvas=document.createElement('canvas');
 drawSheet(canvas,start,previewScale);
 pages.append(canvas);
}
const count=pages.childElementCount;
status.textContent=list.length+(list.length===1?' card · ':' cards · ')+count+(count===1?' page':' pages')+(fitted?' · '+fitted+' fitted to card width':'');
save.disabled=false;
return function buildPDF(){
 const sheet=document.createElement('canvas'),sheets=[];
 for(let start=0;start<list.length;start+=perPage){
  drawSheet(sheet,start,3);
  sheets.push(GermanPDF.canvasPage(sheet));
 }
 sheet.width=0;
 return GermanPDF.fromPages(sheets);
};
}

function alphabetCards(mode,german){
 const upper=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],lower=[...'abcdefghijklmnopqrstuvwxyz'];
 if(german){upper.push('Ä','Ö','Ü');lower.push('ä','ö','ü')}
 if(mode==='upper')return upper;
 const lowercase=withLongS(lower,letter=>letter==='s',()=>'ſ');
 if(mode==='lower')return german?[...lowercase,'ß']:lowercase;
 if(mode==='separate')return [...upper,...lowercase,...(german?['ß']:[])];
 return [...upper.map((letter,i)=>pairedLabel(letter,lower[i])),...(german?['ß']:[])];
}
document.getElementById('add-alphabet').addEventListener('click',()=>{
 const letters=alphabetCards(document.getElementById('alphabet-style').value,document.getElementById('german-letters').checked);
 const existing=words.value.trimEnd();words.value=(existing?existing+'\n':'')+letters.join('\n');words.dispatchEvent(new Event('input',{bubbles:true}));render();
});
let timer;words.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(render,200)});style.addEventListener('change',()=>{document.getElementById('formatted-label').hidden=cardSet.value!=='words'||style.value!=='fraktur';render()});formatted.addEventListener('change',render);size.addEventListener('input',render);size.addEventListener('change',()=>{size.value=Math.max(16,Math.min(160,Math.round(Number(size.value)||64)));render()});
save.addEventListener('click',()=>{
 clearTimeout(timer);const buildPDF=render();if(!buildPDF)return;
 const titles={
  colors:'Farben',
  alphabet:'Alphabet',
  sounds:'Doppellaute und Umlaute',
  'sight-words':'Sight Words - '+(sightLevel.value==='all'?'All levels':'Level '+sightLevel.value),
  'silent-h':silentHShow.value==='patterns'?'Stummes h - Buchstabengruppen':'Stummes h - Wörter'
 };
 const title=titles[cardSet.value]||words.value.trim().split(/\s+/).slice(0,3).join(' ').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').replace(/[. ]+$/g,'').slice(0,100);
 GermanPDF.download(buildPDF(),'FC '+(title||'Flashcards')+'.pdf');
});
Promise.all([document.fonts.load('64px Handschrift'),document.fonts.load('64px Hand'),document.fonts.load('64px Fraktur')]).then(()=>{ready=true;selectDeck()}).catch(()=>{error.textContent='Could not load the fonts. Reopen the file in your browser.'});

document.getElementById("color-choices").addEventListener("change",render);
