(() => {
'use strict';
const exampleSource='fictional-source';
const sources={[exampleSource]:{type:'vector',url:'https://tiles.example.invalid/tilejson.json'},other:{type:'geojson',data:{type:'FeatureCollection',features:[]}}};
const makeStyle=parks=>({version:8,sources,layers:[
  {id:'fictional-background',type:'background',paint:{'background-color':'#fff'}},
  {id:'fictional-park-style',type:'fill',source:exampleSource,'source-layer':parks},
  {id:'fictional-road-style',type:'line',source:exampleSource,'source-layer':'fictional_roads'},
  {id:'fictional-overlay-style',type:'circle',source:'other'}
]});
const exampleStyle=makeStyle('fictional_park'),fixedStyle=makeStyle('fictional_parks');
const exampleMeta={tilejson:'3.0.0',tiles:['https://tiles.example.invalid/{z}/{x}/{y}.pbf'],vector_layers:[{id:'fictional_parks',fields:{}},{id:'fictional_roads',fields:{}}]};
const tiles=['https://tiles.example.invalid/{z}/{x}/{y}.pbf'];
const zoomStyle={version:8,sources:{example:{type:'vector',tiles,minzoom:5,maxzoom:12}},layers:[
  {id:'hidden-at-six',type:'fill',source:'example','source-layer':'fictional_at_six',minzoom:5,maxzoom:6},
  {id:'eligible-at-six',type:'fill',source:'example','source-layer':'fictional_at_six',minzoom:5,maxzoom:7}
]};
const zoomMeta={tilejson:'3.0.0',tiles,minzoom:5,maxzoom:12,vector_layers:[
  ['fictional_high_zoom',8,12],['fictional_low_zoom',5,5],['fictional_at_six',6,6],['fictional_no_limits']
].map(([id,minzoom,maxzoom])=>({id,fields:{},minzoom,maxzoom}))};
const pretty=x=>JSON.stringify(x,null,2);
const compact=x=>JSON.stringify(x);
const rawDemos={style:new Set([compact(exampleStyle),compact(fixedStyle),compact(zoomStyle)]),metadata:new Set([compact(exampleMeta),compact(zoomMeta)])};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const limit=160000;
const validName=x=>typeof x==='string'&&x.length>=1&&x.length<=240&&x.trim().length>0;
function decode(raw,label){
  if(typeof raw!=='string'||!raw.trim()||raw.length>limit)throw Error('Provide '+label+' as local JSON up to 160,000 characters.');
  let x;try{x=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('The '+label+' is not valid JSON.');}
  if(!object(x))throw Error('The '+label+' must be a JSON object.');
  return x;
}
function style(raw){
  const x=decode(raw,'style');
  if(x.version!==8||!object(x.sources)||!Array.isArray(x.layers)||!x.layers.length||x.layers.length>1000)
    throw Error('Choose a MapLibre GL style v8 with a sources object and 1–1,000 layers.');
  if(x.layers.some(l=>!object(l)))throw Error('Every style layer must be an object.');
  if(Object.hasOwn(x,'imports')||x.layers.some(l=>Object.hasOwn(l,'ref')))throw Error('Use a standalone style without imports or referenced layers.');
  return x;
}
function metadata(raw){
  const x=decode(raw,'TileJSON');
  if(x.tilejson!=='3.0.0'||!Array.isArray(x.vector_layers)||!x.vector_layers.length||x.vector_layers.length>1000)
    throw Error('Choose TileJSON 3.0.0 with 1–1,000 advertised vector layers.');
  const names=new Set();
  for(const [i,row] of x.vector_layers.entries()){
    if(!object(row)||!validName(row.id))throw Error('Advertised vector layer '+(i+1)+' needs a nonempty usable id.');
    if(names.has(row.id))throw Error('Advertised vector layer '+(i+1)+' repeats an earlier id; use an unambiguous source response.');
    names.add(row.id);
  }
  return [x,names];
}
const synthetic=(key,raw,value)=>raw.length<=8192&&rawDemos[key]?.has(compact(value));
const isExample=(key,raw)=>{
  if(key==='source')return raw===exampleSource;
  if(!rawDemos[key]||typeof raw!=='string'||raw.length>8192)return false;
  try{return synthetic(key,raw,decode(raw,key));}catch{return false;}
};
function compare({style:sty,metadata:meta,source}){
  const s=style(sty),[m,names]=metadata(meta);
  const styleExample=Boolean(synthetic('style',sty,s)),metaExample=Boolean(synthetic('metadata',meta,m));
  if(styleExample!==metaExample)throw Error('Use both fictional files together or two real matching files. Do not mix a worked example with your own metadata.');
  if(styleExample&&(compact(s)===compact(zoomStyle))!==(compact(m)===compact(zoomMeta)))throw Error('Use the two matching downloads from the same worked example.');
  if(!validName(source)||!Object.hasOwn(s.sources,source)||!object(s.sources[source])||s.sources[source].type!=='vector')
    throw Error('Enter one exact vector source key from the style’s sources object.');
  const issues=[];
  let checked=0;
  for(const [i,l] of s.layers.entries()){
    if(l.source!==source)continue;
    checked++;
    const name=l['source-layer'];
    if(!validName(name))issues.push([i+1,'missing_usable_source_layer']);
    else if(!names.has(name))issues.push([i+1,'source_layer_not_advertised']);
  }
  if(!checked)throw Error('No style layers reference that source. Nothing was compared.');
  return {checked,skipped:s.layers.length-checked,issues,styleLayers:s.layers};
}
function cameraReadback(raw,layers,source){
  const value=String(raw??'').trim();
  if(!value)return [];
  const z=Number(value),valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=24;
  if(value.length>32||!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)||!valid(z))
    throw Error('Enter a camera zoom from 0 to 24, including decimals, or leave it blank.');
  const groups=[[],[],[],[]];
  for(const [i,layer] of layers.entries()){
    if(layer.source!==source)continue;
    const hasLow=Object.hasOwn(layer,'minzoom'),hasHigh=Object.hasOwn(layer,'maxzoom');
    const low=hasLow?layer.minzoom:-Infinity,high=hasHigh?layer.maxzoom:Infinity;
    const group=(hasLow&&!valid(low))||(hasHigh&&!valid(high))||low>high?3:z<low?0:z>=high?1:2;
    groups[group].push(i+1);
  }
  const labels=['Below declared style minzoom','At or above declared style maxzoom','Not excluded by declared style zoom bounds','Unverified: invalid style zoom bounds'];
  return ['Camera zoom '+z+' — declared style bounds only (minimum inclusive, maximum exclusive):',
    ...groups.map((positions,i)=>labels[i]+': '+positions.length+(positions.length?' ('+positions.slice(0,30).join(', ')+(positions.length>30?', …':'')+')':'')+'.'),
    'Does not check layout visibility, filters, renderer behavior or tile contents.'];
}
const labels={missing_usable_source_layer:'has no usable source-layer string.',source_layer_not_advertised:'uses a source-layer not advertised by the supplied TileJSON.'};
globalThis.KitPack=[{
 id:'map-style-vector-source-layer-check',title:'MapLibre style vector source-layer handoff check',zh:'MapLibre 样式矢量图层引用核对',
 desc:'Check one MapLibre style source against saved TileJSON. Find missing source-layer references and separately test declared style zoom limits at a camera zoom.',
 zhDesc:'用保存的 TileJSON 核对 MapLibre 样式中指定的矢量源，定位缺失的 source-layer 引用，并单独检查相机缩放值与样式边界。',
 evidence:['https://maplibre.org/maplibre-style-spec/layers/#source-layer','https://github.com/headwaymaps/headway/issues/402','https://github.com/portolan-sdi/portolan-browser/issues/97'],
 fields:[['style','MapLibre GL style v8 JSON',pretty(exampleStyle),'area'],['metadata','TileJSON 3.0.0 response JSON',pretty(exampleMeta),'area'],['source','Exact vector source key in the style',exampleSource,'text'],['cameraZoom','Camera zoom (optional, 0–24)','','text']],
 fixture:pretty(exampleStyle),repairedFixture:pretty(fixedStyle),metadataFixture:pretty(exampleMeta),
 discardPriorOnFile:true,examplePeerFields:['style','metadata','source'],
 isFictionalField:isExample,
 clearExamplePeersWhen(key,value){return (key==='style'||key==='metadata')&&!isExample(key,value);},
 validateJsonFile(key,raw){if(key==='style')style(raw);else metadata(raw);},
 isFictionalRun({style,metadata}){return isExample('style',style)&&isExample('metadata',metadata);},
 run(input){
  const {checked,skipped,issues,styleLayers}=compare(input);
  return ['Style layers for selected source: '+checked+'. Other style layers skipped: '+skipped+'. Findings: '+issues.length+'.',
    ...issues.slice(0,80).map(([i,k])=>'Style layer position '+i+' '+labels[k]),
    ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Compare against metadata for that exact source. No URLs, tile contents, zoom behavior, style rendering or other sources are verified.',
    ...cameraReadback(input.cameraZoom,styleLayers,input.source)].join('\n');
 },
  reviewCsv(input){return 'style_layer_position,issue\r\n'+compare(input).issues.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Style layers for selected source: 2. Other style layers skipped: 2. Findings: 1.\nStyle layer position 2 uses a source-layer not advertised by the supplied TileJSON.\nCompare against metadata for that exact source. No URLs, tile contents, zoom behavior, style rendering or other sources are verified.'
}];
})();
