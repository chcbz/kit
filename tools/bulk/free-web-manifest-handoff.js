(() => {
'use strict';
const spec='https://www.w3.org/TR/appmanifest/',pack=[];globalThis.KitPack=pack;
function add(id,title,zh,desc,zhDesc,anchor,label,example,run,expected){
 pack.push({id,title,zh,desc,zhDesc,evidence:[spec+'#'+anchor],fields:[['data',label,JSON.stringify(example,null,2),'area']],run({data}){if(!String(data).trim()||data.length>48000)throw Error('Paste JSON within 48,000 characters.');return run(obj(JSON.parse(data)));},expected});
}
function obj(x){if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Provide a JSON object.');return x;}
function arr(x){if(!Array.isArray(x)||x.length>500)throw Error('Provide a JSON array of up to 500 values.');return x;}
function parsed(x,base){if(typeof x!=='string'||!x)return null;try{const u=new URL(x,base);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}}
function need(x,base){const u=parsed(x,base);if(!u)throw Error('Provide an HTTP(S) URL without credentials.');return u;}
const inside=(target,scope)=>target.origin===scope.origin&&target.pathname.startsWith(scope.pathname);
const modes=['fullscreen','standalone','minimal-ui','browser'];
const orientations=['any','natural','landscape','landscape-primary','landscape-secondary','portrait','portrait-primary','portrait-secondary'];
const own=(x,k)=>Object.hasOwn(x,k);
function id(start,value){const u=parsed(value,start.origin),selected=u&&u.origin===start.origin?u:new URL(start.href);selected.hash='';return selected.href;}
function lines(a){return a.slice(0,60).join('\n')+(a.length>60?'\nOnly the first 60 rows are shown.':'');}
function purpose(v){
 if(typeof v!=='string')return {tokens:['any'],status:'default_any'};
 const tokens=[...new Set(v.split(/[\t\n\f\r ]+/).filter(t=>['any','maskable','monochrome'].includes(t)))];
 return {tokens,status:tokens.length?'retained':'no_recognized_purpose'};
}
function iconPurposeInput(data,requireIcons=false){
 if(typeof data!=='string'||!data.trim()||data.length>48000)throw Error('Paste JSON within 48,000 characters.');
 const x=obj(JSON.parse(data));
 if(!own(x,'icons')){
  if(requireIcons)throw Error('The file does not declare a top-level icons array. Paste a single icon object instead if that is what you want to check.');
  return {single:purpose(x.purpose)};
 }
 return {rows:arr(x.icons).map((icon,i)=>({position:i+1,
  ...(icon&&typeof icon==='object'&&!Array.isArray(icon)?purpose(icon.purpose):{tokens:[],status:'not_icon_object'})
 }))};
}
add('web-manifest-start-url-resolution','Web manifest start_url resolution','Web Manifest 启动 URL 解析','Resolve start_url relative to the manifest location, then check against the owner document origin. Reports the default when the candidate fails.','按清单地址解析 start_url，并检查所属文档的源，候选失败时报告回退。','start_url-member','Object with document, manifest and optional start_url',{document:'https://app.example/web/install',manifest:'https://cdn.example/app.webmanifest',start_url:'/start'},x=>{
 const doc=need(x.document);
 function resolve(base,value,label){
  const manifest=need(base);
  const u=parsed(value,manifest);
  const reason=typeof value!=='string'||!value?'Missing, empty or non-string start_url.':
   !u?'Invalid or unsupported URL. Use HTTP(S) without credentials.':
   u.origin!==doc.origin?'Different origin: '+u.origin+' does not match '+doc.origin+'.':'Same origin as the document.';
  const ok=u&&u.origin===doc.origin;
  const href=ok?u.href:doc.href;
  return {href,text:label+href+(ok?'':' (document fallback)')+'.\n'+reason};
 }
 const current=resolve(x.manifest,x.start_url,'Effective start URL: ');
 if(!own(x,'next_manifest')&&!own(x,'next_start_url'))return current.text;
 const next=resolve(own(x,'next_manifest')?x.next_manifest:x.manifest,
                    own(x,'next_start_url')?x.next_start_url:x.start_url,'Proposed effective start URL: ');
 return current.text+'\n'+next.text+'\nEffective launch URL '+(next.href===current.href?'unchanged.':'changed.');
},'Effective start URL: https://app.example/web/install (document fallback).\nDifferent origin: https://cdn.example does not match https://app.example.');
add('web-manifest-effective-scope-preview','Web manifest effective scope preview','Web Manifest 生效导航范围预览','Resolve a proposed scope against the manifest URL and test the processed start URL; show its directory fallback if necessary.','基于清单 URL 解析 scope，以已处理的启动 URL 检查是否匹配，必要时显示目录回退。','scope-member','Object with manifest, processed start URL and optional raw scope',{manifest:'https://app.example/assets/app.webmanifest',start:'https://app.example/shop/index?launch=1',scope:'/assets/'},x=>{const m=need(x.manifest),s=need(x.start),scope=parsed(x.scope,m);if(scope){scope.search='';scope.hash='';}const keep=scope&&inside(s,scope);return 'Effective scope: '+(keep?scope.href:new URL('.',s).href+' (start directory fallback)')+'.';},'Effective scope: https://app.example/shop/ (start directory fallback).');
add('web-manifest-navigation-prefix-boundary','Web manifest navigation prefix boundary','Web Manifest 导航前缀边界核对','Test which links remain in an already processed scope, including surprising path-prefix matches without a trailing slash.','检查链接是否仍在既定 scope 内，特别是没有末尾斜线时的意外前缀匹配。','dfn-within-scope','Object with processed scope URL and targets (relative to scope or absolute)',{scope:'https://app.example/shop',targets:['/shop/item','/shopping','https://cdn.example/shop']},x=>{
 const original=need(x.scope),targets=arr(x.targets);
 if(!targets.length)throw Error('Give one or more targets.');
 const next=own(x,'compareScope')?need(x.compareScope):null;
 const describe=(u,scope)=>{
  if(!inside(u,scope))return 'out of scope';
  const prefix=!scope.pathname.endsWith('/')&&u.pathname!==scope.pathname&&!u.pathname.startsWith(scope.pathname+'/');
  return prefix?'in scope (prefix-only match)':'in scope';
 };
 let lost=0,gained=0;
 const rows=targets.map(t=>{
  const u=need(t,original),before=describe(u,original);
  if(!next)return u.href+': '+before+'.';
  if(inside(u,original)!==inside(u,next)){
   if(inside(u,next))gained++;else lost++;
  }
  return u.href+': '+before+' → '+describe(u,next)+'.';
 });
 return (next?'Targets: '+targets.length+'; left scope: '+lost+'; entered scope: '+gained+'; unchanged membership: '+(targets.length-lost-gained)+'.\n':'')+lines(rows);
},'https://app.example/shop/item: in scope.\nhttps://app.example/shopping: in scope (prefix-only match).\nhttps://cdn.example/shop: out of scope.');
const scopeTrial=(scope,compareScope)=>({data:JSON.stringify({
 scope:'https://app.example'+scope,compareScope:'https://app.example'+compareScope,
 targets:['/shop/item','/shopping','/shop','https://cdn.example/shop']
},null,2)});
const scopeTrials={scopeSlash:scopeTrial('/shop','/shop/'),scopeWiden:scopeTrial('/shop/','/shop')};
Object.assign(pack.at(-1),{
 quickDemos:scopeTrials,
 isFictionalRun({data}){
  const normalized=JSON.stringify(JSON.parse(data));
  return [this.fields[0][2],...Object.values(scopeTrials).map(x=>x.data)].some(v=>JSON.stringify(JSON.parse(v))===normalized);
 }
});
add('web-manifest-install-id-migration','Web manifest install ID migration check','Web Manifest 安装标识迁移核对','Compare effective application identities for old and new manifests. Use processed start URLs; the manifest host or path is not the ID base.','比较新旧清单的有效应用标识。输入已处理的启动 URL，清单自身的路径不作 ID 基准。','id-member','Old and new {start,id} records, omitting id when absent',{old:{start:'https://app.example/app/#welcome'},new:{start:'https://app.example/new/',id:'/app/'}},x=>{const a=obj(x.old),b=obj(x.new),p=id(need(a.start),a.id),q=id(need(b.start),b.id);return 'Old: '+p+'\nNew: '+q+'\n'+(p===q?'Identity preserved.':'Different install identities.');},'Old: https://app.example/app/\nNew: https://app.example/app/\nIdentity preserved.');
add('web-manifest-shortcut-target-coverage','Web manifest shortcut target coverage','Web Manifest 快捷方式地址覆盖检查','Review base shortcut names and URLs against the processed navigation scope. Does not process localized names or icons.','核对基础快捷方式名称及 URL 是否符合已处理导航范围，不处理本地化名称和图标。','dfn-process-the-shortcuts-member','Object with manifest, processed scope and shortcuts array',{manifest:'https://app.example/shop/app.webmanifest',scope:'https://app.example/shop/',shortcuts:[{name:'Orders',url:'orders'},{name:'Account',url:'/account'}]},x=>{const m=need(x.manifest),s=need(x.scope),a=arr(x.shortcuts);if(!a.length)throw Error('Give at least one shortcut.');return lines(a.map((entry,i)=>{const e=obj(entry),u=parsed(e.url,m);return 'Shortcut '+(i+1)+': '+(typeof e.name!=='string'||!e.name.trim()?'no nonempty name':!u?'invalid target':!inside(u,s)?'outside scope':'in scope')+'.';}));},'Shortcut 1: in scope.\nShortcut 2: outside scope.');
add('web-manifest-display-mode-fallback','Web manifest display mode fallback','Web Manifest 显示模式回退预览','Walk the standard display fallback chain with supplied browser capabilities. Does not account for extensions, active UI mode, or OS behavior.','基于提供的浏览器能力遍历标准回退链，不考察扩展、实际界面模式或系统行为。','dfn-fallback-chain','Object with display and supported display modes',{display:'fullscreen',supported:['minimal-ui','browser']},x=>{const p=modes.includes(x.display)?x.display:'browser',a=arr(x.supported);if(a.some(v=>!modes.includes(v)))throw Error('Use standard display mode names.');const chain=modes.slice(modes.indexOf(p)),chosen=chain.find(v=>v==='browser'||a.includes(v));return 'Chain: '+chain.join(' → ')+'. Chosen: '+chosen+'.';},'Chain: fullscreen → standalone → minimal-ui → browser. Chosen: minimal-ui.');
add('web-manifest-orientation-token-review','Web manifest orientation token review','Web Manifest 屏幕方向值核对','Check the requested default orientation token and show which invalid or absent values leave orientation unspecified. Does not simulate device locks.','核对默认方向值，指出无效或缺失项不指定方向，不模拟实际设备锁定。','orientation-member','Object with optional orientation',{orientation:'portrait-secondary'},x=>orientations.includes(x.orientation)?'Valid requested orientation: '+x.orientation+'.':'No valid default orientation specified.','Valid requested orientation: portrait-secondary.');
pack.push({
 id:'web-manifest-icon-purpose-token-review',
 title:'Web manifest icon purpose token review',zh:'Web Manifest 图标用途标记核对',
 desc:'Open a saved Web App Manifest or paste one icon to see which purpose tokens are retained, default to any, or cause rejection by the purpose step.',
 zhDesc:'本地打开 Web App Manifest 或粘贴单个图标，核对哪些用途标记被保留、回退为 any 或在用途处理时被拒绝。',
 evidence:[spec+'#purpose-member'],
 fields:[['data','Manifest JSON with icons, or a single icon object',JSON.stringify({purpose:'maskable other any maskable'},null,2),'area']],
 expected:'Processed purposes: maskable, any.',
 iconPurposeExample:{data:JSON.stringify({name:'Fictional app',icons:[
  {src:'default.png'},{src:'proof.png',purpose:'maskable any maskable'},
  {src:'rejected.png',purpose:'MASKABLE other'},{src:'fallback.png',purpose:null}
 ]},null,2)},
 validateJsonFile(_key,data){iconPurposeInput(data,true);},
 normalizeExample(key,value){try{return JSON.stringify(JSON.parse(value));}catch{return value;}},
 run({data}){
  const {single,rows}=iconPurposeInput(data);
  if(single)return single.tokens.length?'Processed purposes: '+single.tokens.join(', ')+(single.status==='default_any'?' (default).':'.'):'No recognized purposes; this image is ignored.';
  const count=status=>rows.filter(row=>row.status===status).length;
  const summary=['Top-level icons: '+rows.length,'Explicit recognized purposes: '+count('retained'),
   'Default any: '+count('default_any'),'Rejected by purpose step: '+count('no_recognized_purpose'),
   'Not icon objects: '+count('not_icon_object')];
  if(rows.length)summary.push(lines(rows.map(({position,tokens,status})=>{
   const result=tokens.length?tokens.join(', ')+(status==='default_any'?' (default)':''):
    status==='not_icon_object'?'not an icon object':'no recognized purposes';
   return 'Icon '+position+': '+result;
  })));
  return summary.join('\n');
 },
 reviewCsv({data}){
  const {single,rows}=iconPurposeInput(data);
  return ['position,purpose_status,processed_purposes',...(rows??[{position:1,...single}]).map(({position,status,tokens})=>
   [position,status,tokens.join(' ')].join(','))].join('\r\n')+'\r\n';
 }
});
add('web-manifest-maskable-artwork-bounds','Maskable icon artwork safe-zone bounds','Maskable 图标关键图形安全区','Check whether a supplied artwork rectangle is fully inside the manifest maskable safe circle. It does not inspect image pixels or assume corners contain artwork.','判断粘贴的关键图形矩形是否整体位于安全圆内，不读取像素，也不假定角落一定有图形。','icons-with-maskable-purpose','Object with width, height, left, top, right and bottom pixel coordinates',{width:100,height:100,left:20,top:20,right:80,bottom:80},x=>{const a=['width','height','left','top','right','bottom'].map(k=>x[k]);if(a.some(v=>!Number.isSafeInteger(v)||v<0||v>100000))throw Error('Use pixel integers in 0..100000.');const [w,h,l,t,r,b]=a;if(!(w&&h&&l<r&&t<b&&r<=w&&b<=h))throw Error('Use a positive artwork rectangle inside the image.');
 // Work in doubled edge coordinates: the mask radius is 2/5 of the short side.
 const side=Math.min(w,h),limit=16*side**2;
 const fits=(x,y,right,bottom)=>{
  const dx=Math.max(Math.abs(2*x-w),Math.abs(2*right-w));
  const dy=Math.max(Math.abs(2*y-h),Math.abs(2*bottom-h));
  return 25*(dx*dx+dy*dy)<=limit;
 };
 const intro='Safe radius: '+(2*side/5)+' px. Artwork rectangle ';
 if(fits(l,t,r,b))return intro+'fits.';
 const outside=intro+'extends outside the safe circle. ';
 function centered(width,height){
  const left=Math.floor((w-width)/2),top=Math.floor((h-height)/2);
  if(fits(left,top,left+width,top+height))
   return 'left '+left+', top '+top+', right '+(left+width)+', bottom '+(top+height)+'.';
 }
 const move=centered(r-l,b-t);
 if(move)return outside+'Move without resizing: '+move;
 const width=r-l,height=b-t,long=Math.max(width,height);
 if(width!==height){
  // For an integer long edge, round the short edge outward. Nearest-centre
  // corner distance never decreases as either integer span grows.
  const size=n=>[Math.ceil(n*width/long),Math.ceil(n*height/long)];
  let lo=0,hi=long;
  while(hi-lo>1){
   const mid=Math.floor((hi+lo)/2);
   if(centered(...size(mid)))lo=mid;
   else hi=mid;
  }
  if(lo){
   const [cw,ch]=size(lo);
   return outside+'Moving alone cannot fit this box. Preserve the aspect ratio and fit inside '+cw+' × '+ch+' px: '+centered(cw,ch)+' The shorter edge is rounded up for clearance. Do not stretch the artwork.';
  }
 }
 // A square cannot have a diagonal larger than the diameter. Try integer
 // edges nearest the center, accounting for odd image and box dimensions.
 for(let n=Math.floor(Math.sqrt(limit/50));n>0;n--){
  const box=centered(n,n);
  if(box)return outside+'Moving alone cannot fit this box. Scale proportionally inside a '+n+' × '+n+' px square: '+box;
 }
 return outside+'No whole-pixel square fits. Use a larger canvas.';
},'Safe radius: 40 px. Artwork rectangle extends outside the safe circle. Moving alone cannot fit this box. Scale proportionally inside a 56 × 56 px square: left 22, top 22, right 78, bottom 78.');
const maskBox=pack.at(-1),maskDemo=(left,top,right,bottom)=>({data:JSON.stringify({width:512,height:512,left,top,right,bottom},null,2)});
maskBox.quickDemos={maskMove:maskDemo(0,0,240,240),maskShrink:maskDemo(106,106,406,406),maskFit:maskDemo(112,112,400,400)};
maskBox.isFictionalRun=({data})=>{
 try{
  const x=obj(JSON.parse(data));
  return Object.values(maskBox.quickDemos).some(d=>Object.entries(JSON.parse(d.data)).every(([k,v])=>x[k]===v));
 }catch{return false;}
};
add('web-manifest-icon-source-url-resolution','Web manifest icon source URL resolution','Web Manifest 图标源地址解析','Resolve supplied icon src values relative to the manifest. Flag sources outside this HTTP(S) readback’s scope; permissions and file availability are not tested.','按清单地址解析图标 src；提示非 HTTP(S) 或无法解析的地址，不测试权限和文件。','processing-image-resources','Object with manifest URL and icons array containing src',{manifest:'https://app.example/assets/app.webmanifest',icons:[{src:'icon.png'},{src:'/shared/logo.svg'},{}]},x=>{const m=need(x.manifest),a=arr(x.icons);if(!a.length)throw Error('Give at least one icon record.');return lines(a.map((v,i)=>{const e=obj(v),u=parsed(e.src,m);return 'Icon '+(i+1)+': '+(u?u.href:own(e,'src')?'invalid or unsupported URL':'src missing');}));},'Icon 1: https://app.example/assets/icon.png\nIcon 2: https://app.example/shared/logo.svg\nIcon 3: src missing');
const moveFixture={before:'https://app.example/demo/site.webmanifest',after:'https://app.example/demo/config/site.webmanifest',icons:[
 {src:'icon-192.png'},{src:'icon-512.png'},{src:'icon-maskable-512.png'},{src:'/shared/logo.svg'}
]};
const moveSummary='Changed: 3. Unchanged: 1. Unresolved: 0.';
add('web-manifest-icon-relocation-review','PWA manifest move: icon URL before/after','PWA 清单迁移前后图标地址核对','Compare where the same icons[].src values resolve before and after moving a web app manifest. See changed targets without fetching any files.','用同一组 icons[].src 比较清单移位前后的图标地址，不发起文件请求。','processing-image-resources','JSON object with before and after manifest URLs and one shared icons array',moveFixture,x=>{
 const before=need(x.before),after=need(x.after),icons=arr(x.icons);
 if(!icons.length||icons.length>60)throw Error('Provide 1 to 60 icon records.');
 let changed=0,unchanged=0,unresolved=0;
 const results=icons.map((entry,i)=>{
  const prefix='Icon '+(i+1)+': ',e=entry&&typeof entry==='object'&&!Array.isArray(entry)?entry:null;
  if(!e||!own(e,'src')){unresolved++;return prefix+(e?'src missing':'not an icon object');}
  const a=parsed(e.src,before),b=parsed(e.src,after);
  if(!a||!b){unresolved++;return prefix+'invalid or unsupported URL';}
  if(a.href===b.href){unchanged++;return prefix+'unchanged — '+a.href;}
  changed++;return prefix+'changed — '+a.href+' → '+b.href;
 });
 return ['Changed: '+changed+'. Unchanged: '+unchanged+'. Unresolved: '+unresolved+'.',...results].join('\n');
},[
 moveSummary,
 ...moveFixture.icons.slice(0,3).map(({src},i)=>'Icon '+(i+1)+': changed — https://app.example/demo/'+src+' → https://app.example/demo/config/'+src),
 'Icon 4: unchanged — https://app.example/shared/logo.svg'
].join('\n'));
pack.at(-1).evidence.push('https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/icons#src');
const shareFixture={
 share_target:{action:'/receive',method:'POST',enctype:'multipart/form-data',params:{files:[{name:'records',accept:['text/csv','.csv']}]} }
};
const shareScope='Static file-share check only; no request, upload, MIME validation, or installed-app test.';
const shareReference='https://developer.chrome.com/docs/capabilities/web-apis/web-share-target#accepting_files';
const stringValue=x=>typeof x==='string'&&x.trim().length>0&&x.length<=2048;
const asciiLower=x=>typeof x==='string'?x.replace(/[A-Z]/g,c=>c.toLowerCase()):'';
pack.push({
 id:'web-manifest-share-target-file-field-check',title:'Web Share Target file form field check',zh:'PWA 分享接收文件字段核对',
 desc:'Compare Web App Manifest share_target file fields with the name read by your handler. Check POST and multipart/form-data without uploading, fetching or testing installability.',
 zhDesc:'核对 Web App 清单 share_target 的文件字段与接收代码取值名，并检查 POST 和 multipart/form-data。不上传、不请求接收端、不检测安装。',
 evidence:[shareReference,'https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target#receiving_shared_files'],
 fields:[['data','Full Web App Manifest JSON (only share_target is used)',JSON.stringify(shareFixture,null,2),'area'],
         ['expectedField','Exact field name read by your receiver (optional)','file','text']],
 run({data,expectedField}){
   if(typeof data!=='string'||!data.trim()||data.length>48000)throw Error('Paste JSON within 48,000 characters.');
   if(expectedField!==''&&!stringValue(expectedField))throw Error('Provide one nonblank receiver field name, or leave it empty.');
   const manifest=obj(JSON.parse(data));
   if(!own(manifest,'share_target'))return 'No share_target declared. No file share configuration to compare.\n'+shareScope;
   const target=obj(manifest.share_target),params=obj(target.params);
   const notes=[];
   if(!stringValue(target.action))notes.push('No nonblank action string (route not verified).');
   if(asciiLower(target.method)!=='post')notes.push('File sharing requires method POST.');
   if(asciiLower(target.enctype)!=='multipart/form-data')notes.push('File sharing requires explicit multipart/form-data.');
   const entries=own(params,'files')?(Array.isArray(params.files)?params.files:[params.files]):[];
   if(entries.length>64)throw Error('Provide at most 64 file field declarations.');
   if(!entries.length)notes.push('No params.files entries declared.');
   const matches=[],positionsByName=new Map();
   entries.forEach((entry,i)=>{
     const pos=i+1,accept=entry?.accept;
     if(!stringValue(entry?.name)){notes.push('File entry '+pos+': missing or unusable name.');return;}
     if(!(stringValue(accept)||Array.isArray(accept)&&accept.length>0&&accept.length<=128&&accept.every(stringValue)))
       notes.push('File entry '+pos+': provide an accept string or nonempty list of strings.');
     if(expectedField===entry.name)matches.push(pos);
     const positions=positionsByName.get(entry.name)||[];
     positions.push(pos);positionsByName.set(entry.name,positions);
   });
   for(const positions of positionsByName.values())if(positions.length>1)
     notes.push('Repeated file field name at positions '+positions.join(', ')+': confirm the receiver expects this.');
   return ['Declared file entries: '+entries.length+'.',
     expectedField===''?'No receiver field supplied.':matches.length
       ?'Receiver field matches file entries at positions '+matches.join(', ')+'.'
       :'Receiver field does not exactly match any declared file name.',
     'Manifest review notes: '+notes.length+'.',...notes,shareScope].join('\n');
 },
 expected:'Declared file entries: 1.\nReceiver field does not exactly match any declared file name.\nManifest review notes: 0.\n'+shareScope
});
const openWithFixture={file_handlers:[{action:'/open',accept:{'text/csv':['.csv'],'application/json':['.json']}}]};
const tokenPattern=/^\.[a-z0-9][a-z0-9_+-]*(?:\.[a-z0-9][a-z0-9_+-]*)*$/i;
const mimePattern=/^[\w!#$&^.+-]+\/(?:[\w!#$&^.+-]+|\*)$/;
const openWithScope='Explicit extension tokens only; unspecified picker types, MIME matching, import support, and OS Open with registration are not determined.';
const pickerFixture='.csv,.html,text/plain';
pack.push({
 id:'web-manifest-open-with-extension-drift',title:'PWA Open with extension drift check',zh:'PWA 系统打开与导入扩展名差异',
 desc:'Compare explicit extensions in Web App Manifest file_handlers with the in-app file picker accept list. Find picker-only or manifest-only declarations without installing, opening files or testing the OS.',
 zhDesc:'比较 Web App Manifest file_handlers 与应用内文件选择器 accept 的显式扩展名，找出仅在一侧出现的声明。不安装、不读取业务文件、不检测系统注册。',
 evidence:['https://developer.chrome.com/docs/capabilities/web-apis/file-handling#the_declarative_part_of_the_file_handling_api'],
 fields:[['data','Web App Manifest JSON',JSON.stringify(openWithFixture,null,2),'area'],
         ['picker','File picker accept value, without the HTML attribute quotes',pickerFixture,'text']],
 normalizeExample(key,value){
   if(key==='data')try{return JSON.stringify(JSON.parse(value));}catch{return value;}
   return String(value).split(',').map(s=>s.trim().toLowerCase()).filter(Boolean).sort().join(',');
 },
 run({data,picker}){
   if(typeof data!=='string'||!data.trim()||data.length>48000)throw Error('Paste manifest JSON within 48,000 characters.');
   if(typeof picker!=='string'||picker.length>16000)throw Error('Paste a picker accept value within 16,000 characters.');
   const tokens=picker.split(',').map(x=>x.trim()).filter(Boolean), chosen=new Set(), declared=new Set();
   let skipped=0;
   if(tokens.length>256)throw Error('Provide at most 256 picker tokens.');
   function extension(value){
     return typeof value==='string'&&value===value.trim()&&value.length<=64&&tokenPattern.test(value);
   }
   for(const t of tokens){
     if(extension(t))chosen.add(asciiLower(t));
     else if(mimePattern.test(t))skipped++;
     else throw Error('Picker accept must contain comma-separated extensions or MIME tokens, without HTML quotes.');
   }
   if(!chosen.size)throw Error('No explicit picker extensions to compare. MIME tokens alone do not specify an extension list.');
   const manifest=obj(JSON.parse(data)), handlers=own(manifest,'file_handlers')?manifest.file_handlers:[];
   if(!Array.isArray(handlers)||handlers.length>64)throw Error('file_handlers must be an array of up to 64 entries.');
   let total=0;
   for(const [i,entry] of handlers.entries()){
     const accept=Object.values(obj(obj(entry).accept));
     for(const list of accept){
       if(!Array.isArray(list))throw Error('Handler '+(i+1)+' accept values must be extension arrays.');
       for(const value of list){
         if(++total>512)throw Error('Provide at most 512 manifest extension tokens.');
         if(!extension(value))throw Error('Handler '+(i+1)+' has an unsupported extension token. Use a leading dot and ASCII extension characters.');
         declared.add(asciiLower(value));
       }
     }
   }
   const common=[...chosen].filter(x=>declared.has(x)).sort();
   const pickerOnly=[...chosen].filter(x=>!declared.has(x)).sort();
   const manifestOnly=[...declared].filter(x=>!chosen.has(x)).sort();
   const row=(label,values)=>label+' ('+values.length+'): '+(values.join(', ')||'none')+'.';
   return [!own(manifest,'file_handlers')?'No file_handlers member.':'File handler entries: '+handlers.length+'.',
     row('Shared',common),row('Picker only',pickerOnly),row('Manifest only',manifestOnly),
     'Picker MIME tokens not compared: '+skipped+'.',openWithScope].join('\n');
 },
 expected:['File handler entries: 1.','Shared (1): .csv.','Picker only (1): .html.','Manifest only (1): .json.',
   'Picker MIME tokens not compared: 1.',openWithScope].join('\n')
});
const launchModes=['navigate-new','navigate-existing','focus-existing','auto'];
const launchScope='Static manifest readback under the same assumed mode support. Does not detect installed cache, link capture, browser support, or runtime launch handling.';
const launchSaved={name:'Fictional order desk'};
const launchReleased={name:'Fictional order desk',launch_handler:{client_mode:['focus-existing','navigate-existing','auto']}};
function parseLaunchManifest(data,label){
 if(typeof data!=='string'||!data.trim()||data.length>48000)
  throw Error(label+': paste a JSON manifest within 48,000 characters.');
 let value;
 try{value=obj(JSON.parse(data));}
 catch{throw Error(label+': provide one valid JSON manifest object.');}
 return value;
}
function manifestLaunchMode(value,supported){
 if(!own(value,'launch_handler'))return {mode:'auto',reason:'no launch_handler'};
 const h=value.launch_handler;
 if(!h||typeof h!=='object'||Array.isArray(h))return {mode:'auto',reason:'launch_handler is not an object'};
 if(!own(h,'client_mode'))return {mode:'auto',reason:'no client_mode'};
 const raw=h.client_mode;
 if(typeof raw!=='string'&&!Array.isArray(raw))return {mode:'auto',reason:'client_mode is not a string or array'};
 if(!Array.isArray(raw))return supported.has(raw)?{mode:raw,reason:'supported string'}:{mode:'auto',reason:'unsupported string'};
 const position=raw.findIndex(mode=>typeof mode==='string'&&supported.has(mode));
 return position===-1?{mode:'auto',reason:'no supported entry'}:
  {mode:raw[position],reason:'first supported entry at position '+(position+1)};
}
pack.push({
 id:'web-manifest-launch-handler-drift-review',
 title:'PWA installed vs. deployed launch handler drift',zh:'PWA 已安装与已部署启动方式差异',
 desc:'Compare saved and deployed web manifests under the same assumed browser modes. See which launch_handler.client_mode wins in each version and whether it changed, without installing or looking up either manifest.',
 zhDesc:'在相同的浏览器模式假设下比较保存的与已部署的 Web Manifest。核对两份清单会选中哪个 launch_handler.client_mode；不安装、不查询两个清单的来源。',
 evidence:['https://github.com/WICG/web-app-launch/blob/9d76333c794ac842841f5a149a533afe2309c05d/index.html#L241-L277','https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/launch_handler'],
 fields:[['saved','Saved manifest JSON used as the installed-copy baseline',JSON.stringify(launchSaved,null,2),'area'],
         ['released','Deployed manifest JSON for comparison',JSON.stringify(launchReleased,null,2),'area'],
         ['supports','Assumed supported modes, comma-separated (auto always available; empty means auto only)','navigate-existing','text']],
 exampleIgnoreFields:['supports'],
 normalizeExample(_key,value){
  try{return JSON.stringify(JSON.parse(value));}catch{return value;}
 },
 run({saved,released,supports}){
  if(typeof supports!=='string'||supports.length>300)throw Error('Enter the assumed browser modes in a comma-separated list.');
  const assumed=supports.trim()?supports.split(',').map(s=>s.trim()):[];
  if(assumed.some(x=>!launchModes.includes(x)))throw Error('Use only auto, navigate-new, navigate-existing, or focus-existing as assumed modes.');
  const supported=new Set(['auto',...assumed]);
  const before=parseLaunchManifest(saved,'Saved manifest'),after=parseLaunchManifest(released,'Deployed manifest');
  const a=manifestLaunchMode(before,supported),b=manifestLaunchMode(after,supported);
  const optional=launchModes.filter(x=>x!=='auto'),total=2**optional.length,changes=[];
  for(let mask=0;mask<total;mask++){
   const names=optional.filter((_,i)=>mask&(1<<i)),profile=new Set(['auto',...names]);
   const from=manifestLaunchMode(before,profile).mode,to=manifestLaunchMode(after,profile).mode;
   if(from!==to)changes.push(names.join(' + ')+': '+from+' → '+to);
  }
  const notes={
   auto:'auto leaves launch routing to the browser.',
   'navigate-existing':'navigate-existing navigates an existing app client if one is open; otherwise it opens a new client.',
   'navigate-new':'navigate-new opens a new app client.',
   'focus-existing':'focus-existing with an open client needs app code to consume the target from launchQueue; otherwise it opens a new client.'
  };
  return ['Saved manifest: '+a.mode+' ('+a.reason+').','Deployed manifest: '+b.mode+' ('+b.reason+').',
   a.mode===b.mode?'Same selected mode under these assumptions.':'Selected mode differs under these assumptions.',
   ...[...new Set([a.mode,b.mode])].map(x=>notes[x]),launchScope,
   'Changed support combinations (auto always included): '+changes.length+'/'+total+'.',...changes].join('\n');
 },
 expected:['Saved manifest: auto (no launch_handler).','Deployed manifest: navigate-existing (first supported entry at position 2).',
  'Selected mode differs under these assumptions.','auto leaves launch routing to the browser.',
  'navigate-existing navigates an existing app client if one is open; otherwise it opens a new client.',launchScope,
  'Changed support combinations (auto always included): 6/8.',
  'navigate-existing: auto → navigate-existing',
  'navigate-new + navigate-existing: auto → navigate-existing',
  'focus-existing: auto → focus-existing',
  'navigate-new + focus-existing: auto → focus-existing',
  'navigate-existing + focus-existing: auto → focus-existing',
  'navigate-new + navigate-existing + focus-existing: auto → focus-existing'].join('\n')
});
})();
