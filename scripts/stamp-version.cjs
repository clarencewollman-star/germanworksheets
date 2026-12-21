// Generate immutable assets from the single maintained source set.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../outputs'),assets=path.join(root,'assets'),generated=path.join(assets,'generated');
const version=fs.readFileSync(path.join(assets,'version.js'),'utf8').match(/GermanWorksheetsVersion\s*=\s*'([0-9]+\.[0-9]+\.[0-9]+)'/)?.[1];
if(!version)throw new Error('Missing application version');
fs.mkdirSync(generated,{recursive:true});
const files=new Map();
for(const name of fs.readdirSync(assets).filter(n=>/\.(js|css)$/.test(n))){
 const data=fs.readFileSync(path.join(assets,name)),hash=crypto.createHash('sha256').update(data).digest('hex').slice(0,12);
 const target=name.replace(/\.(js|css)$/,'.'+hash+'.$1');fs.writeFileSync(path.join(generated,target),data);files.set(name,'assets/generated/'+target);
}
// Embed the reader pictures for canvas PDF export from local file:// pages too.
const pictures={};
for(const [folder,extension,mime] of [['alphabet-reader','.png','image/png'],['doppellaute-reader','.jpg','image/jpeg']]){
 for(const name of fs.readdirSync(path.join(assets,folder)).sort().filter(name=>name.endsWith(extension))){
  const data=fs.readFileSync(path.join(assets,folder,name)).toString('base64');
  pictures[folder+'/'+path.basename(name,extension)]='data:'+mime+';base64,'+data;
 }
}
const bundle='const readerPictures='+JSON.stringify(pictures)+';';
const hash=crypto.createHash('sha256').update(bundle).digest('hex').slice(0,12);
const bundleName='reader-pictures.'+hash+'.js';
fs.writeFileSync(path.join(generated,bundleName),bundle);
files.set('reader-pictures.js','assets/generated/'+bundleName);
// Only public directory cards opt pages into offline access. Never crawl the
// sidebar, test pages, feedback routes, user data or media libraries.
const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
const pages=new Set(['index.html']);
for(const [tag] of home.matchAll(/<a\b[^>]*\bclass="[^"]*\btool\b[^"]*"[^>]*>/g)){
 const href=tag.match(/\bhref="([^"]+)"/)?.[1];
 if(!/^[\w-]+\.html$/.test(href))throw new Error('Expected a local homepage tool: '+tag);
 pages.add(href);
}
if(pages.size<2)throw new Error('No homepage tools found');
const offlineHead=[
 '<link rel="manifest" href="app.webmanifest">',
 '<meta name="theme-color" content="#193652">',
 '<meta name="apple-mobile-web-app-title" content="German Worksheets">',
 '<link rel="apple-touch-icon" href="assets/gw-180.png">',
 '<script defer src="assets/offline.js"></script>'
].join('\n');
for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.html'))){
 const file=path.join(root,name),original=fs.readFileSync(file,'utf8');
 const clean=original.replace(/<!-- offline:start -->[\s\S]*?<!-- offline:end -->\r?\n?/,'');
 const html=pages.has(name)?clean.replace('</head>','<!-- offline:start -->\n'+offlineHead+'\n<!-- offline:end -->\n</head>'):clean;
 const stamped=html.replace(/((?:src|href)=")([^"?#]+)(?:\?([^"#]*))?(")/g,(match,prefix,target,query,end)=>{
  if(target.startsWith('assets/')&&/\.(js|css)$/.test(target)){
   const source=path.basename(target).replace(/\.[a-f0-9]{12}(?=\.(js|css)$)/,'');
   if(!files.has(source))throw new Error('Missing asset: '+target);
   return prefix+files.get(source)+end;
  }
  if(target.endsWith('.html')&&query?.includes('packet=1')){const params=new URLSearchParams(query);params.set('v',version);return prefix+target+'?'+params.toString()+end}
  return match;
 });
 if(stamped!==original)fs.writeFileSync(file,stamped);
}
fs.writeFileSync(path.join(assets,'release.json'),JSON.stringify({version})+'\n');
const offline=new Set([...pages,'app.webmanifest','assets/worksheet-mark.svg',
 'assets/gw-180.png','assets/gw-192.png','assets/gw-512.png',
 'assets/fibel/reading-images-color/fibel-20-buch.jpg']);
for(const page of pages){
 const html=fs.readFileSync(path.join(root,page),'utf8');
 for(const [,url] of html.matchAll(/(?:src|href)="(assets\/[^"?#]+)("|[?#])/g)){
  if(!/\.(mp3|mp4|webm|wav|pdf)$/i.test(url))offline.add(url);
 }
}
// Lazy dependencies used by Letter Projector and the Bible.
for(const dir of ['alphabet-reader','doppellaute-reader','bible-1912']){
 for(const name of fs.readdirSync(path.join(assets,dir)).sort()){
  if(/\.(png|jpg|js)$/.test(name))offline.add('assets/'+dir+'/'+name);
 }
}
// The public reverse proxy inserts this exact tag before </head>. Pin both
// complete representations without adding the counter to any source page.
const statsTag='<script\n    src="https://webstats.wardenhb.com/api/script.js?siteId=bf117de5904c"\n    defer\n></script>';
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const entries=[...offline].map(name=>{
 const bytes=fs.readFileSync(path.join(root,name));
 const entry=['/'+name,digest(bytes),bytes.length];
 if(pages.has(name))entry.push(digest(bytes.toString('utf8').replace('</head>',statsTag+'</head>')));
 return entry;
});
const release={version,tools:pages.size-1,entries,statsTag};
fs.writeFileSync(path.join(root,'sw.js'),'const release = '+JSON.stringify(release)+';\n'+
 fs.readFileSync(path.join(__dirname,'offline-worker.js'),'utf8'));
console.log(release.tools+' offline tools, '+entries.length+' files, '+entries.reduce((sum,e)=>sum+e[2],0)+' bytes');
console.log('Generated content-hashed assets for '+version);
