(() => {
'use strict';
const example={tilejson:'3.0.0',scheme:'tms',tiles:['https://tiles.example.invalid/{z}/{x}/{y}.pbf']};
const sample=JSON.stringify(example,null,2);
function read(raw){
  if(typeof raw!=='string'||raw.length>120000)throw Error('Use a saved TileJSON response up to 120,000 characters.');
  let obj;
  try{obj=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Paste the saved TileJSON JSON body, not a URL.');}
  // Grammar is valid. Recover only root member names lost by JSON.parse.
  const seen=new Set();
  let depth=0;
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(ch==='{'||ch==='[')depth++;
    else if(ch==='}'||ch===']')depth--;
    else if(ch==='"'){
      const start=i;
      for(i++;i<raw.length&&raw[i]!=='"';i++)if(raw[i]==='\\')i++;
      if(depth!==1)continue;
      let next=i+1;
      while(next<raw.length&&/\s/.test(raw[next]))next++;
      if(raw[next]!==':')continue;
      const name=JSON.parse(raw.slice(start,i+1));
      if(!['scheme','tilejson','tiles'].includes(name))continue;
      if(seen.has(name))throw Error('TileJSON repeats '+name+'. Keep one top-level declaration before comparing tile rows.');
      seen.add(name);
    }
  }
  if(!['2.2.0','3.0.0'].includes(obj?.tilejson)||!Array.isArray(obj.tiles)||!obj.tiles.length||!obj.tiles.every(t=>typeof t==='string'&&t.trim()))
    throw Error('Use TileJSON 2.2.0 or 3.0.0 with at least one advertised tile template.');
  if(Object.hasOwn(obj,'scheme')&&obj.scheme!=='xyz'&&obj.scheme!=='tms')throw Error('The declared scheme must be exactly xyz or tms.');
  return obj;
}
function xyz(raw,label){
  const match=/^(\d{1,2})\/(\d{1,10})\/(\d{1,10})$/.exec(String(raw??'').trim());
  if(!match)throw Error(label+': enter numeric z/x/y only, not a URL.');
  const [,zs,xs,ys]=match,z=Number(zs),x=Number(xs),y=Number(ys),width=2**z;
  if(z>31||x>=width||y>=width)throw Error(label+': use zoom 0–31 with rows and columns within that zoom grid.');
  return {z,x,y,width};
}
const demoRun=({capture,requested,observed})=>{
  try{const obj=read(capture);return Object.keys(obj).length===3&&obj.scheme===example.scheme&&obj.tiles.length===1&&obj.tiles[0]===example.tiles[0]&&requested.trim()==='3/2/1'&&['3/2/1','3/2/2','3/2/6'].includes(observed.trim());}catch{return false;}
};
function run({capture,requested,observed}){
  const obj=read(capture),scheme=obj.scheme??'xyz',a=xyz(requested,'Reference tile');
  const inverted=a.width-1-a.y,expected=scheme==='tms'?inverted:a.y;
  let result='No observed request entered.';
  if(String(observed??'').trim()){
    const b=xyz(observed,'Observed request');
    result=b.z!==a.z||b.x!==a.x?'Different zoom or column; not comparable.':a.z===0?'Zoom zero cannot distinguish XYZ from TMS.':b.y===expected?
      'The observed row matches the declared convention.':b.y===(scheme==='tms'?a.y:inverted)?
      'The observed row matches the opposite convention. Check where the client or server flips Y.':
      'The observed row matches neither convention for this reference tile.';
  }
  return ['TileJSON scheme: '+scheme+(Object.hasOwn(obj,'scheme')?' (explicit).':' (default; scheme omitted).'),
    'Expected request z/x/y: '+a.z+'/'+a.x+'/'+expected+'.',result,
    'For one global Web Mercator tile. Does not fetch templates, inspect an MBTiles database or prove map rendering.'].join('\n');
}
globalThis.KitPack=[{
  id:'tilejson-scheme-request-row-readback',title:'TileJSON XYZ/TMS request row check',zh:'TileJSON XYZ/TMS 请求行号核对',
  desc:'Compare one observed HTTP tile request with the XYZ or TMS convention in a saved TileJSON response. Check a possible Y flip without fetching tiles.',
  zhDesc:'按保存的 TileJSON 声明核对一条实际 HTTP 瓦片请求，区分 Y 翻转、范围错误和无法比较。不请求瓦片。',
  evidence:['https://github.com/mapbox/tilejson-spec/tree/master/3.0.0#315-scheme','https://github.com/maplibre/martin/issues/1716','https://github.com/visgl/tangram.gl/pull/270','https://github.com/mapbox/tilejson-spec/tree/master/2.2.0'],
  fields:[['capture','Saved TileJSON 2.2.0 or 3.0.0 response',sample,'area'],['requested','Reference tile in XYZ (z/x/y)','3/2/1','text'],['observed','Observed HTTP tile coordinates (z/x/y, optional)','3/2/1','text']],
  validateJsonFile(_key,raw){read(raw);},isFictionalRun:demoRun,run,
  expected:'TileJSON scheme: tms (explicit).\nExpected request z/x/y: 3/2/6.\nThe observed row matches the opposite convention. Check where the client or server flips Y.\nFor one global Web Mercator tile. Does not fetch templates, inspect an MBTiles database or prove map rendering.'
}];
})();
