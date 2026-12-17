// Unconnected forms for isolated alphabet letters; ordinary words keep their joins.
function standaloneScriptLetter(word){return ({D:'í',F:'|',I:'ó',ü:'#ü$',O:'õ',Ö:'ø',S:'Ù',v:'#ç',w:'#é',V:'æ',W:'è'})[word]}
function convertWord(word){
 const standalone=standaloneScriptLetter(word);if(standalone)return standalone;
 let end=word.at(-1), body=word;
 const finals={s:'+',d:'ï',r:'Ø','ß':'à'};
 if(finals[end])body=body.slice(0,-1)+finals[end];
 body=body.replace(/sch/g,'<').replace(/ch/g,'`').replace(/ck/g,'¤').replace(/tt/g,'µ').replace(/ff/g,'{').replace(/ll/g,'\\').replace(/tz/g,'~');
 if(/^[a-zäöüß]/.test(word))body='#'+body;
 if(/[cemn]/.test(end))body+='$';
 return body;
}
function convert(text){return text.normalize('NFC').replace(/[A-Za-zÄÖÜäöüß]+/g,convertWord)}

// A soft hyphen marks a break inside the same word for long-s and round-s selection.
function convertFraktur(text){return text.replace(/[A-Za-zÄÖÜäöüß]+(?:\u00ad[A-Za-zÄÖÜäöüß]+)*/g,word=>word.replace(/ch/g,'¡').replace(/ck/g,'¿').replace(/tz/g,'|').replace(/s$/,'–'))}

// TFrakMed shares the capital shape for I and J. A small lowercase cue can
// distinguish them on cards that show the capital on its own.
function measureFrakturCapitalCue(ctx,capital,size){
 if(capital!=='I'&&capital!=='J')return null;
 const text=capital.toLowerCase();
 const font=(size*.36)+'px Fraktur';
 const gap=size*.055;
 ctx.save();
 ctx.font=font;
 const metrics=ctx.measureText(text);
 ctx.restore();
 const width=gap+metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight;
 return {text,font,gap,metrics,width};
}
function drawFrakturCapitalCue(ctx,cue,capitalRight,capitalBottom,capitalHeight){
 ctx.save();
 ctx.font=cue.font;
 ctx.fillText(cue.text,capitalRight+cue.gap+cue.metrics.actualBoundingBoxLeft,
  capitalBottom-.16*capitalHeight-cue.metrics.actualBoundingBoxDescent);
 ctx.restore();
}

// HANDSHFT.TTF conventions from the user's paired German/encoded hymn.
// Word-specific forms remain editable in the Text Converter.
function convertHandschrift(text){
 return text.normalize('NFC').replace(/[A-Za-zÄÖÜäöüß]+(?:['’][A-Za-zÄÖÜäöüß]*)?/g,word=>{
  const standalone=standaloneScriptLetter(word);if(standalone)return standalone;
  const special={Wo:'Wú',Todestal:'TodeÛtal'};
  if(special[word])return special[word];
  const trailing=/['’]$/.test(word)?word.slice(-1):'';
  const core=trailing?word.slice(0,-1):word;
  const final=core.at(-1),finals={s:'+',d:'ï',r:'Ø','ß':'à'};
  let result=finals[final]?core.slice(0,-1)+finals[final]:core;
  result=result.replace(/sch/g,'<').replace(/ch/g,'`');
  if(/^[a-zäöüß]/.test(word)&&!word.startsWith('sch'))result='#'+result;
  if(/[cemniu]/.test(final))result+='$';
  return result+trailing;
 });
}
