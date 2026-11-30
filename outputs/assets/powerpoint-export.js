/* One editable PowerPoint slide per Text Converter preview page. */
window.GermanPowerPoint = (() => {
 const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
 const inches = points => points / 72;
 const cleanText = text => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');

 async function create(pages, width, height, title) {
  const presentation = new PptxGenJS();
  presentation.defineLayout({name:'Preview',width:inches(width),height:inches(height)});
  presentation.layout = 'Preview';
  presentation.title = title;
  presentation.lang = 'de-DE';
  for (const page of pages) {
   const slide = presentation.addSlide();
   slide.background = {color:'FFFFFF'};
   for (const line of page) {
    const runs = line.runs.map(({text,red}) => ({
     text:cleanText(text),
     options:{color:red ? 'C82020' : line.color || '000000'}
    }));
    slide.addText(runs, {
     x:inches(line.x), y:inches(Math.max(0,line.y-line.ascent)),
     w:inches(line.width), h:inches(line.height),
     margin:0, wrap:false, valign:'top', align:line.align || 'left',
     fontFace:GermanWord.fontName(line.family),fontSize:line.size,lang:'de-DE'
    });
   }
  }
  const data = await presentation.write({outputType:'arraybuffer'});
  const archive = await JSZip.loadAsync(data);
  const manifestPath = '[Content_Types].xml';
  const manifest = await archive.file(manifestPath).async('text');
  const types = new DOMParser().parseFromString(manifest,'application/xml');
  // PptxGenJS 4.0.1 lists a master for each slide but writes only one master.
  for (const entry of [...types.getElementsByTagName('Override')]) {
   const path = entry.getAttribute('PartName').slice(1);
   if (path.startsWith('ppt/slideMasters/') && !archive.file(path)) entry.remove();
  }
  archive.file(manifestPath,new XMLSerializer().serializeToString(types));
  return archive.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});
 }

 return {create};
})();
