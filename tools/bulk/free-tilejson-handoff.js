(() => {
'use strict';
const demo={tilejson:'3.0.0',tiles:['https://tiles.example.invalid/{z}/{x}/{y}.pbf'],bounds:[-125,32,-114,42],minzoom:5,maxzoom:12,center:[-122,38,3]};
const good={...demo,center:[-122,38,8]};
const fixture=JSON.stringify(demo,null,2),repairedFixture=JSON.stringify(good,null,2);
const demos=new Set([JSON.stringify(demo),JSON.stringify(good)]);
const fallback=[-180,-85.05112877980659,180,85.0511287798066];
const labels={
 invalid_bounds:'Expected four numeric geographic coordinates, in west, south, east, north order.',
 wrapping_bounds:'West exceeds east. TileJSON 3.0 bounds must not wrap around the antimeridian.',
 south_above_north:'South exceeds north.',
 invalid_minzoom:'Minimum zoom must be an integer from 0 to 30.',
 invalid_maxzoom:'Maximum zoom must be an integer from 0 to 30.',
 reversed_zoom_range:'Declared or default minimum zoom exceeds maximum zoom.',
 invalid_center:'Expected numeric longitude and latitude in geographic range, and an integer zoom from 0 to 30.',
 center_outside_bounds:'Default center lies outside the coverage bounds used for this check.',
 center_zoom_outside_range:'Default center zoom lies outside the advertised or default zoom range.'
};
const issueFields={invalid_bounds:'bounds',wrapping_bounds:'bounds',south_above_north:'bounds',invalid_minzoom:'minzoom',invalid_maxzoom:'maxzoom',reversed_zoom_range:'minzoom/maxzoom',invalid_center:'center',center_outside_bounds:'center',center_zoom_outside_range:'center'};
const inRange=(n,low,high)=>Number.isFinite(n)&&n>=low&&n<=high;
const zoom=n=>Number.isInteger(n)&&inRange(n,0,30);
const lon=x=>inRange(x,-180,180),lat=y=>inRange(y,-90,90);
const legacyLayerVersions=new Set(['2.0.0','2.1.0','2.2.0']);
const viewMembers=new Set(['tilejson','minzoom','maxzoom','bounds','center']);
const layerRootMembers=new Set(['tilejson','minzoom','maxzoom','vector_layers']);
const layerMembers=new Set(['minzoom','maxzoom']);
function rejectDuplicateTilejsonMembers(text,layerCheck){
  // JSON.parse has already validated grammar, but collapses duplicate names.
  // Scan the original tokens so escaped names and each direct layer are handled.
  const stack=[];
  let previous='';
  for(let i=0;i<text.length;i++){
    const char=text[i],parent=stack.at(-1);
    if(char==='"'){
      const start=i;
      for(i++;text[i]!=='"';i++)if(text[i]==='\\')i++;
      if(parent?.seen&&(previous==='{'||previous===',')){
        const name=JSON.parse(text.slice(start,i+1));
        parent.name=name;
        if(parent.fields.has(name)){
          if(parent.seen.has(name)){
            const scope=parent.position?'Layer position '+parent.position:'The tileset';
            throw Error(scope+' repeats '+name+'. Keep one declaration and reopen or reread the JSON. No partial report.');
          }
          parent.seen.add(name);
        }
      }
    }else if(char==='{'||char==='['){
      let frame=null;
      if(!stack.length&&char==='{'){
        frame={fields:layerCheck?layerRootMembers:viewMembers,seen:new Set(),root:true};
      }else if(layerCheck&&parent?.root&&parent.name==='vector_layers'&&char==='['){
        frame={layerList:true,position:1};
      }else if(parent?.layerList&&char==='{'){
        frame={fields:layerMembers,seen:new Set(),position:parent.position};
      }
      stack.push(frame);
    }else if(char==='}'||char===']')stack.pop();
    else if(char===','&&parent?.layerList)parent.position++;
    if(char!==' '&&char!=='\r'&&char!=='\n'&&char!=='\t')previous=char;
  }
}
function document(text,allowLegacyLayerExtension=false){
  let src;try{src=JSON.parse(text);}catch{
    if(allowLegacyLayerExtension){
      const beginning=text.trimStart();
      if(/^https?:\/\//i.test(beginning))throw Error('This is a URL, not the response body. Open the vector source response in your browser and paste its JSON body. Kit does not fetch URLs.');
      if(beginning.startsWith('<'))throw Error('This looks like markup, not JSON. Check the vector source request in your browser: it may have returned a login or error page. Save or copy the successful JSON response.');
    }
    throw Error('Expected well-formed UTF-8 TileJSON.');
  }
  if(allowLegacyLayerExtension&&src?.version===8&&typeof src.sources==='object'&&src.sources!==null&&!Object.hasOwn(src,'tilejson'))
    throw Error('This looks like a MapLibre or Mapbox style. Open the vector source URL from the style, then save or paste that response body instead of the style JSON.');
  if(src&&!Array.isArray(src)&&typeof src==='object')rejectDuplicateTilejsonMembers(text,allowLegacyLayerExtension);
  if(!src||Array.isArray(src)||typeof src!=='object'||(src.tilejson!=='3.0.0'&&!(allowLegacyLayerExtension&&legacyLayerVersions.has(src.tilejson))))
    throw Error(allowLegacyLayerExtension?'Expected TileJSON 3.0.0 or a 2.0.0, 2.1.0 or 2.2.0 response containing the vector_layers extension, not a style or archive.':'Expected a single TileJSON 3.0.0 document, not a style, an archive or an older TileJSON version.');
  return src;
}
async function readTilejson(file){
  if(!file.size||file.size>2*1024*1024)throw Error('Open one UTF-8 TileJSON document up to 2 MiB.');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Choose a UTF-8 TileJSON document.');}
}
function scan(text){
  const src=document(text);
  const has=k=>Object.hasOwn(src,k);
  const bounds=has('bounds')?src.bounds:fallback, min=has('minzoom')?src.minzoom:0, max=has('maxzoom')?src.maxzoom:30;
  const issues=[];
  if(!Array.isArray(bounds)||bounds.length!==4||!lon(bounds[0])||!lat(bounds[1])||!lon(bounds[2])||!lat(bounds[3]))issues.push('invalid_bounds');
  else{
    if(bounds[0]>bounds[2])issues.push('wrapping_bounds');
    if(bounds[1]>bounds[3])issues.push('south_above_north');
  }
  const validBounds=!issues.length,validMin=zoom(min),validMax=zoom(max);
  if(!validMin)issues.push('invalid_minzoom');
  if(!validMax)issues.push('invalid_maxzoom');
  if(validMin&&validMax&&min>max)issues.push('reversed_zoom_range');
  if(has('center')&&src.center!==null){
    const c=src.center;
    if(!Array.isArray(c)||c.length!==3||!lon(c[0])||!lat(c[1])||!zoom(c[2]))issues.push('invalid_center');
    else{
      if(validBounds&&(c[0]<bounds[0]||c[0]>bounds[2]||c[1]<bounds[1]||c[1]>bounds[3]))issues.push('center_outside_bounds');
      if(validMin&&validMax&&min<=max&&(c[2]<min||c[2]>max))issues.push('center_zoom_outside_range');
    }
  }
  return {defaults:['bounds','minzoom','maxzoom'].filter(k=>!has(k)),center:has('center')&&src.center!==null,issues,fictional:text.length<=4096&&demos.has(JSON.stringify(src))};
}
function checked(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a local TileJSON 3.0.0 file or use the fictional example.');}
  if(!d||typeof d.center!=='boolean'||!Array.isArray(d.issues)||d.issues.length>Object.keys(labels).length||
      d.issues.some(k=>!Object.hasOwn(labels,k))||!Array.isArray(d.defaults)||d.defaults.length>3||d.defaults.some(k=>!['bounds','minzoom','maxzoom'].includes(k)))
    throw Error('The local TileJSON summary is invalid. Reopen the file.');
  return d;
}
globalThis.KitPack=[{
 id:'tilejson-start-view-coverage-check',title:'TileJSON 3.0 bounds and starting view check',zh:'TileJSON 3.0 覆盖范围与初始视图核对',
 desc:'Check a saved TileJSON 3.0.0 file for wrapped bounds, an invalid zoom range, or a starting center outside the declared coverage. Does not call tile endpoints.',
 zhDesc:'本地核对 TileJSON 3.0.0 的边界是否跨日期变更线、缩放范围是否有效、默认视图是否超出声明范围。不请求瓦片服务器。',
 evidence:['https://github.com/mapbox/tilejson-spec/tree/master/3.0.0','https://github.com/NASA-IMPACT/MMGIS/issues/431','https://github.com/go-spatial/tegola/issues/360'],
 fields:[['capture','Local TileJSON view summary',JSON.stringify(scan(fixture)),'area']],
 fixture,repairedFixture,offlineInvalidFile:'tilejson-view-file',
 async readLocal(file){return JSON.stringify(scan(await readTilejson(file)));},
 isFictionalRun({capture}){try{return checked(capture).fictional===true;}catch{return false;}},
 run({capture}){
   const {defaults,center,issues}=checked(capture);
   return ['Starting center: '+(center?'supplied.':'not supplied; the client can choose.')+' Findings: '+issues.length+'.',
     'Optional fields using specification defaults: '+(defaults.join(', ')||'none')+'.',
     ...issues.map(k=>issueFields[k]+': '+labels[k]),
     'Checks only declared view metadata. No tile URL is requested, and coverage in the archive or renderer is not verified.'].join('\n');
 },
 reviewCsv({capture}){return 'field,issue\r\n'+checked(capture).issues.map(k=>issueFields[k]+','+k+'\r\n').join('');},
 expected:'Starting center: supplied. Findings: 1.\nOptional fields using specification defaults: none.\ncenter: Default center zoom lies outside the advertised or default zoom range.\nChecks only declared view metadata. No tile URL is requested, and coverage in the archive or renderer is not verified.'
}];
const layerDemo={tilejson:'3.0.0',tiles:demo.tiles,minzoom:5,maxzoom:12,vector_layers:[
  {id:'fictional_buildings',fields:{},minzoom:8,maxzoom:14},
  {id:'fictional_roads',fields:{},minzoom:6,maxzoom:12},
  {id:'fictional_land',fields:{}}
]};
const layerFixed={...layerDemo,vector_layers:layerDemo.vector_layers.map((x,i)=>i===0?{...x,maxzoom:12}:x)};
const probeDemo={...layerDemo,vector_layers:[
  {id:'fictional_high_zoom',fields:{},minzoom:8,maxzoom:12},
  {id:'fictional_low_zoom',fields:{},minzoom:5,maxzoom:5},
  {id:'fictional_at_six',fields:{},minzoom:6,maxzoom:6},
  {id:'fictional_no_limits',fields:{}}
]};
const layerFixture=JSON.stringify(layerDemo,null,2),layerRepaired=JSON.stringify(layerFixed,null,2);
const layerDemos=new Set([layerDemo,layerFixed,probeDemo].map(d=>JSON.stringify(d)));
const layerLimit=1000;
const layerLabels={
  invalid_tileset_min:'Tileset minzoom is not an integer from 0 to 30.',
  invalid_tileset_max:'Tileset maxzoom is not an integer from 0 to 30.',
  reversed_tileset_range:'The tileset minimum zoom exceeds its maximum.',
  invalid_layer:'Expected a vector layer object.',
  invalid_layer_min:'Layer minzoom is not an integer from 0 to 30.',
  invalid_layer_max:'Layer maxzoom is not an integer from 0 to 30.',
  reversed_layer_range:'Layer minzoom exceeds layer maxzoom.',
  layer_below_tileset:'Layer minzoom is below the tileset minzoom.',
  layer_above_tileset:'Layer maxzoom is above the tileset maxzoom.',
  layer_starts_after_tileset:'Layer minzoom exceeds the tileset maxzoom; there is no shared zoom above that minimum.',
  layer_ends_before_tileset:'Layer maxzoom is below the tileset minzoom; there is no shared zoom below that maximum.'
};
const tilesetIssues=new Set(['invalid_tileset_min','invalid_tileset_max','reversed_tileset_range']);
const layerObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function layerScan(text){
  const src=document(text,true);
  const {vector_layers:layers}=src;
  if(!Array.isArray(layers)||!layers.length)throw Error('No usable vector_layers array. Choose the vector source response with its layer metadata, not a raster source or an individual tile.');
  if(layers.length>layerLimit)throw Error('This vector_layers array exceeds the 1,000-layer limit. No partial report was generated.');
  const has=(x,k)=>Object.hasOwn(x,k);
  const legacy=legacyLayerVersions.has(src.tilejson);
  if(legacy&&(!has(src,'minzoom')||!has(src,'maxzoom')))
    throw Error('This '+src.tilejson+' extension check needs both tileset minzoom and maxzoom explicitly declared; no defaults are inferred.');
  const min=has(src,'minzoom')?src.minzoom:0,max=has(src,'maxzoom')?src.maxzoom:30;
  const issues=[];
  if(!zoom(min))issues.push(['','invalid_tileset_min']);
  if(!zoom(max))issues.push(['','invalid_tileset_max']);
  if(zoom(min)&&zoom(max)&&min>max)issues.push(['','reversed_tileset_range']);
  const comparable=!issues.length;
  const ranges=[];
  let noLimits=0;
  for(const [i,layer] of layers.entries()){
    const add=k=>issues.push([i+1,k]);
    if(!layerObject(layer)){add('invalid_layer');ranges.push(null);continue;}
    const low=has(layer,'minzoom'),high=has(layer,'maxzoom');
    const a=layer.minzoom,b=layer.maxzoom;
    const valid=(!low||zoom(a))&&(!high||zoom(b))&&(!low||!high||a<=b);
    ranges.push(valid?[low?a:null,high?b:null]:null);
    if(!low&&!high){noLimits++;continue;}
    if(low&&!zoom(a))add('invalid_layer_min');
    if(high&&!zoom(b))add('invalid_layer_max');
    if(low&&high&&zoom(a)&&zoom(b)&&a>b)add('reversed_layer_range');
    if(comparable&&low&&zoom(a)){
      if(a<min)add('layer_below_tileset');
      else if(a>max)add('layer_starts_after_tileset');
    }
    if(comparable&&high&&zoom(b)){
      if(b>max)add('layer_above_tileset');
      else if(b<min)add('layer_ends_before_tileset');
    }
  }
  return {layers:layers.length,noLimits,comparable,issues,tileset:comparable?[min,max]:null,ranges,...(legacy?{legacy:src.tilejson}:{}),
    fictional:text.length<=4096&&layerDemos.has(JSON.stringify(src))};
}
function layerCapture(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a local vector TileJSON file or use the fictional example.');}
  const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
  if(!d||!integer(d.layers,1,layerLimit)||!integer(d.noLimits,0,d.layers)||typeof d.comparable!=='boolean'||!Array.isArray(d.issues)||d.issues.length>3*d.layers+3||
     (Object.hasOwn(d,'legacy')&&!legacyLayerVersions.has(d.legacy))||
     d.issues.some(row=>!Array.isArray(row)||row.length!==2||!Object.hasOwn(layerLabels,row[1])||(tilesetIssues.has(row[1])?row[0]!=='':!integer(row[0],1,d.layers))))
    throw Error('The local layer zoom summary is invalid. Reopen the file.');
  return d;
}
const zoomStatuses=['below_layer_min','above_layer_max','within_declared_limits','layer_limit_omitted','invalid_layer_metadata'];
function zoomClassification(raw,d){
  const value=String(raw??'');
  if(value==='')return {z:'',status:'zoom_not_supplied'};
  if(!/^(?:[0-9]|[12][0-9]|30)$/.test(value))throw Error('Enter a whole tile zoom from 0 to 30, or leave it blank.');
  const z=Number(value);
  if(!d.comparable)return {z,status:'invalid_tileset_range'};
  const validPair=(p,allowMissing)=>Array.isArray(p)&&p.length===2&&
    p.every(n=>zoom(n)||(allowMissing&&n===null))&&(p.includes(null)||p[0]<=p[1]);
  if(!validPair(d.tileset,false)||!Array.isArray(d.ranges)||d.ranges.length!==d.layers||
      !d.ranges.every(x=>x===null||validPair(x,true)))throw Error('Reopen the TileJSON file or reload the example for this zoom check.');
  if(z<d.tileset[0]||z>d.tileset[1])
    return {z,status:'outside_tileset_range'};
  const positions=d.ranges.map(pair=>{
    if(!pair)return 4;
    const [lo,hi]=pair;
    return lo!==null&&z<lo?0:hi!==null&&z>hi?1:pair.includes(null)?3:2;
  });
  return {z,positions};
}
function zoomProbe(raw,d){
  const {z,status,positions}=zoomClassification(raw,d);
  if(status==='zoom_not_supplied')return [];
  if(status==='invalid_tileset_range')return ['Tile zoom '+z+': not checked because the tileset range is invalid.'];
  if(status==='outside_tileset_range')return ['Tile zoom '+z+': outside the tileset range. Layer declarations do not override that range.'];
  const buckets=[[],[],[],[],[]];
  for(const [i,bucket] of positions.entries())buckets[bucket].push(i+1);
  const labels=['Below declared layer minzoom','Above declared layer maxzoom','Within two declared layer limits','Not ruled out; at least one layer limit omitted','Not checked; invalid layer metadata'];
  return ['Tile zoom '+z+' is within the tileset range. Layer positions:',
    ...buckets.map((p,i)=>labels[i]+': '+p.length+(p.length?' ('+p.slice(0,30).join(', ')+(p.length>30?', …':'')+')':'')+'.')];
}
globalThis.KitPack.push({
 id:'tilejson-vector-layer-zoom-check',title:'TileJSON vector layer zoom range check',zh:'TileJSON 矢量图层缩放范围核对',
 desc:'Compare layer and tileset minzoom and maxzoom from local TileJSON 3.0.0, or 2.0.0–2.2.0 with explicit tileset zoom limits and vector_layers. No tile requests or uploads.',
 zhDesc:'本地核对 TileJSON 3.0.0，或含 vector_layers 扩展及明示缩放上下限的 2.0.0–2.2.0，定位矢量图层 minzoom、maxzoom 越界或颠倒。不请求瓦片、不上传。',
 evidence:['https://github.com/mapbox/tilejson-spec/tree/master/3.0.0','https://github.com/portolan-sdi/rashid/issues/373','https://github.com/go-spatial/fresco/issues/154'],
 fields:[['capture','Local vector layer zoom summary',JSON.stringify(layerScan(layerFixture)),'area'],
   ['checkZoom','Tile zoom to investigate (optional, 0–30)','','number']],
 exampleIgnoreFields:['checkZoom'],
 detailExportSuffix:'tile-zoom',
 fixture:layerFixture,repairedFixture:layerRepaired,probeFixture:JSON.stringify(probeDemo,null,2),offlineInvalidFile:'tilejson-layer-file',
 async readLocal(file){return JSON.stringify(layerScan(await readTilejson(file)));},
 isFictionalRun({capture}){try{return layerCapture(capture).fictional===true;}catch{return false;}},
 run({capture,checkZoom}){
  const d=layerCapture(capture),{layers,noLimits,comparable,issues}=d;
  return ['Vector layers: '+layers+'. No explicit layer zoom limits: '+noLimits+'. Findings: '+issues.length+'.',
    ...(d.legacy?['TileJSON '+d.legacy+': reading the vector_layers extension and explicit limits only; not a conformance check.']:[]),
    comparable?(d.legacy?'Compared declared layer limits with the explicit tileset minzoom and maxzoom.':'Compared declared layer limits with the tileset range (omitted tileset limits use 0 or 30).'):'Tileset range is invalid; layer-to-tileset comparisons were skipped.',
    ...issues.slice(0,80).map(([p,k])=>(p?'Layer position '+p:'Tileset')+': '+layerLabels[k]),
    ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    ...zoomProbe(checkZoom,d),
    'No layer ranges are invented where omitted. The checker does not inspect tiles or verify layer visibility in a map style.'].join('\n');
 },
 reviewCsv({capture}){return 'layer_position,issue\r\n'+layerCapture(capture).issues.map(x=>x.join(',')+'\r\n').join('');},
 detailCsv({capture,checkZoom}){
  const {z,status,positions}=zoomClassification(checkZoom,layerCapture(capture));
  return 'tile_zoom,layer_position,status\r\n'+(status?z+',,'+status+'\r\n':
    positions.map((bucket,i)=>z+','+(i+1)+','+zoomStatuses[bucket]+'\r\n').join(''));
 },
 expected:'Vector layers: 3. No explicit layer zoom limits: 1. Findings: 1.\nCompared declared layer limits with the tileset range (omitted tileset limits use 0 or 30).\nLayer position 1: Layer maxzoom is above the tileset maxzoom.\nNo layer ranges are invented where omitted. The checker does not inspect tiles or verify layer visibility in a map style.'
});
})();
