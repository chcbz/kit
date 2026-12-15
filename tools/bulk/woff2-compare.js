'use strict';
(()=>{
const hex=n=>'0x'+n.toString(16).toUpperCase().padStart(2,'0');
async function compare(build,download,current=()=>true){
 const limit=64*1024*1024;
 if(build.size>limit||download.size>limit)throw Error('Select files of at most 64 MiB each.');
 const signature=new Uint8Array(await build.slice(0,4).arrayBuffer());
 if(signature.length!==4||!signature.every((v,i)=>v===[119,79,70,50][i]))throw Error('The original must start with the wOF2 signature.');
 const common=Math.min(build.size,download.size);
 const prefix='Original: '+build.size+' bytes. Download: '+download.size+' bytes. ';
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
button.addEventListener('click',async()=>{
 const n=++revision;
 button.disabled=true;
 result.textContent='Comparing locally…';
 try{
  const message=await compare(build.files[0],download.files[0],()=>n===revision);
  if(n===revision)result.textContent=message;
 }catch(e){
  if(n===revision)result.textContent=e instanceof DOMException?'Cannot read the selected files. Select them again.':e.message;
 }finally{if(n===revision)button.disabled=false;}
});
reset();
})();
