(() => {
'use strict';
const make=ids=>JSON.stringify({type:'FeatureCollection',features:ids.map((id,i)=>({
  type:'Feature',id,properties:{asset_id:['marker-a','marker-a','marker-c',null][i]},
  geometry:{type:'Point',coordinates:[-10+i,45]}
}))},null,2);
const example=make([7,'7',7,null]),aligned=make([7,'7',8,9]);
const examples=new Set([example,aligned].map(x=>JSON.stringify(JSON.parse(x))));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const has=(x,k)=>object(x)&&Object.hasOwn(x,k);
const labels={
  missing_id:'has no ID at the selected location.',
  unsupported_id:'has an unsupported ID; use a string or a finite number, and quote integers outside the safe range.',
  duplicate_id:'repeats the ID first used at feature'
};
function decode(raw){
  if(typeof raw!=='string'||raw.length>160000)throw Error('Use one local GeoJSON file up to 160,000 characters.');
  let src;try{src=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Open or paste valid UTF-8 GeoJSON.');
  }
  if(!object(src)||src.type!=='FeatureCollection'||!Array.isArray(src.features)||src.features.length>2000)
    throw Error('Expected one GeoJSON FeatureCollection with up to 2,000 features.');
  return src;
}
function compare({geojson,promote}){
  if(typeof promote!=='string'||promote.length>240)throw Error('Use an exact promoteId property name of up to 240 characters.');
  const {features}=decode(geojson);
  const seen=new Map(),issues=[];
  for(const [i,f] of features.entries()){
    const pos=i+1;
    if(!object(f)||f.type!=='Feature')throw Error('Position '+pos+' is not a GeoJSON Feature.');
    const id=promote===''?has(f,'id')?f.id:undefined:has(f.properties,promote)?f.properties[promote]:undefined;
    if(id==null)issues.push([pos,'','missing_id']);
    else if(typeof id!=='string'&&!(typeof id==='number'&&Number.isFinite(id)&&(!Number.isInteger(id)||Number.isSafeInteger(id))))
      issues.push([pos,'','unsupported_id']);
    else if(seen.has(id))issues.push([pos,seen.get(id),'duplicate_id']);
    else seen.set(id,pos);
  }
  return {count:features.length,issues};
}
globalThis.KitPack=[{
 id:'maplibre-geojson-feature-id-check',title:'MapLibre GeoJSON updateData feature ID check',zh:'MapLibre GeoJSON 增量更新要素 ID 核对',
 desc:'Check one GeoJSON FeatureCollection for missing and repeated updateData IDs. Compare top-level Feature.id or one exact promoteId property, before debugging the renderer.',
 zhDesc:'检查一份 GeoJSON FeatureCollection 的增量更新 ID 缺失与重复，支持顶层 Feature.id 或一个精确的 promoteId 属性。',
 evidence:['https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/#updatedata','https://www.rfc-editor.org/rfc/rfc7946.html#section-3.2','https://github.com/maplibre/maplibre-gl-js/pull/1605'],
 fields:[['geojson','GeoJSON FeatureCollection',example,'area'],['promote','Exact promoteId property name (optional)','','text']],
 fixture:example,repairedFixture:aligned,discardPriorOnFile:true,
 validateJsonFile(_key,raw){decode(raw);},
 isFictionalRun({geojson}){try{return examples.has(JSON.stringify(decode(geojson)));}catch{return false;}},
 run(input){
   const {count,issues}=compare(input);
   return ['Features: '+count+'. ID findings: '+issues.length+'.',
     ...issues.slice(0,80).map(([i,first,k])=>'Feature '+i+' '+labels[k]+(first?' '+first+'.':'')),
     ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
     'Checks only IDs in this file; does not validate geometry, generated IDs, update payloads or rendering.'].join('\n');
 },
 reviewCsv(input){return 'feature_position,first_feature_position,issue\r\n'+compare(input).issues.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Features: 4. ID findings: 2.\nFeature 3 repeats the ID first used at feature 1.\nFeature 4 has no ID at the selected location.\nChecks only IDs in this file; does not validate geometry, generated IDs, update payloads or rendering.'
}];
})();
