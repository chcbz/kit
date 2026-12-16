'use strict';
(()=>{
 const MiB=1048576, xmlLimit=8*MiB, limit=50*MiB;
 const ns='http://www.sitemaps.org/schemas/sitemap/0.9';
 function countEntries(text){
   if(/<!DOCTYPE\b|<!ENTITY\b|<\?xml-stylesheet\b/i.test(text))throw Error('Use a sitemap without a DTD, entity declarations or stylesheets.');
   const declared=/^<\?xml\s+[^?]*?encoding\s*=\s*["']([^"']+)/i.exec(text);
   if(declared&&!/^utf-8$/i.test(declared[1]))throw Error('Choose a UTF-8 sitemap.');
   let marks=0;
   for(let i=0;i<text.length;i++)if(text[i]==='<'&&++marks>220000)return null;
   const doc=new DOMParser().parseFromString(text,'application/xml');
   const root=doc.documentElement;
   if(!root||doc.getElementsByTagNameNS('*','parsererror').length)throw Error('Could not parse the sitemap XML.');
   if(root.localName==='sitemapindex')throw Error('Choose a child urlset, not the parent sitemap index.');
   if(root.localName!=='urlset'||root.namespaceURI!==ns)throw Error('Expected a urlset in the Sitemap 0.9 namespace.');
   let n=0;
   for(let item=root.firstElementChild;item;item=item.nextElementSibling){
     if(item.namespaceURI!==ns||item.localName!=='url')throw Error('Expected only direct sitemap url entries under urlset.');
     n++;
   }
   if(!n)throw Error('This urlset contains no URL entries.');
   return n;
 }
 async function measure(file,signal){
   if(!file.size||file.size>64*MiB)throw Error('Choose a nonempty file up to 64 MiB or enter both numbers manually.');
   const magic=new Uint8Array(await file.slice(0,2).arrayBuffer());
   const gzip=magic[0]===31&&magic[1]===139;
   if(!gzip&&/\.gz$/i.test(file.name))throw Error('This .gz file has no gzip signature.');
   if(gzip&&typeof DecompressionStream!=='function')throw Error('This browser needs the uncompressed XML file.');
   if(signal.aborted)return;
   const input=file.stream();
   const reader=(gzip?input.pipeThrough(new DecompressionStream('gzip')):input).getReader();
   const stop=()=>{reader.cancel().catch(()=>{});};
   signal.addEventListener('abort',stop,{once:true});
   let bytes=0,parts=[];
   try{
     for(;;){
       const {value,done}=await reader.read();
       if(signal.aborted)return;
       if(done)break;
       bytes+=value.byteLength;
       if(bytes>limit){
         stop();
         throw Error('Over 52,428,800 uncompressed bytes. Stopped at the limit; split this sitemap. Full length and file integrity not checked.');
       }
       if(bytes>xmlLimit)parts=null;
       else parts.push(value);
     }
   }catch(err){
     if(bytes>limit)throw err;
     throw Error('Could not finish reading the file. Check for damaged or truncated data.');
   }finally{signal.removeEventListener('abort',stop);reader.releaseLock();}
   if(!bytes)throw Error('The uncompressed file is empty.');
   if(!parts)return {bytes,urls:null};
   let text;
   try{text=new TextDecoder('utf-8',{fatal:true}).decode(await new Blob(parts).arrayBuffer());}
   catch{throw Error('Choose a UTF-8 sitemap.');}
   if(signal.aborted)return;
   return {bytes,urls:countEntries(text)};
 }
 if(typeof module!=='undefined'){module.exports={measure,countEntries};return;}
 const el=id=>document.getElementById(id);
 const file=el('limit-file'),urls=el('f-urls'),bytes=el('f-bytes'),status=el('limit-status'),run=el('tool-run');
 if(!file||!urls||!bytes||!status||!run||run.disabled||!globalThis.AbortController||!Blob.prototype.stream)return;
 let pending;
 function clear(){
   pending?.abort();pending=null;status.textContent='';run.disabled=false;
 }
 for(const input of [urls,bytes])input.addEventListener('input',clear);
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',clear);
 file.addEventListener('change',async()=>{
   const selected=file.files[0];
   if(!selected)return;
   file.value='';urls.value='';bytes.value='';
   bytes.dispatchEvent(new Event('input',{bubbles:true}));
   const task=pending=new AbortController();
   run.disabled=true;status.textContent='Measuring uncompressed bytes locally…';
   try{
     const data=await measure(selected,task.signal);
     if(task.signal.aborted)return;
     bytes.value=String(data.bytes);
     if(data.urls!==null)urls.value=String(data.urls);
     status.textContent=data.urls===null?
       'Byte count only. Enter the URL count for this same child sitemap, then select Run. XML structure not checked.':
       'Counted '+data.urls+' URL entries and '+data.bytes+' uncompressed bytes. Select Run to compare both limits.';
   }catch(err){
     if(!task.signal.aborted)status.textContent=err.message;
   }finally{if(pending===task){pending=null;run.disabled=false;}}
 });
 file.disabled=false;
})();
