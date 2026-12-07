'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const picker=el('shape-encoding-files'),status=el('shape-encoding-status'),field=el('f-source'),run=el('tool-run');
 if(!picker||!status||!field||!run||!globalThis.KitShapeDbfHeader)return;
 let rev=0;
 el('tool-example').addEventListener('click',()=>{rev++;run.disabled=false;status.textContent='';});
 picker.addEventListener('change',async()=>{
  const files=Array.from(picker.files||[]);if(!files.length)return;
  const current=++rev;
  picker.value='';field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));
  run.disabled=true;status.textContent='Reading the local declarations…';
  try{
   const m=new Map();
   for(const f of files){
    const suffix=f.name.match(/^(.+)\.(dbf|cpg|cst)$/i);
    if(!suffix||m.has(suffix[2].toLowerCase()))throw Error('Choose one DBF and no more than one CPG and CST.');
    m.set(suffix[2].toLowerCase(),{f,stem:suffix[1]});
   }
   const dbf=m.get('dbf'),cpg=m.get('cpg')?.f;
   if(!dbf||[...m.values()].some(x=>x.stem!==dbf.stem))throw Error('Choose a DBF and optional sidecars with exactly the same base name.');
   if(cpg&&cpg.size>128)throw Error('The CPG exceeds the local 128-byte limit.');
   const header=new Uint8Array(await dbf.f.slice(0,32).arrayBuffer());
   const ldid=globalThis.KitShapeDbfHeader(header,dbf.f.size);
   const raw=cpg?new Uint8Array(await cpg.arrayBuffer()):null;
   if(current!==rev)return;
   const cst=m.has('cst');
   const sampleHeader='3,126,12,6,1,0,0,0,65,0,10,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,87,0,0';
   const label=raw?Array.from(raw,n=>String.fromCharCode(n)).join(''):null;
   const example=dbf.f.size===76&&header.join(',')===sampleHeader&&!cst&&(label===null||label==='UTF-8\n');
   field.value=JSON.stringify({ldid,cpg:label,cst,example});
   field.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='Local declarations loaded. Select Run to compare.';
  }catch(error){if(current===rev)status.textContent=error.message;}
  finally{if(current===rev)run.disabled=false;}
 });
 picker.disabled=false;
})();
