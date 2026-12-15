'use strict';
(()=>{
 // Resolve the spelling of a column list only. No SQL execution or catalog lookup.
 function resolveColumns(input){
  if(input.length>70000)throw Error('Use at most 70,000 characters.');
  const text=input.trim(),names=[],seen=new Set();
  const token=/\s*(?:"((?:[^"\x00-\x1f]|"")*)"|([a-zA-Z_][a-zA-Z_0-9$]*))\s*/uy;
  for(;;){
   const part=token.exec(text);
   if(!part)throw Error('Paste only column names separated by commas, without parentheses, a trailing comma or a COPY statement.');
   const name=part[1]===undefined?part[2].toLowerCase():part[1].replace(/""/g,'"');
   if(!name||/[\ud800-\udfff]/u.test(name)||new TextEncoder().encode(name).length>63)
    throw Error('Use nonempty identifiers of up to 63 UTF-8 bytes. For longer names, use the actual catalog names as JSON.');
   if(seen.has(name))throw Error('Two columns resolve to the same name. Check column '+(names.length+1)+'.');
   seen.add(name);names.push(name);
   if(names.length>1000)throw Error('Use up to 1,000 columns.');
   if(token.lastIndex===text.length)return names;
   if(text[token.lastIndex]!==',')throw Error('Expected a comma after column '+names.length+'. Use simple names or double-quoted identifiers.');
   token.lastIndex++;
  }
 }
 if(typeof document==='undefined'){module.exports=resolveColumns;return;}
 const el=id=>document.getElementById(id),field=el('f-expected'),button=el('copy-column-convert'),status=el('copy-column-status');
 if(!button||!field||!status)return;
 field.addEventListener('input',()=>{status.textContent='';});
 const clear=()=>{status.textContent='';};
 button.closest('main').addEventListener('kit:example-loaded',clear);
 el('tool-clear-example')?.addEventListener('click',clear);
 button.addEventListener('click',()=>{
  try{
   const names=resolveColumns(field.value);
   field.value=JSON.stringify(names);
   field.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='Converted '+names.length+' column(s). Check the JSON against your destination, then choose Run.';
  }catch(error){status.textContent=error.message+' Input unchanged.';}
 });
 button.disabled=false;
})();
