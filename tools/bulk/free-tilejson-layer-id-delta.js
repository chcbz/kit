(() => {
'use strict';
const snapshot=ids=>({tilejson:'3.0.0',tiles:['https://tiles.example.invalid/{z}/{x}/{y}.pbf'],vector_layers:ids.map(id=>({id,fields:{}}))});
const accepted=snapshot(['fictional_roads','fictional_water']);
const delivered=snapshot(['fictional_water','fictional_road']);
const pretty=x=>JSON.stringify(x,null,2);
const examples=new Set([accepted,delivered].map(x=>JSON.stringify(x)));
const sample=raw=>{
  if(typeof raw!=='string'||raw.length>4096)return false;
  try{return examples.has(JSON.stringify(JSON.parse(raw.replace(/^\uFEFF/,''))));}catch{return false;}
};
function read(raw,side){
  if(typeof raw!=='string'||raw.length>200000)throw Error(side+': paste a saved JSON response up to 200,000 characters.');
  let obj;
  try{obj=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error(side+': paste the JSON response body, not its URL.');}
  const rows=obj?.vector_layers;
  if(obj?.tilejson!=='3.0.0'||!Array.isArray(rows)||!rows.length||rows.length>1000)
    throw Error(side+': use TileJSON 3.0.0 with 1–1,000 advertised vector layers.');
  const index=new Map();
  for(const [i,row] of rows.entries()){
    const id=row?.id,position=i+1;
    if(typeof id!=='string'||!id.trim())throw Error(side+': missing usable layer ID at position '+position+'.');
    if(index.has(id))throw Error(side+': repeated layer ID at positions '+index.get(id)+' and '+position+'. Resolve ambiguity before comparing.');
    index.set(id,position);
  }
  return index;
}
function compare({before,after}){
  const a=read(before,'Accepted response'),b=read(after,'Delivered response');
  if(sample(before)!==sample(after))throw Error('Use two real responses together, or both fictional examples. Do not mix them.');
  const absent=[...a].filter(([id])=>!b.has(id)).map(([,i])=>i);
  const added=[...b].filter(([id])=>!a.has(id)).map(([,i])=>i);
  const positions=xs=>xs.length?': '+xs.slice(0,40).join(', ')+(xs.length>40?' … (first 40 position labels)':'')+'.':'.';
  return [
    'Advertised layer IDs — accepted: '+a.size+', delivered: '+b.size+', present in both: '+(a.size-absent.length)+'.',
    'Accepted IDs absent from delivery: '+absent.length+positions(absent),
    'New IDs in delivery: '+added.length+positions(added),
    'Positions are 1-based in each vector_layers array. IDs match exactly; a removed and a new ID are not assumed to be a rename.',
    'Compare two saved responses from the same source. No tiles, styles, attribute schemas, zoom limits or rendering are verified.'
  ].join('\n');
}
globalThis.KitPack=[{
 id:'tilejson-layer-id-delta-review',
 title:'TileJSON layer ID change check',zh:'TileJSON 交付前后图层 ID 核对',
 desc:'Compare two saved TileJSON 3.0.0 responses from one source. Locate lost and new advertised layer IDs even when the overall layer count stayed the same.',
 zhDesc:'比较同一数据源交付前后的 TileJSON 3.0.0 响应，定位消失和新增的图层 ID，即使总数没变也能核对。',
 evidence:['https://github.com/mapbox/tilejson-spec/tree/master/3.0.0#331-id','https://github.com/InfoAmazonia/jeo-plugin/issues/629','https://github.com/portolan-sdi/rashid/issues/373'],
 fields:[['before','Accepted TileJSON 3.0.0 response',pretty(accepted),'area'],['after','Delivered TileJSON 3.0.0 response',pretty(delivered),'area']],
 isFictionalField:(key,raw)=>(key==='before'||key==='after')&&sample(raw),
 isFictionalRun:({before,after})=>sample(before)&&sample(after),
 run:compare,
 expected:'Advertised layer IDs — accepted: 2, delivered: 2, present in both: 1.\nAccepted IDs absent from delivery: 1: 1.\nNew IDs in delivery: 1: 2.\nPositions are 1-based in each vector_layers array. IDs match exactly; a removed and a new ID are not assumed to be a rename.\nCompare two saved responses from the same source. No tiles, styles, attribute schemas, zoom limits or rendering are verified.'
}];
})();
