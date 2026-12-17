(()=>{
'use strict';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(o,k)=>obj(o)&&Object.hasOwn(o,k);
const gradient=['interpolate',['linear'],['line-progress'],0,'#057e91',1,'#d24234'];
const make=lineMetrics=>JSON.stringify({version:8,sources:{route:{type:'geojson',data:{type:'LineString',coordinates:[[0,0],[1,1]]},...(lineMetrics?{lineMetrics:true}:{})}},
  layers:[{id:'route-preview',type:'line',source:'route',paint:{'line-gradient':gradient}}]},null,2);
const fixture=make(false),repairedFixture=make(true);
function dashExample(mode){
  const style=JSON.parse(repairedFixture);
  const line=style.layers[0];
  style.layers.unshift({id:'background',type:'background'});
  if(mode==='same')line.paint['line-dasharray']=[1,2];
  if(mode==='separate')style.layers.push({id:'route-dashes',type:'line',source:'route',paint:{'line-dasharray':[1,2]}});
  return JSON.stringify(style);
}
const fixtures=[fixture,repairedFixture].map(x=>JSON.stringify(JSON.parse(x)))
  .concat(['same','removed','separate'].map(dashExample));
const messages={
  source_unresolved:'No matching source declaration in this saved style.',
  source_not_geojson:'The declared source is not GeoJSON.',
  metrics_not_enabled:'The GeoJSON source does not explicitly set lineMetrics to true.',
  dash_declared:'line-dasharray is declared on the same layer.',
  pattern_declared:'line-pattern is declared on the same layer.'
};
const scope='Static style declarations only. No source is loaded and no gradient, expression or rendering is tested.';
function decode(text){
  if(typeof text!=='string'||text.length>160000)throw Error('Use one saved style JSON document up to 160,000 characters.');
  let style;
  try{style=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Open or paste one valid style JSON document.');}
  if(!obj(style)||style.version!==8||!obj(style.sources)||!Array.isArray(style.layers)||style.layers.length>2000)
    throw Error('Expected standalone style v8 JSON with a sources object and up to 2,000 layers.');
  if(style.layers.some(x=>!obj(x)||typeof x.type!=='string'))
    throw Error('Each style layer must be an object with an explicit type.');
  return style;
}
function scan(style){
  let checked=0;const issues=[];
  for(const [i,layer] of style.layers.entries()){
    if(layer.type!=='line'||!own(layer.paint,'line-gradient'))continue;
    ++checked;
    const add=issue=>issues.push([i+1,issue]);
    const source=typeof layer.source==='string'&&own(style.sources,layer.source)?style.sources[layer.source]:null;
    if(!obj(source)||typeof source.type!=='string')add('source_unresolved');
    else if(source.type!=='geojson')add('source_not_geojson');
    else if(!own(source,'lineMetrics')||source.lineMetrics!==true)add('metrics_not_enabled');
    if(own(layer.paint,'line-dasharray'))add('dash_declared');
    if(own(layer.paint,'line-pattern'))add('pattern_declared');
  }
  return {checked,issues};
}
globalThis.KitPack=[{
  id:'maplibre-line-gradient-source-check',title:'MapLibre line-gradient source check',zh:'MapLibre 线渐变数据源核对',
  desc:'Open or paste one MapLibre style. Locate line-gradient layers with a non-GeoJSON source, missing lineMetrics: true, or conflicting dash or pattern declarations.',
  zhDesc:'打开或粘贴一份 MapLibre 样式，定位线渐变图层的非 GeoJSON 源、未启用 lineMetrics 或同时声明虚线和图案的问题。',
  evidence:['https://maplibre.org/maplibre-style-spec/layers/#line-gradient','https://maplibre.org/maplibre-gl-js/docs/examples/create-a-gradient-line-using-an-expression/','https://github.com/maplibre/maplibre-gl-js/issues/8096'],
  fields:[['style','Or paste the MapLibre style JSON',fixture,'area']],
  fixture,repairedFixture,discardPriorOnFile:true,
  validateJsonFile(_key,text){decode(text);},
  isFictionalRun({style}){try{return fixtures.includes(JSON.stringify(decode(style)));}catch{return false;}},
  run({style}){
    const {checked,issues}=scan(decode(style));
    return ['Lines with line-gradient: '+checked+'. Findings: '+issues.length+'.',
      ...(checked?[]:['No explicit line-gradient declaration was found on a line layer.']),
      ...issues.slice(0,80).map(([pos,code])=>'Style layer '+pos+': '+messages[code]),
      ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),scope].join('\n');
  },
  reviewCsv({style}){return 'style_layer_position,issue\r\n'+scan(decode(style)).issues.map(pair=>pair.join(',')+'\r\n').join('');},
  expected:'Lines with line-gradient: 1. Findings: 1.\nStyle layer 1: The GeoJSON source does not explicitly set lineMetrics to true.\n'+scope
}];
})();
