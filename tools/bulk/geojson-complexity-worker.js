'use strict';
const sizeLimit=48*1024*1024,positionsLimit=2000000;
const sample='{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[0,0],[3,0],[3,3],[0,3],[0,0]],[[1,1],[1,2],[2,2],[2,1],[1,1]]]}},{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[2,2]}}]}';
const compact='{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[0,0],[3,0],[3,3],[0,3],[0,0]]]}},{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[2,2]}}]}';
function measure(text,bytes){
  if(!Number.isInteger(bytes)||bytes<1||bytes>sizeLimit)throw Error('Choose one uncompressed GeoJSON file up to 48 MiB.');
  let data;try{data=JSON.parse(text);}catch{throw Error('Use plain GeoJSON JSON, not a script, ZIP or gzip file.');}
  const features=data?.features;
  if(data?.type!=='FeatureCollection'||!Array.isArray(features)||features.length>50000)throw Error('Expected a GeoJSON FeatureCollection with at most 50,000 features.');
  let polygonFeatures=0,polygons=0,rings=0,positions=0,skipped=0;
  const top=[];
  for(const [index,f] of features.entries()){
    if(f?.type!=='Feature'||!Object.hasOwn(f,'geometry'))throw Error('Entry '+(index+1)+' is not a Feature with a geometry member.');
    const g=f.geometry,kind=g?.type,n=index+1;
    if(g===null||['Point','MultiPoint','LineString','MultiLineString','GeometryCollection'].includes(kind)){skipped++;continue;}
    if(kind!=='Polygon'&&kind!=='MultiPolygon')throw Error('Feature '+n+' has an unsupported geometry type.');
    if(!Array.isArray(g.coordinates)||!g.coordinates.length)throw Error('Feature '+n+' has no polygon coordinate arrays.');
    let count=0,localRings=0;
    for(const part of (kind==='Polygon'?[g.coordinates]:g.coordinates)){
      if(!Array.isArray(part)||!part.length)throw Error('Feature '+n+' has an empty polygon part.');
      for(const ring of part){
        if(!Array.isArray(ring)||ring.length<4)throw Error('Feature '+n+' has a ring with fewer than four positions.');
        if(positions+count+ring.length>positionsLimit)throw Error('Limit of 2,000,000 polygon positions exceeded.');
        for(const point of ring){
          if(!Array.isArray(point)||point.length<2||point.length>3||!point.every(Number.isFinite))
            throw Error('Feature '+n+' has a polygon position without two or three finite numeric ordinates.');
        }
        count+=ring.length;localRings++;
      }
    }
    polygonFeatures++;polygons+=kind==='Polygon'?1:g.coordinates.length;rings+=localRings;positions+=count;
    top.push([n,count,localRings]);
  }
  top.sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
  return {bytes,features:features.length,polygonFeatures,polygons,rings,positions,skipped,top:top.slice(0,10),
    fictional:text.length<2000&&[sample,compact].some(s=>JSON.stringify(data)===s)};
}
async function read(file){
  if(!file.size||file.size>sizeLimit)throw Error('Choose one uncompressed GeoJSON file up to 48 MiB.');
  let decoded;try{decoded=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Use an uncompressed UTF-8 GeoJSON file.');}
  return measure(decoded,file.size);
}
if(typeof module!=='undefined')module.exports={measure,read,sample,compact};
if(typeof self!=='undefined'){
  self.onmessage=async({data})=>{
    try{self.postMessage({value:await read(data)});}
    catch(error){self.postMessage({error:error.message||'Could not read the local file.'});}
  };
  self.postMessage({ready:true});
}
