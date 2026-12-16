'use strict';
(()=>{
const hex=n=>'0x'+n.toString(16).toUpperCase().padStart(2,'0');
async function header(file){
 const bytes=new Uint8Array(await file.slice(0,48).arrayBuffer());
 if(bytes.length!==Math.min(48,file.size))throw Error('Incomplete file read. Select the files again.');
 const head=String.fromCharCode(...bytes);
 if(head.startsWith('wOF2')){
  if(bytes.length<48)return {woff:true,hint:'incomplete WOFF2 header.'};
  const declared=new DataView(bytes.buffer).getUint32(8);
  return {woff:true,hint:declared===file.size?'':'header declares '+declared+' bytes.'};
 }
 const text=head.replace(/^(?:\xEF\xBB\xBF)?[ \r\n\t]*/,'');
 const hint=/^(?:<!doctype\s+html\b|<html\b)/i.test(text)?'possible HTML document.':
   /^export\s+default\b/.test(text)?'possible JavaScript module.':
   /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n/.test(head)?'Git LFS pointer header.':
   'missing wOF2 signature.';
 return {woff:false,hint};
}
async function compare(build,download,current=()=>true){
 const limit=64*1024*1024;
 if(build.size>limit||download.size>limit)throw Error('Select files of at most 64 MiB each.');
 const [original,copy]=await Promise.all([header(build),header(download)]);
 if(!current())return '';
 const hints=(original.hint?'Original: '+original.hint+' ':'')+(copy.hint?'Download: '+copy.hint+' ':'');
 if(!original.woff)throw Error(hints+'Check the original build first. A WOFF2 original needs the wOF2 signature.');
 const common=Math.min(build.size,download.size);
 const prefix='Original: '+build.size+' bytes. Download: '+download.size+' bytes. '+hints;
 for(let start=0;start<common;start+=65536){
  if(!current())return '';
  const end=Math.min(start+65536,common);
  const [a,b]=await Promise.all([build,download].map(async f=>new Uint8Array(await f.slice(start,end).arrayBuffer())));
  if(a.length!==end-start||b.length!==end-start)throw Error('Incomplete file read. Select the files again.');
  for(let i=0;i<a.length;i++){
   if(a[i]!==b[i])return prefix+'First difference at byte offset '+(start+i)+' (zero-based): original '+hex(a[i])+', download '+hex(b[i])+'.';
  }
 }
 if(build.size===download.size)return prefix+'Identical bytes. This does not validate the font.';
 return prefix+'First '+common+' bytes identical. '+(build.size>download.size?
  'Download ends '+(build.size-common)+' bytes early.':'Download has '+(download.size-common)+' extra trailing bytes.');
}
if(typeof module==='object'&&module.exports){module.exports=compare;return;}
const get=id=>document.getElementById(id);
const build=get('woff-original'),download=get('woff-copy'),button=get('woff-compare'),result=get('woff-comparison');
let revision=0;
function reset(){
 revision++;
 result.textContent='';
 button.disabled=!(build.files.length&&download.files.length);
}
for(const field of [build,download])field.addEventListener('change',reset);
get('woff-reset').addEventListener('click',()=>{build.value='';download.value='';reset();});
button.addEventListener('click',async event=>{
 const n=++revision;
 button.disabled=true;
 result.textContent='Comparing locally…';
 try{
  const message=await compare(build.files[0],download.files[0],()=>n===revision);
  if(n!==revision||!message)return;
  result.textContent=message;
  // A completed comparison is independent of the manual header form.
  if(event.isTrusted)button.closest('main[data-ga4]')?.dispatchEvent(new Event('kit:real-tool-run'));
 }catch(e){
  if(n===revision)result.textContent=e instanceof DOMException?'Cannot read the selected files. Select them again.':e.message;
 }finally{if(n===revision)button.disabled=false;}
});
reset();
})();
