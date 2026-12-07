(() => {
'use strict';
const approved='https://tiles.example.invalid';
const bad={tilejson:'3.0.0',tiles:[
  'https://tiles.example.invalid/base/{z}/{x}/{y}.pbf?v=2',
  'https://backend.example.invalid/base/{z}/{x}/{y}.pbf?v=2',
  '/base/{z}/{x}/{y}.pbf',
]};
const good={tilejson:'3.0.0',tiles:[
  bad.tiles[0],'https://tiles.example.invalid/base/{z}/{x}/{y}.pbf?v=3',
]};
const sample=JSON.stringify(bad,null,2),control=JSON.stringify(good,null,2);
function absolute(raw){
  if(typeof raw!=='string'||raw.length>4096||/[\s\\\u0000-\u001f\u007f]/u.test(raw))return null;
  const auth=/^https?:\/\/([^/?#]+)/i.exec(raw)?.[1];
  if(!auth||/[{}@]/.test(auth))return null;
  try{
    const u=new URL(raw);
    return u.username||u.password||u.hostname.includes('*')?null:u;
  }catch{return null;}
}
function origins(text){
  if(typeof text!=='string'||text.length>2048)throw Error('Supply up to 12 independently approved HTTP(S) origins.');
  const entries=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!entries.length||entries.length>12)throw Error('Supply 1–12 independently approved origins, one per line.');
  return new Set(entries.map(line=>{
    const u=absolute(line);
    if(!u||!/^https?:\/\/[^/?#]+\/?$/i.test(line))
      throw Error('Each approved entry must be a plain HTTP(S) origin, with no credentials, path, query, fragment or wildcard.');
    return u.origin;
  }));
}
function tiles(text){
  if(typeof text!=='string'||text.length>524288)throw Error('Choose a TileJSON file up to 512 KiB.');
  let data;try{data=JSON.parse(text);}catch{throw Error('Open or paste a valid TileJSON JSON object.');}
  if(data?.tilejson!=='3.0.0'||!Array.isArray(data.tiles)||data.tiles.length<1||data.tiles.length>100)
    throw Error('Expected TileJSON 3.0.0 with 1–100 declared tile endpoints.');
  return data.tiles;
}
function run({capture,allowed}){
  const observed=tiles(capture),allow=origins(allowed),findings=[];
  for(const [i,entry] of observed.entries()){
    const u=absolute(entry);
    if(!u)findings.push([i+1,'NOT_ABSOLUTE_HTTP_TILE_ENDPOINT']);
    else if(entry.includes('#'))findings.push([i+1,'ENDPOINT_HAS_FRAGMENT']);
    else if(!allow.has(u.origin))findings.push([i+1,'ORIGIN_NOT_APPROVED']);
  }
  return ['Endpoints: '+observed.length+'. Approved-origin matches: '+(observed.length-findings.length)+'. Findings: '+findings.length+'.',
    ...findings.map(([row,code])=>'Endpoint '+row+': '+code+'.'),
    'Compares HTTP(S) scheme, host and effective port. No endpoint requests, URL rewriting, token checks or tile payload validation.'].join('\n');
}
globalThis.KitPack=[{
 id:'tilejson-endpoint-origin-review',title:'TileJSON tile endpoint origin check',zh:'TileJSON 瓦片端点来源核对',
 desc:'Compare the tile endpoint origins from one saved TileJSON 3 response with approved CDN or proxy origins. Catch wrong hosts, ports, schemes and non-absolute endpoints without opening any URL.',
 zhDesc:'将保存的 TileJSON 3 瓦片端点与已批准的 CDN 或代理来源对照，定位错误的主机、协议、端口或非绝对地址，不访问任何端点。',
 evidence:['https://github.com/mapbox/tilejson-spec/tree/master/3.0.0#32-tiles','https://github.com/maplibre/martin/issues/2524','https://github.com/mfuhrmann/spieli/pull/834'],
 fields:[['capture','Saved TileJSON response',sample,'area'],['allowed','Approved origins (one per line)',approved,'area']],
 fixture:sample,controlFixture:control,
 isFictionalRun({capture}){try{return [bad,good].some(x=>JSON.stringify(tiles(capture))===JSON.stringify(x.tiles));}catch{return false;}},
 run,
 expected:'Endpoints: 3. Approved-origin matches: 1. Findings: 2.\nEndpoint 2: ORIGIN_NOT_APPROVED.\nEndpoint 3: NOT_ABSOLUTE_HTTP_TILE_ENDPOINT.\nCompares HTTP(S) scheme, host and effective port. No endpoint requests, URL rewriting, token checks or tile payload validation.',
}];
})();
