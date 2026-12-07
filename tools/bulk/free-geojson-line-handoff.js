(() => {
'use strict';
const example=JSON.stringify({type:'FeatureCollection',features:[
  {type:'Feature',properties:{name:'FICTIONAL ROUTE'},geometry:{type:'LineString',coordinates:[[177,-18],[-178,-18]]}},
  {type:'Feature',properties:{},geometry:{type:'Point',coordinates:[180,-18]}}
]},null,2);
const split=JSON.parse(example);
split.features[0].geometry={type:'MultiLineString',coordinates:[[[177,-18],[180,-18]],[[-180,-18],[-178,-18]]]};
const repaired=JSON.stringify(split,null,2);
const positionLimit=50000, featureLimit=1000;
const packedWidth=10;
const label={longitude_jump_over_180:'Consecutive written longitudes differ by more than 180°.',dateline_alias_jump:'Directly joins +180° and −180°, two labels for the same meridian.'};
const skippedTypes=new Set(['Point','MultiPoint','Polygon','MultiPolygon']);
const fixtureKey=value=>JSON.stringify(value);
const synthetic=new Set([fixtureKey(JSON.parse(example)),fixtureKey(split)]);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// Subtract 180 from the larger-magnitude side so a near-threshold sum cannot round to exactly 180.
function longJump(a,b){
  const low=Math.min(a,b),high=Math.max(a,b);
  return (high>=90?high-180>low:high>low+180);
}
function parse(text){
  let root;
  try{root=JSON.parse(text);}catch{throw Error('Choose a well-formed UTF-8 GeoJSON document.');}
  if(!object(root))throw Error('Expected a GeoJSON line geometry, Feature, or FeatureCollection.');
  const features=root.type==='FeatureCollection'?root.features:root.type==='Feature'?[root]:[{type:'Feature',geometry:root}];
  if(!Array.isArray(features)||!features.length||features.length>featureLimit)throw Error('Use a GeoJSON file with 1–1,000 features.');
  const hits=[];
  let lines=0,positions=0,skipped=0;
  for(const [f,feature] of features.entries()){
    const where='Feature '+(f+1);
    if(!object(feature)||feature.type!=='Feature'||!(feature.geometry===null||object(feature.geometry)))throw Error(where+' does not contain a GeoJSON geometry or null.');
    const g=feature.geometry;
    if(g===null||skippedTypes.has(g.type)){skipped++;continue;}
    const parts=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:null;
    if(!Array.isArray(parts)||!parts.length)throw Error(where+' needs a nonempty LineString or MultiLineString; GeometryCollection is not scanned.');
    for(const [p,path] of parts.entries()){
      if(!Array.isArray(path)||path.length<2)throw Error(where+', part '+(p+1)+' needs at least two positions.');
      positions+=path.length;
      if(positions>positionLimit)throw Error('Use at most 50,000 line positions.');
      lines++;
      let previous;
      for(const [i,point] of path.entries()){
        if(!Array.isArray(point)||![2,3].includes(point.length)||!point.every(Number.isFinite)||Math.abs(point[0])>180||Math.abs(point[1])>90)
          throw Error(where+', part '+(p+1)+', position '+(i+1)+' needs two or three finite numeric coordinates, longitude before latitude, within geographic ranges.');
        const lon=point[0];
        if(i&&longJump(lon,previous))hits.push([f+1,p+1,i,i+1,Math.abs(lon)===180&&Math.abs(previous)===180?'dateline_alias_jump':'longitude_jump_over_180']);
        previous=lon;
      }
    }
  }
  if(!lines)throw Error('No LineString or MultiLineString geometry was found.');
  return {features:features.length,lines,positions,skipped,hits,fictional:text.length<=4096&&synthetic.has(fixtureKey(root))};
}
const pos=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function encodeSummary(summary){
  if(summary.hits.length<=3000)return JSON.stringify(summary);
  const {hits,...counts}=summary;
  // The next position is always from + 1. Fixed-width position codes keep the
  // hidden, coordinate-free summary bounded even if almost every segment jumps.
  const code=(n,width)=>n.toString(36).padStart(width,'0');
  return JSON.stringify({...counts,packedHits:hits.map(([f,p,a,,kind])=>
    code(f,2)+code(p,3)+code(a,4)+(kind==='dateline_alias_jump'?'1':'0')).join('')});
}
function readCapture(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a GeoJSON line file or use the fictional example.');}
  const invalid=()=>{throw Error('The local GeoJSON summary is invalid. Reopen the file.');};
  if(!d||!pos(d.features,1,featureLimit)||!pos(d.positions,2,positionLimit)||!pos(d.lines,1,Math.floor(d.positions/2))||!pos(d.skipped,0,d.features-1))invalid();
  if(Object.hasOwn(d,'packedHits')){
    const s=d.packedHits;
    if(typeof s!=='string'||Object.hasOwn(d,'hits')||s.length%packedWidth||s.length>(d.positions-d.lines)*packedWidth||/[^a-z0-9]/.test(s))invalid();
    d.hits=[];
    for(let offset=0;offset<s.length;offset+=packedWidth){
      const f=parseInt(s.slice(offset,offset+2),36),p=parseInt(s.slice(offset+2,offset+5),36),a=parseInt(s.slice(offset+5,offset+9),36),k=s[offset+9];
      if(k!=='0'&&k!=='1')invalid();
      d.hits.push([f,p,a,a+1,k==='1'?'dateline_alias_jump':'longitude_jump_over_180']);
    }
  }
  if(!Array.isArray(d.hits)||d.hits.length>d.positions-d.lines||d.hits.some(x=>!Array.isArray(x)||x.length!==5||!pos(x[0],1,d.features)||!pos(x[1],1,d.lines)||!pos(x[2],1,d.positions-1)||x[3]!==x[2]+1||!Object.hasOwn(label,x[4])))invalid();
  return d;
}
globalThis.KitPack=[{
 id:'geojson-antimeridian-line-jump-check',title:'GeoJSON line antimeridian longitude jump check',zh:'GeoJSON 线路跨日期变更线跳变核对',
 desc:'Locate consecutive longitude jumps over 180° within GeoJSON LineString and MultiLineString parts. Check where a route may need a separate antimeridian cut in the delivery file.',
 zhDesc:'定位 GeoJSON LineString 或 MultiLineString 的同段相邻点经度跳变，帮助找出需要复核的跨日期变更线线路。',
 evidence:['https://www.rfc-editor.org/rfc/rfc7946.html#section-3.1.9','https://github.com/Outdooractive/gis-tools/issues/408','https://github.com/opengeospatial/poi/issues/63'],
 fields:[['capture','Local line segment summary',JSON.stringify(parse(example)),'area']],
 fixture:example,repairedFixture:repaired,offlineInvalidFile:'geojson-line-file',maxInputChars:550000,
 async readLocal(file){
  if(!file.size||file.size>2*1024*1024)throw Error('Open a plain UTF-8 GeoJSON file up to 2 MiB.');
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Choose a UTF-8 GeoJSON file.');}
  return encodeSummary(parse(text));
 },
 isFictionalRun({capture}){try{return readCapture(capture).fictional===true;}catch{return false;}},
 run({capture}){
  const {features,lines,positions,skipped,hits}=readCapture(capture);
  return ['Features: '+features+'. Line parts: '+lines+'. Line positions: '+positions+'. Skipped nonline or null features: '+skipped+'. Findings: '+hits.length+'.',
    ...hits.slice(0,80).map(([f,p,a,b,k])=>`Feature ${f}, part ${p}, positions ${a} to ${b}: ${label[k]}`),
    ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'No comparison between separate parts. This does not infer the intended route, test a renderer, or modify the file.'].join('\n');
 },
 reviewCsv({capture}){return 'feature,part,from_position,to_position,issue\r\n'+readCapture(capture).hits.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Features: 2. Line parts: 1. Line positions: 2. Skipped nonline or null features: 1. Findings: 1.\nFeature 1, part 1, positions 1 to 2: Consecutive written longitudes differ by more than 180°.\nNo comparison between separate parts. This does not infer the intended route, test a renderer, or modify the file.'
}];
})();
