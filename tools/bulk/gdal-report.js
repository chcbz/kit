'use strict';
(()=>{
 const el=id=>document.getElementById(id),form=el('tool-form'),run=el('tool-run');
 if(!form||!run||run.disabled)return;
 const fields=[...form.querySelectorAll('[data-field]')];
 const status=el('grid-status'),primary=el('grid-report'),output=el('grid-output');
 if(!status||!primary)return;
 // Validate the document first, then retain source decimals instead of reserializing doubles.
 function grid(raw){
  let doc;
  try{doc=JSON.parse(raw);}catch{throw Error('Invalid JSON. Save the complete gdalinfo -json report.');}
  if(!doc||Array.isArray(doc)||typeof doc!=='object')throw Error('Expected one JSON report object.');
  const values=new Map();
  const tokens=/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/g;
  let depth=0;
  for(const match of raw.matchAll(tokens)){
   const t=match[0];
   if(t==='{'||t==='[')depth++;
   else if(t==='}'||t===']')depth--;
   else if(depth===1&&t[0]==='"'){
    const name=JSON.parse(t);
    if(name!=='geoTransform'&&name!=='size')continue;
    const array=/\s*:\s*\[([^\]]*)\]/y;
    array.lastIndex=match.index+t.length;
    if(raw.slice(array.lastIndex).trimStart()[0]!==':')continue;
    if(values.has(name))throw Error('Repeated '+name+' field. Use one unambiguous report.');
    const a=doc[name],m=array.exec(raw);
    if(!m||!Array.isArray(a)||a.length!==(name==='size'?2:6)||!a.every(Number.isFinite))
     throw Error('Expected numeric '+name+' array of length '+(name==='size'?2:6)+'.');
    values.set(name,m[1].split(',').map(x=>x.trim()));
   }
  }
  if(values.size!==2)throw Error('Need top-level size and geoTransform arrays. GCPs alone are not an affine transform.');
  const size=values.get('size'),gt=values.get('geoTransform');
  if(!size.every(n=>/^[1-9]\d{0,9}$/.test(n)&&Number(n)<=2147483647))throw Error('Use positive integer raster dimensions up to 2147483647.');
  if(gt.join(',').length>480)throw Error('Transform too long. Check the original coefficients.');
  return [gt.join(','),size.join(',')];
 }
 let version=0;
 function cancel(){
  version++;run.disabled=false;status.textContent='';
  primary.disabled=false;if(output)output.disabled=false;
 }
 function changed(){fields[0].dispatchEvent(new Event('input',{bubbles:true}));}
 for(const field of fields)field.addEventListener('input',cancel);
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
 function bind(picker,keys,clear){
  picker.disabled=false;
  picker.addEventListener('change',async()=>{
   const file=picker.files[0];if(!file)return;
   picker.value='';
   for(const field of clear)field.value='';
   changed();
   const id=++version;
   primary.disabled=true;if(output)output.disabled=true;
   run.disabled=true;status.textContent='Reading locally…';
   try{
    if(!file.size||file.size>2097152)throw Error('Choose a nonempty JSON report up to 2 MiB, not the raster.');
    const bytes=await file.arrayBuffer();
    if(id!==version)return;
    const pair=grid(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    keys.forEach((key,i)=>{el('f-'+key).value=pair[i];});
    changed();
    status.textContent=(picker===output?'Output':'Source')+' transform and dimensions loaded. Check the CRS and remaining fields before running.';
   }catch(e){
    if(id===version)status.textContent=e.name==='Error'?e.message:'Cannot read this file as UTF-8 JSON.';
   }finally{
    if(id===version){primary.disabled=false;if(output)output.disabled=false;run.disabled=false;}
   }
  });
 }
 bind(primary,output?['source','sourceSize']:['transform','size'],fields);
 if(output)bind(output,['observed','outputSize'],[el('f-observed'),el('f-outputSize')]);
})();
