'use strict';
(()=>{
const methods=['get','put','post','delete','options','head','patch','trace'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function inventory(text){
  if(text.length>5242880)throw Error('Use a JSON document up to 5 MiB.');
  let doc;
  try{doc=JSON.parse(text);}catch{throw Error('Expected JSON, not YAML or a URL.');}
  // JSON.parse validates syntax but silently drops earlier duplicate members.
  // Walk the already valid tokens without recursing or retaining string values.
  const keys=[];
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]/g)){
    if(token==='{')keys.push(new Set());
    else if(token==='}')keys.pop();
    else if(token.endsWith(':')){
      const name=JSON.parse(token.slice(0,-1)),scope=keys.at(-1);
      if(scope.has(name))throw Error('Repeated JSON member name. Resolve duplicate keys before importing.');
      scope.add(name);
    }
  }
  if(!object(doc)||typeof doc.openapi!=='string'||!/^3\.[01]\.\d+$/.test(doc.openapi)||!object(doc.paths))
    throw Error('Expected OpenAPI 3.0 or 3.1 JSON with a paths object.');
  const rows=[];
  let size=1,refs=0,callbacks=0;
  for(const [path,item] of Object.entries(doc.paths)){
    if(path.startsWith('x-'))continue;
    if(!path.startsWith('/')||!object(item))throw Error('Expected a path starting with / and a Path Item object.');
    if(Object.hasOwn(item,'$ref')){refs++;continue;}
    for(const method of methods){
      if(!Object.hasOwn(item,method))continue;
      const op=item[method];
      if(!object(op)||Object.hasOwn(op,'$ref'))throw Error('Expected an inline Operation object.');
      const id=Object.hasOwn(op,'operationId')?op.operationId:null;
      if(Object.hasOwn(op,'operationId')&&typeof id!=='string')throw Error('An explicit operationId must be a string.');
      if(Object.hasOwn(op,'callbacks'))callbacks++;
      const row=[method.toUpperCase()+' '+path,id];
      size+=JSON.stringify(row).length+1;
      if(size>100000||rows.length>=1000)throw Error('Split the inventory: maximum 1,000 operations and 100,000 inventory characters.');
      rows.push(row);
    }
  }
  if(!rows.length)throw Error('No inline operations in paths. Resolve Path Item references separately.');
  return {rows:JSON.stringify(rows),refs,callbacks,webhooks:Object.hasOwn(doc,'webhooks')};
}
if(typeof module==='object'&&module.exports){module.exports=inventory;return;}
const get=id=>document.getElementById(id),picker=get('oas-file'),status=get('oas-status'),field=get('f-rows'),run=get('tool-run');
if(!picker||!status||!field||!run||run.disabled)return;
let version=0;
function cancel(){version++;status.textContent='';run.disabled=false;}
field.addEventListener('input',cancel);
for(const id of ['tool-example','tool-clear-example'])get(id)?.addEventListener('click',cancel);
picker.addEventListener('change',async()=>{
  const file=picker.files[0];
  if(!file)return;
  picker.value='';
  field.dispatchEvent(new Event('input',{bubbles:true}));
  const token=++version;
  run.disabled=true;
  status.textContent='Reading local JSON…';
  try{
    if(file.size>5242880)throw Error('Use a JSON file up to 5 MiB.');
    const bytes=await file.arrayBuffer();
    if(token!==version)return;
    const info=inventory(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    field.value=info.rows;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Loaded inline paths only. Skipped referenced Path Items: '+info.refs+
      '. Operations whose callbacks were not inspected: '+info.callbacks+
      '. Webhooks section skipped: '+(info.webhooks?'yes':'not present')+'. Select Run to compare this inventory.';
  }catch(e){
    if(token===version)status.textContent=(e instanceof DOMException||e instanceof TypeError?'Cannot read as UTF-8 JSON.':e.message)+' Previous rows kept. Edit them or choose a new file before running.';
  }
});
picker.disabled=false;
})();
