'use strict';
const fs=require('node:fs'),vm=require('node:vm');
// Execute only the two repository-owned scripts, never code from an input HTML file.
const root=require('node:path').resolve(__dirname,'../public')+'/', noop=()=>{},site='https://kit.chcbz.net';
function compile(name,args){
 const js=fs.readFileSync(__dirname+'/../portal/'+name+'.js','utf8');
 if(js!==fs.readFileSync(root+'portal-assets/'+name+'.js','utf8'))throw Error('Stale deployed asset: '+name);
 return vm.compileFunction(js,args,{filename:name+'.js'});
}
const parent=compile('tool-analytics-v1',['document','location','localStorage','navigator']);
const relay=compile('tool-analytics-frame-v1',['window','document']);
function events(url,id,mode=''){
 const result={events:[],frames:0};
 let onLoad,receive;
 const win={parent:{},addEventListener(type,fn){if(type==='message')receive=fn}};
 const doc={createElement:()=>({}),head:{append:noop}};
 relay(win,doc);
 const frame={setAttribute:noop,addEventListener(type,fn){if(type==='load')onLoad=fn},
  contentWindow:{postMessage(data,origin){
   if(origin!=='https://metrics.chcbz.net')throw Error(origin);
   receive({origin:site,source:win.parent,data});
  }}};
 const page={dataset:{kitId:id},addEventListener:noop,querySelector:()=>null,querySelectorAll:()=>[],
  append(f){
   if(f!==frame||f.src!=='https://metrics.chcbz.net/kit/tool-analytics-frame-v1.html')throw Error('Unexpected relay');
   result.frames++;onLoad();
  }};
 parent({querySelector:()=>page,createElement:()=>frame,getElementById:()=>null,referrer:''},
  new URL(url),{getItem:()=>mode==='deny'?'deny':null},{doNotTrack:mode==='dnt'?'1':'0',globalPrivacyControl:mode==='gpc'});
 result.events=(win.dataLayer||[]).filter(x=>x[0]==='event').map(x=>[x[1],x[2].page_location,x[2].kit_entry]);
 return result;
}

// Exercise the parent and relay together without loading GA or sending events.
const entries=JSON.parse(fs.readFileSync(0,'utf8'));
// Existing intentional exceptions from build-bulk.cjs, also tested on invitation links.
const excluded=new Set([
 '/tools/atom-archive-previous-chain-review/#archive-xml-base',
 '/tools/iiif-image-output-limit-check/#maintenance-workflow',
 '/tools/woo-flat-rate-class-coverage/#maintenance-workflow',
]);
const failed=[];
for(const [url,id] of Object.entries(entries)){
 const {origin,pathname}=new URL(url);
 if(origin!==site||pathname!=='/tools/'+id+'/')throw Error('Unexpected route '+url);
 const view=events(url,id);
 if(excluded.has(url.slice(site.length))){
  if(view.frames)throw Error('Unmeasured bookmark opened a relay: '+url);
  continue;
 }
 if(view.frames!==1||view.events.length!==1||view.events[0][0]!=='page_view'||view.events[0][1]!==site+pathname){
  failed.push(url);
 }
 const invalid=new URL(url);
 invalid.searchParams.append('unknown','private');
 if(events(invalid,id).frames)throw Error('Unexpected private query accepted: '+url);
 invalid.search='';invalid.hash='unknown-private-fragment';
 if(events(invalid,id).frames)throw Error('Unexpected private fragment accepted: '+url);
 for(const pref of ['dnt','gpc','deny']){
  if(events(url,id,pref).frames)throw Error('Privacy setting ignored: '+pref+' '+url);
 }
}
process.stdout.write(JSON.stringify(failed));
