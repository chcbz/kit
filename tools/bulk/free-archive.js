(() => {
'use strict';
const field=(key,label,value,type='text')=>[key,label,value,type];
const need=(valid,msg)=>{if(!valid)throw new Error(msg)};
const base='https://iiif.io/api/image/3.0/';
function dim(raw,label){
  const s=String(raw??'').trim();
  need(/^\d{1,9}$/.test(s)&&BigInt(s)>0n,label+' must be a positive integer of at most 9 digits.');
  return BigInt(s);
}
const area=(raw,label)=>{
  const s=String(raw??'').trim();
  need(/^\d{1,18}$/.test(s)&&BigInt(s)>0n,label+' must be a positive integer of at most 18 digits.');
  return BigInt(s);
};
const int=(value,label)=>{
  const raw=String(value??'').trim();
  need(/^\d{1,9}$/.test(raw),label+' must be a zero-based non-negative integer.');
  return BigInt(raw);
};
const optional=(v,read,label)=>String(v??'').trim()?read(v,label):null;
const iiifLimitReaders={maxWidth:dim,maxHeight:dim,maxArea:area};
// Every integer rectangle at this ratio is a multiple of the reduced pair.
function exactRatioFit(w,h,mw,mh,ma){
  let a=w,b=h;
  while(b)[a,b]=[b,a%b];
  const x=w/a,y=h/a;
  let lo=0n,hi=a;
  while(lo<hi){
    const k=(lo+hi+1n)/2n;
    if((mw&&k*x>mw)||(mh&&k*y>mh)||(ma&&k*x*k*y>ma))hi=k-1n;
    else lo=k;
  }
  return lo?'Largest exact-ratio fit under these caps: '+(x*lo)+' × '+(y*lo)+' px. Service support not verified.':
    'No positive whole-pixel size fits at the exact requested ratio.';
}
function iiifLimits(raw){
  const body=String(raw??'').trim();
  need(body.length<=32000,'Limit the saved info.json to 32,000 characters.');
  let info;
  try{info=JSON.parse(body);}catch{throw Error('Use valid JSON from one IIIF Image API 3 info.json.');}
  need(info?.type==='ImageService3','Expected type ImageService3 in the saved Image API 3 info.json.');
  return Object.entries(iiifLimitReaders).map(([key,parse])=>{
    if(!Object.hasOwn(info,key))return null;
    need(Number.isSafeInteger(info[key])&&info[key]>0,key+' must be a positive safe JSON integer; enter very large limits manually.');
    return parse(info[key],key);
  });
}
const divUp=(a,b)=>(a+b-1n)/b;
const min=(a,b)=>a<b?a:b;
const iiifTileSample=JSON.stringify({id:'https://example.invalid/iiif/sample',type:'ImageService3',
  '@context':'http://iiif.io/api/image/3/context.json',protocol:'http://iiif.io/api/image',profile:'level0',
  width:2500,height:1600,tiles:[{width:256,scaleFactors:[1]},{width:512,scaleFactors:[2,4]}]},null,2);
function api3TileAt(body,scale){
  need(body.length<=32000,'Limit the pasted info.json to 32,000 characters.');
  let info;
  try{info=JSON.parse(body);}catch{throw Error('Paste valid JSON from one IIIF Image API 3 info.json.');}
  need(info?.type==='ImageService3','Expected type ImageService3 in the saved Image API 3 info.json.');
  const n=(v,label)=>{
    need(typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=999999999,label+' must be a positive JSON integer of at most 9 digits.');
    return BigInt(v);
  };
  const w=n(info.width,'Image width'),h=n(info.height,'Image height');
  need(Array.isArray(info.tiles)&&info.tiles.length>=1&&info.tiles.length<=128,
    'The saved info.json must declare between 1 and 128 tile groups.');
  let match=null;
  for(const [i,t] of info.tiles.entries()){
    const label='Tile group '+(i+1);
    need(Array.isArray(t?.scaleFactors)&&t.scaleFactors.length>=1&&t.scaleFactors.length<=128,
      label+' must have 1–128 scale factors.');
    const tw=n(t.width,label+' width'),th=Object.hasOwn(t,'height')?n(t.height,label+' height'):tw;
    for(const sf of t.scaleFactors){
      if(n(sf,label+' scale factor')!==scale)continue;
      need(!match,'The selected scale factor is declared more than once; no tile size was chosen.');
      match={w,h,tw,th,group:i+1};
    }
  }
  need(match,'The selected scale factor is not declared; no tile size was chosen.');
  return match;
}
const bagSpec='https://www.rfc-editor.org/rfc/rfc8493.html';
const payloadManifest='a'.repeat(64)+'  data/100%25 review.txt \n'+'b'.repeat(64)+'  data/retired.wav\n'+'c'.repeat(64)+'\tdata/retired.wav';
const payloadInventory=JSON.stringify(['data/100% review.txt ','data/scan.tif'],null,2);
function payloadPath(path){
  return typeof path==='string'&&path.startsWith('data/')&&!/[\\\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(path)&&
    path.split('/').every(p=>p&&p!=='.'&&p!=='..');
}
function payloadCoverage({algorithm,manifest,inventory}){
  const encoding=String(algorithm??'').trim().toLowerCase();
  need(encoding==='sha256'||encoding==='sha512','Choose sha256 or sha512 from the manifest filename.');
  const body=String(manifest??''),inv=String(inventory??'');
  need(body.length<=150000&&inv.length<=150000,'Limit each input to 150,000 characters.');
  let paths;
  try{paths=JSON.parse(inv.replace(/^\uFEFF/,''));}catch{throw Error('Supply the observed paths as a JSON array, using [] only for an empty inventory.');}
  need(Array.isArray(paths)&&paths.length<=2000&&paths.every(x=>typeof x==='string'),'Inventory must be a JSON array of up to 2,000 path strings.');
  const lines=body.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
  if(lines.at(-1)==='')lines.pop(); // Permit one terminal line ending, not blank rows inside a manifest.
  need(lines.length<=2000,'Use a manifest with at most 2,000 lines.');
  const format=new RegExp('^[0-9A-Fa-f]{'+(encoding==='sha256'?64:128)+'}[ \t]+(data/[\\s\\S]*)$');
  const manifestRows=new Map(),inventoryRows=new Map(),flags=[];
  let missing=0,extra=0;
  const remember=(map,path,row,kind)=>{
    if(map.has(path)){flags.push(kind+' '+row+': duplicate path (first at '+kind.toLowerCase()+' '+map.get(path)+').');return;}
    map.set(path,row);
  };
  for(const [i,line] of lines.entries()){
    const n=i+1,m=format.exec(line);
    if(!m){flags.push('Manifest line '+n+': invalid digest or data/ path.');continue;}
    if(/%(?!25|0a|0d)/i.test(m[1])){flags.push('Manifest line '+n+': unsupported percent escape.');continue;}
    const path=m[1].replace(/%(25|0a|0d)/gi,(_,code)=>String.fromCharCode(parseInt(code,16)));
    if(!payloadPath(path)){flags.push('Manifest line '+n+': invalid or unsupported payload path.');continue;}
    remember(manifestRows,path,n,'Manifest line');
  }
  for(const [i,path] of paths.entries()){
    if(!payloadPath(path)){flags.push('Inventory item '+(i+1)+': invalid or unsupported payload path.');continue;}
    remember(inventoryRows,path,i+1,'Inventory item');
  }
  for(const [path,n] of manifestRows)if(!inventoryRows.has(path)){extra++;flags.push('Manifest line '+n+': path not in accepted inventory.');}
  for(const [path,n] of inventoryRows)if(!manifestRows.has(path)){missing++;flags.push('Inventory item '+n+': path not in accepted manifest.');}
  return ['Distinct accepted manifest paths: '+manifestRows.size+'; inventory paths: '+inventoryRows.size+'.',
    'Manifest only: '+extra+'; inventory only: '+missing+'; total findings: '+flags.length+'.',
    ...flags,'Path and digest syntax only. No files, checksums, or bag completeness verified.'].join('\n');
}
globalThis.KitPack=[
  {id:'bagit-payload-manifest-inventory-review',title:'BagIt payload manifest inventory review',zh:'BagIt 载荷清单与文件名覆盖核对',
    desc:'Open a local SHA-256 or SHA-512 payload manifest and select the data folder, or paste an independent JSON inventory. Find missing, extra, duplicate and malformed paths. The report does not include filenames or digests. This check does not read payload contents, hash files, or validate a bag.',
    zhDesc:'打开本地 SHA-256 或 SHA-512 载荷清单并选择 data 文件夹，也可粘贴独立路径 JSON。按位置报告遗漏、多余、重复及格式异常，不输出文件名或摘要，不读取载荷内容、计算哈希或验证整个包。',
    evidence:[bagSpec+'#section-2.1.3','https://github.com/LibraryOfCongress/bagit-python/issues/143'],
    fields:[field('algorithm','Algorithm from the filename (sha256 or sha512)','sha256'),
      field('manifest','Payload manifest text (not a tagmanifest)',payloadManifest,'area'),
      field('inventory','Observed file paths as a JSON array',payloadInventory,'area')],
    normalizeRawExample(key,value){
      if(key==='manifest')return String(value).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
      if(key==='inventory')try{return JSON.stringify(JSON.parse(value));}catch{return value;}
      return String(value).trim().toLowerCase();
    },
    run:payloadCoverage,
    expected:'Distinct accepted manifest paths: 2; inventory paths: 2.\nManifest only: 1; inventory only: 1; total findings: 3.\nManifest line 3: duplicate path (first at manifest line 2).\nManifest line 2: path not in accepted inventory.\nInventory item 2: path not in accepted manifest.\nPath and digest syntax only. No files, checksums, or bag completeness verified.'},
  {id:'bagit-payload-oxum-readback',title:'BagIt payload counts readback',zh:'BagIt 载荷字节与文件数核对',
    desc:'Compare the optional Payload-Oxum line from bag-info.txt with independently measured total payload bytes and file count. This is a completeness hint only; it does not check hashes or identify a missing file.',
    zhDesc:'把 bag-info.txt 的可选 Payload-Oxum 行与独立统计的字节及文件数比对，只提供完整性提示，不核对哈希或定位缺失文件。',
    evidence:['https://www.rfc-editor.org/rfc/rfc8493.html#section-2.2.2'],
    fields:[field('tags','Paste bag-info.txt or its Payload-Oxum line','Bagging-Date: 2026-12-04\nPayload-Oxum: 600000.12','area'),
      field('observedBytes','Measured payload bytes','599950'),field('observedCount','Measured payload files','11')],
    quickDemos:{
      missingEmpty:{tags:'Payload-Oxum: 4.2',observedBytes:'4',observedCount:'1'},
      withEmpty:{tags:'Payload-Oxum: 4.2',observedBytes:'4',observedCount:'2'}
    },
    isFictionalRun({tags,observedBytes,observedCount}){
      return String(tags).trim()==='Payload-Oxum: 4.2'&&observedBytes==='4'&&['1','2'].includes(observedCount);
    },
    run({tags,observedBytes,observedCount}){
      const raw=String(tags??'');
      if(!raw.trim()||raw.length>65536)throw Error('Provide nonempty bag-info text of at most 65,536 characters.');
      function count(value,label){
        const s=String(value??'').trim();
        if(!/^\d{1,30}$/.test(s))throw Error(label+' must be 1–30 decimal digits.');
        return BigInt(s);
      }
      const files=count(observedCount,'Measured files'),bytes=count(observedBytes,'Measured bytes');
      const lines=[];
      let reading=false;
      for(const line of raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/)){
        if(reading&&/^[ \t]/.test(line)){lines[lines.length-1]+=line.trimStart();continue;}
        reading=/^Payload-Oxum:/i.test(line);
        if(reading)lines.push(line);
      }
      if(!lines.length)return 'No Payload-Oxum line found. The field is optional; there is nothing to compare.';
      if(lines.length>1)return 'Payload-Oxum is repeated; choose the corrected source before comparing.';
      const m=/^Payload-Oxum:[ \t]*(\d{1,30})\.(\d{1,30})[ \t]*$/i.exec(lines[0]);
      if(!m)throw Error('Expected Payload-Oxum: byteCount.fileCount.');
      const check=(label,diff)=>label+': '+(diff===0n?'matches.':(diff<0n?-diff:diff)+(diff<0n?' fewer than declared.':' more than declared.'));
      return check('Payload bytes',bytes-BigInt(m[1]))+'\n'+check('Payload files',files-BigInt(m[2]))+'\nChecksum validation is still required.';
    },
    expected:'Payload bytes: 50 fewer than declared.\nPayload files: 1 fewer than declared.\nChecksum validation is still required.'},
  {id:'iiif-image-output-limit-check',title:'IIIF declared image output limit check',zh:'IIIF 图像服务输出上限复核',
    desc:'Check proposed output pixels against IIIF Image API 3 maxWidth, maxHeight and maxArea. Open or paste a saved info.json, or enter limits manually. The checker never contacts the image service.',
    zhDesc:'将目标输出像素与 IIIF Image API 3 公布的尺寸及面积上限对照。可在本地打开或粘贴保存的 info.json，也可手填，不请求图像服务。',
    evidence:[base+'#52-technical-properties'],
    fields:[field('width','Output width (px)','1400'),field('height','Output height (px)','1250'),
      field('sizing','Dimensions to check','manual'),
      field('info','Paste saved Image API 3 info.json (optional)','', 'area'),
      field('maxWidth','Optional maxWidth (px)','1500'),field('maxHeight','Optional explicit maxHeight (px)',''),
      field('maxArea','Optional maxArea (px²)','1500000'),
      field('clientSide','Optional client limit per side (px)','')],
    holdFailedFileInputs:true,
    clearExamplePeersWhen:(key,text)=>key==='info'&&Boolean(text.trim()),
    examplePeerFields:['maxWidth','maxHeight','maxArea'],preserveEditedExamplePeers:true,
    isFictionalField:(key,value)=>({maxWidth:'1500',maxArea:'1500000'})[key]===value,
    examplePeerNotice:'Untouched example limits were cleared. Review the saved limits before running.',
    isFictionalRun({info}){
      if(!info)return false;
      try{
        const sample=JSON.parse(info);
        return ['https://example.invalid/iiif/area-only','https://example.invalid/iiif/sample'].includes(sample?.id);
      }catch{return false;}
    },
    failedFileLabels:{info:'saved info.json'},
    jsonFileExamples:{info:JSON.stringify({id:'https://example.invalid/iiif/sample',type:'ImageService3',
      '@context':'http://iiif.io/api/image/3/context.json',protocol:'http://iiif.io/api/image',profile:'level0',
      width:9000,height:9000,maxWidth:1500,maxArea:1500000},null,2)},
    validateJsonFile(_key,text){iiifLimits(text);},
    run(v){
      const native=v.sizing==='native';
      need(native||!v.sizing||v.sizing==='manual','Choose manual output or full image dimensions.');
      const body=String(v.info??'').trim();
      if(native)need(body,'Full image requires a saved Image API 3 info.json.');
      if(body)need(Object.keys(iiifLimitReaders).every(key=>!String(v[key]??'').trim()),'Use saved info.json or manual limits, not both.');
      const [mw,mh,ma]=body?iiifLimits(body):
        Object.entries(iiifLimitReaders).map(([key,parse])=>optional(v[key],parse,key));
      need(!mh||mw,'IIIF requires maxWidth when maxHeight is supplied.');
      need(mw||ma,'Provide at least one declared limit; none is not evidence of support.');
      const source=native?JSON.parse(body):v;
      if(native)need(Number.isSafeInteger(source.width)&&Number.isSafeInteger(source.height),
        'Full image requires numeric width and height in info.json. For a cropped or resized image, enter output dimensions instead.');
      const w=dim(source.width,'Width'),h=dim(source.height,'Height');
      const specs=[[w,mw,'Width'],[h,mh||mw,mh?'Height':'Height (inferred maxHeight)'],[w*h,ma,'Area']];
      const flags=specs.filter(([n,max])=>max&&n>max).map(([n,max,label])=>label+': '+n+' exceeds '+max+'.');
      const summary=native?'Full image from info.json: '+w+' × '+h+' px.\n':'';
      const client=optional(v.clientSide,dim,'Client side limit');
      if(client){
        const over=[w>client?'width':null,h>client?'height':null].filter(Boolean);
        const service=flags.length?flags.join(' '):'Within declared limits.';
        const local=over.length?over.join(' and ')+' over limit.':'Within limit.';
        const rows=['Service: '+service,'Client ('+client+' px per side): '+local];
        if(flags.length||over.length){
          const fit=exactRatioFit(w,h,min(mw||client,client),min(mh||mw||client,client),ma);
          rows.push('Both limits: '+fit);
        }else rows.push('Actual service support was not verified.');
        return summary+rows.join('\n');
      }
      return summary+(flags.length?[...flags,exactRatioFit(w,h,mw,mh||mw,ma)].join('\n'):'Within the supplied declared limits. Actual service support was not verified.');
    },
    expected:'Area: 1750000 exceeds 1500000.\nLargest exact-ratio fit under these caps: 1288 × 1150 px. Service support not verified.'},
  {id:'iiif-edge-tile-region-readback',title:'IIIF edge tile region readback',zh:'IIIF 边缘分块坐标换算',
    desc:'Work out a clipped IIIF Image API 3 tile region and output size. Paste saved info.json to choose the declared tile group by scale factor, or enter dimensions manually. No server requests.',
    zhDesc:'计算 IIIF 边缘分块的原图范围及输出尺寸。可粘贴保存的 info.json 按比例选取分组，也可手动输入尺寸。不请求服务器。',
    evidence:[base+'#54-tiles'],
    iiifTileSample,
    fields:[field('info','Saved Image API 3 info.json (optional)',''),field('width','Full image width (source px)','2500'),field('height','Full image height (source px)','1600'),
      field('tw','Declared tile width','512'),field('th','Optional declared tile height (defaults to width)',''),
      field('scale','Declared scaleFactor','2'),field('column','Tile column (zero-based)','2'),field('row','Tile row (zero-based)','1'),
      field('observedWidth','Observed tile width in pixels (optional pair)',''),field('observedHeight','Observed tile height in pixels (optional pair)','')],
    run(v){
      const scale=dim(v.scale,'Scale factor'),col=int(v.column,'Column'),row=int(v.row,'Row');
      const body=String(v.info??'').trim();
      const captured=body?api3TileAt(body,scale):null;
      const tw=captured?.tw??dim(v.tw,'Tile width'),th=captured?.th??(optional(v.th,dim,'Tile height')||tw);
      const w=captured?.w??dim(v.width,'Width'),h=captured?.h??dim(v.height,'Height');
      const sw=tw*scale,sh=th*scale,x=sw*col,y=sh*row;
      need(x<w&&y<h,'Tile is outside the grid ('+divUp(w,sw)+' columns × '+divUp(h,sh)+' rows).');
      const cw=min(sw,w-x),ch=min(sh,h-y);
      const outW=divUp(cw,scale),outH=divUp(ch,scale);
      const ow=optional(v.observedWidth,dim,'Observed width'),oh=optional(v.observedHeight,dim,'Observed height');
      need((ow===null)===(oh===null),'Enter both observed pixel dimensions or leave both blank.');
      const delta=n=>n>0n?'+'+n:String(n);
      const comparison=ow===null?'':'\nObserved: '+ow+' × '+oh+' px. '+(ow===outW&&oh===outH?
        'Dimensions match. Content and alignment not checked.':
        'Observed minus expected: width '+delta(ow-outW)+' px, height '+delta(oh-outH)+' px.');
      return 'Source region x,y,w,h: '+[x,y,cw,ch].join(',')+'\nTile output at the scale factor: '+outW+' × '+outH+' px.'+comparison+
        (captured?'\nSelected tile group (1-based): '+captured.group+' ('+tw+' × '+th+' declared tile px).':'');
    },
    expected:'Source region x,y,w,h: 2048,1024,452,576\nTile output at the scale factor: 226 × 288 px.'}
];
})();
