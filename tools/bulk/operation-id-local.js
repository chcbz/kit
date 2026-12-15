'use strict';
(()=>{
const methods=['get','put','post','delete','options','head','patch','trace'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function inventory(text,pathsOnly=false){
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
  if(!object(doc)||typeof doc.openapi!=='string'||!/^3\.[01]\.\d+$/.test(doc.openapi))
    throw Error('Expected OpenAPI 3.0 or 3.1 JSON.');
  if(pathsOnly){
    if(!object(doc.paths))throw Error('Expected a paths object.');
    const paths=Object.keys(doc.paths).filter(k=>!k.startsWith('x-'));
    if(!paths.length||paths.length>1000)throw Error('Expected 1 to 1,000 path keys.');
    for(const path of paths){
      if(!path.startsWith('/')||/[\s?#\u0000-\u001f\u007f]/.test(path)||path.length>2000)
        throw Error('Use paths starting with / without whitespace, query or fragment, up to 2,000 characters each.');
    }
    const rows=paths.join('\n');
    if(rows.length>160000)throw Error('Split the inventory: maximum 160,000 path characters.');
    return {rows,count:paths.length};
  }
  const supportsHooks=doc.openapi.startsWith('3.1.');
  if(Object.hasOwn(doc,'webhooks')&&(!supportsHooks||!object(doc.webhooks)))
    throw Error('A webhooks object requires OpenAPI 3.1.');
  if(!object(doc.paths)&&!(supportsHooks&&!Object.hasOwn(doc,'paths')&&object(doc.webhooks)))
    throw Error('Expected paths or an OpenAPI 3.1 webhooks object.');
  const rows=[];
  let size=1,refs=0,callbacks=0,callbackRefs=0,callbackOps=0,hookOps=0;
  function visit(item,location,kind,depth){
    if(depth>16)throw Error('More than 16 nested callbacks. Split the inventory.');
    if(!object(item))throw Error('Expected a Path Item object.');
    if(Object.hasOwn(item,'$ref')){refs++;return;}
    for(const method of methods){
      if(!Object.hasOwn(item,method))continue;
      const op=item[method];
      if(!object(op)||Object.hasOwn(op,'$ref'))throw Error('Expected an inline Operation object.');
      const id=Object.hasOwn(op,'operationId')?op.operationId:null;
      if(Object.hasOwn(op,'operationId')&&typeof id!=='string')throw Error('An explicit operationId must be a string.');
      const label=method.toUpperCase()+' '+location;
      const row=[label,id];
      size+=JSON.stringify(row).length+1;
      if(size>100000||rows.length>=1000)throw Error('Split the inventory: maximum 1,000 operations and 100,000 inventory characters.');
      rows.push(row);
      if(kind==='callback')callbackOps++;
      if(kind==='webhook')hookOps++;
      if(!Object.hasOwn(op,'callbacks'))continue;
      callbacks++;
      if(!object(op.callbacks))throw Error('Expected a callbacks map.');
      for(const [name,cb] of Object.entries(op.callbacks)){
        if(!object(cb))throw Error('Expected a Callback object.');
        if(Object.hasOwn(cb,'$ref')){callbackRefs++;continue;}
        let index=0;
        for(const [expression,child] of Object.entries(cb)){
          if(expression.startsWith('x-'))continue;
          // Never evaluate or copy callback expressions into the operation labels.
          visit(child,'callback '+name+' #'+(++index)+' of '+label,'callback',depth+1);
        }
      }
    }
  }
  for(const [path,item] of Object.entries(doc.paths||{})){
    if(path.startsWith('x-'))continue;
    if(!path.startsWith('/'))throw Error('Expected a path starting with /.');
    visit(item,path,'path',0);
  }
  for(const [name,item] of Object.entries(doc.webhooks||{}))
    visit(item,'webhook '+name,'webhook',0);
  if(!rows.length)throw Error('No inline operations found. Resolve Path Item references separately.');
  return {rows:JSON.stringify(rows),refs,callbacks,callbackRefs,callbackOps,hookOps};
}
if(typeof module==='object'&&module.exports){module.exports=inventory;return;}
const get=id=>document.getElementById(id),picker=get('oas-file'),status=get('oas-status'),pathsOnly=!!get('f-paths'),field=get(pathsOnly?'f-paths':'f-rows'),run=get('tool-run');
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
    const info=inventory(new TextDecoder('utf-8',{fatal:true}).decode(bytes),pathsOnly);
    field.value=info.rows;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent=pathsOnly?'Path keys: '+info.count+'. Select Run to compare the templates.':'Inline callback operations: '+info.callbackOps+'. Webhook operations: '+info.hookOps+
      '. Skipped referenced Path Items: '+info.refs+'. Skipped callback references: '+info.callbackRefs+
      '. Select Run to compare this inventory.';
  }catch(e){
    if(token===version)status.textContent=(e instanceof DOMException||e instanceof TypeError?'Cannot read as UTF-8 JSON.':e.message)+' Previous rows kept. Edit them or choose a new file before running.';
  }
});
picker.disabled=false;
})();
