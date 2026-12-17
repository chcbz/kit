(() => {
'use strict';
const geo='https://www.rfc-editor.org/rfc/rfc7946.html';
const f=(k,l,v,t='text')=>[k,l,v,t];
const unit=1000000000n;
function decimal(raw,label){
  const m=/^(-?)(\d{1,12})(?:\.(\d{1,9}))?$/.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs a plain decimal, up to 12 whole and 9 fractional digits.');
  return (m[1]?-1n:1n)*(BigInt(m[2])*unit+BigInt((m[3]||'').padEnd(9,'0')));
}
function fmt(n,digits=9){
  const base=10n**BigInt(digits),a=n<0n?-n:n,b=String(a%base).padStart(digits,'0').replace(/0+$/,'');
  return (n<0n?'-':'')+a/base+(b?'.'+b:'');
}
function pair(raw,label,parse=decimal){
  const a=String(raw??'').split(',');
  if(a.length!==2)throw Error(label+' needs a comma-separated pair.');
  return a.map((s,i)=>parse(s,label+' value '+(i+1)));
}
function whole(raw,label,min=0n,max=2147483647n){
  const s=String(raw??'').trim();
  if(!/^-?\d{1,10}$/.test(s)||BigInt(s)<min||BigInt(s)>max)throw Error(label+' needs an integer in '+min+'–'+max+'.');
  return BigInt(s);
}
const mbtilesZoom=(s,label)=>Number(whole(s,label,0n,30n));
function mbtilesZoomRows(rows){
  const csv=String(rows??'');
  if(csv.length>2500)throw Error('Use the grouped query, not individual tile rows.');
  const [header,...records]=csv.trim().split(/\r\n?|\n/);
  if(header!=='zoom_level,tile_count')throw Error('Paste or open the grouped CSV including zoom_level,tile_count header.');
  const found=new Map();
  for(const [i,record] of records.entries()){
    const parts=record.split(',').map(s=>s.trim());
    if(parts.length!==2||!/^\d{1,19}$/.test(parts[1])||BigInt(parts[1])<1n||BigInt(parts[1])>9223372036854775807n)
      throw Error('CSV line '+(i+2)+' needs a zoom and a positive SQLite row count.');
    const zoom=mbtilesZoom(parts[0],'CSV line '+(i+2)+' zoom');
    if(found.has(zoom))throw Error('Duplicate grouped zoom '+zoom+'; use one complete query result.');
    found.set(zoom,BigInt(parts[1]));
  }
  return found;
}
const mbtilesSample='zoom_level,tile_count\n2,1\n3,4\n5,21\n6,70';
const zoomCsvIdentity=raw=>[...mbtilesZoomRows(raw)].sort(([a],[b])=>a-b).map(([z,n])=>z+':'+n).join(',');
const pmtilesHeaderLength=127,pmtilesAddressSpace=1n<<64n;
const pmtilesSpanLabels=['Root directory','JSON metadata','Leaf directories','Tile data'];
const pmtilesSpanKeys=['root_directory','json_metadata','leaf_directories','tile_data'];
const pmtilesSample=[
  '504d54696c657303',
  '7f00000000000000','1900000000000000',
  '9800000000000000','3200000000000000',
  'ca00000000000000','0000000000000000',
  'ca00000000000000','2c01000000000000',
  '000000000000000000000000000000000000000000000000',
  '00010101',
  '000000000000000000000000000000000000000000000000000000'
].join('');
function pmtilesHeaderSpans(value){
  const source=String(value??'');
  if(source.length>1100)throw Error('Paste only the first 127 bytes, not a full file dump.');
  const hex=source.replace(/[ \r\n\t]/g,'');
  if(!/^[0-9a-f]{254}$/i.test(hex))throw Error('Enter exactly 127 bytes as hex without offsets or an ASCII column.');
  if(hex.slice(0,14).toLowerCase()!=='504d54696c6573')throw Error('Missing PMTiles magic. Confirm this is the first 127 bytes of the archive.');
  if(hex.slice(14,16)!=='03')throw Error('This tool reads PMTiles version 3 only.');
  const bytes=Uint8Array.from(hex.match(/../g),b=>parseInt(b,16)), view=new DataView(bytes.buffer);
  return pmtilesSpanLabels.map((name,i)=>{
    const start=view.getBigUint64(8+16*i,true),length=view.getBigUint64(16+16*i,true);
    return {name,key:pmtilesSpanKeys[i],start,length,end:start+length};
  });
}
function points(raw){
  const s=String(raw??'');
  if(s.length>45000)throw Error('Paste no more than 45,000 characters.');
  const a=s.split(/\r\n?|\n/).map((v,i)=>[v.trim(),i+1]).filter(([v])=>v);
  if(!a.length||a.length>1000)throw Error('Supply 1–1,000 positions.');
  return a;
}
function worldFile(raw){
  const a=points(raw);
  if(a.length!==6)throw Error('World file needs six values in A,D,B,E,C,F order.');
  return a.map(([s,i])=>decimal(s,'World-file line '+i));
}
function worldFileForCorner(raw){
  const [A,D,B,E,C,F]=worldFile(raw);
  if(A*E===B*D)throw Error('The world-file grid is singular.');
  return [A,D,B,E,C,F];
}
function bareTransform(raw){
  return raw.startsWith('[')&&raw.endsWith(']')?raw.slice(1,-1).trim():raw;
}
const gridDigits=20;
function gridNumber(raw,label){
  const m=/^([+-]?)(\d{1,24})(?:\.(\d{1,24}))?(?:[eE]([+-]?\d{1,2}))?$/.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs a finite decimal number.');
  const [,sign,w,frac='',exp='0']=m;
  const digits=(w+frac).replace(/^0+/,'');
  if(!digits)return 0n;
  const tail=digits.match(/0*$/)[0].length;
  const significant=digits.slice(0,digits.length-tail),shift=gridDigits+Number(exp)-frac.length+tail;
  if(shift<0||significant.length+shift>24+gridDigits)throw Error(label+' needs at most 24 whole and 20 fractional decimal places.');
  return (sign==='-'?-1n:1n)*BigInt(significant)*10n**BigInt(shift);
}
function gridTransform(raw,label){
  const text=String(raw??'').trim();
  const values=text.length<=480?bareTransform(text).split(','):[];
  if(values.length!==6)throw Error(label+' needs six comma-separated values in GDAL order.');
  const gt=values.map((v,i)=>gridNumber(v,label+' GT('+i+')'));
  if(gt[1]*gt[5]===gt[2]*gt[4])throw Error(label+' has a singular grid.');
  return gt;
}
function gridInts(raw,n,label,minimums){
  const items=String(raw??'').trim().split(/\s*,\s*|\s+/);
  if(items.length!==n)throw Error(label+' needs '+n+' whole values.');
  return items.map((v,i)=>whole(v,label+' value '+(i+1),minimums[i]));
}
function gridPoint(g,col,row){
  return [g[0]+g[1]*col+g[2]*row,g[3]+g[4]*col+g[5]*row];
}
function gridRatio(n,d){
  if(n%d===0n)return fmt(n/d,gridDigits);
  const a=n<0n?-n:n,b=(a*2n+d)/(2n*d);
  return '≈'+fmt(n<0n?-b:b,gridDigits);
}
function inverseGridAxis(n,d){
  const q=n/d,r=n%d;
  return [gridRatio(n*10n**BigInt(gridDigits),d),q-(r<0n?1n:0n),r===0n];
}
function lonLat(a,label){
  if(a[0]<-180n*unit||a[0]>180n*unit||a[1]<-90n*unit||a[1]>90n*unit)throw Error(label+' has longitude or latitude outside the supported geographic range.');
  return a;
}
// Keep the original coordinate token: JSON.parse may round across an edge.
function bboxNumber(raw,label,height=false){
  const s=raw.trim();
  const m=s.length<=64&&/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d{1,3}))?$/.exec(s);
  if(!m)throw Error(label+' needs decimal coordinates (up to 64 characters and 3 exponent digits).');
  const fraction=m[3]||'';
  const digits=(m[2]+fraction).replace(/^0+/,'');
  if(!digits)return 0n;
  const scale=9+Number(m[4]||0)-fraction.length;
  if(scale<0&&(-scale>=digits.length||/[^0]/.test(digits.slice(scale))))
    throw Error(label+' needs at most 9 fractional digits after expansion. No rounding was applied.');
  if(height&&digits.length+scale>21)throw Error(label+' supports elevation up to 12 whole digits.');
  if(!height&&digits.length+scale>12)throw Error(label+' has a coordinate outside the supported geographic range.');
  const exact=scale<0?digits.slice(0,scale):digits+'0'.repeat(scale);
  return (m[1]?-1n:1n)*BigInt(exact);
}
function bboxParts(raw,n,label){
  const s=String(raw??'').trim();
  const array=s.startsWith('[')&&s.endsWith(']');
  const parts=(array?s.slice(1,-1):s).split(',');
  const allowed=n===4?[4,6]:[n];
  if(!allowed.includes(parts.length)||parts.some(x=>/[\[\]]/.test(x)))throw Error(label+' needs '+allowed.join(' or ')+' comma-separated values or a flat bracketed array of that length.');
  return parts.map((x,i)=>bboxNumber(x,label,parts.length%3===0&&i%3===2));
}
function bboxCorners(raw){
  const values=bboxParts(raw,4,'Bounding box');
  const axes=values.length/2;
  const [w,s,low]=lonLat(values.slice(0,axes),'Southwest corner'),[e,n,high]=lonLat(values.slice(axes),'Northeast corner');
  if(axes===3&&low>high)throw Error('Minimum elevation exceeds maximum elevation.');
  if(s>n)throw Error('South latitude exceeds north latitude.');
  return {w,s,e,n,low,high};
}
function declaredGeojsonBbox(raw){
  const text=String(raw??'').trim();
  if(text.length>160000)throw Error('Open or paste at most 160,000 characters of GeoJSON.');
  let doc;
  try{doc=JSON.parse(text);}catch{throw Error('Open or paste valid GeoJSON.');}
  if(!doc||!['Feature','FeatureCollection','Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon','GeometryCollection'].includes(doc.type))
    throw Error('Expected a GeoJSON Feature, FeatureCollection or geometry.');
  if(!Object.hasOwn(doc,'bbox'))throw Error('No top-level bbox. Use a document with declared bounds or enter the four bounds manually.');
  // Read the original number tokens; JSON.parse alone could round a too-precise coordinate.
  let depth=0,previous='',box;
  for(const token of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/gs)){
    const value=token[0];
    if(depth===1&&(previous==='{'||previous===',')&&value[0]==='"'&&JSON.parse(value)==='bbox'){
      if(box!==undefined)throw Error('The top-level bbox appears more than once.');
      const match=/^\s*:\s*(\[[^\[\]]*\])/.exec(text.slice(token.index+value.length));
      if(!match)throw Error('The top-level bbox must be a flat array of four or six numbers.');
      box=match[1];
    }
    if(value==='{'||value==='[')depth++;
    if(value==='}'||value===']')depth--;
    previous=value;
  }
  return bboxCorners(box);
}
const polygonLoadExample='{"bytes":269,"features":2,"polygonFeatures":1,"polygons":1,"rings":2,"positions":10,"skipped":1,"top":[[1,10,2]],"fictional":true}';
function polygonLoadReceipt(raw){
  let data;try{data=JSON.parse(raw);}catch{throw Error('Choose a local GeoJSON file or run the example.');}
  const limits={bytes:50331648,features:50000,polygonFeatures:50000,polygons:500000,rings:500000,positions:2000000,skipped:50000};
  const int=(n,limit,min=0)=>Number.isInteger(n)&&n>=min&&n<=limit;
  if(!data||!Object.entries(limits).every(([key,max])=>int(data[key],max))||!data.bytes||
    data.features!==data.skipped+data.polygonFeatures||data.polygons<data.polygonFeatures||data.rings<data.polygons||data.positions<data.rings*4||
    !Array.isArray(data.top)||data.top.length!==Math.min(10,data.polygonFeatures)||
    !data.top.every(a=>Array.isArray(a)&&a.length===3&&int(a[0],data.features,1)&&int(a[1],data.positions,4)&&int(a[2],data.rings,1)&&a[1]>=a[2]*4))
    throw Error('This is not a valid polygon count receipt.');
  return data;
}
let polygonWorker=null,activePolygonRead=null;
const polygonPage=typeof document==='undefined'?null:document.querySelector('[data-kit-id="geojson-polygon-payload-budget-review"]');
function warmPolygonReader(){
  const worker=new Worker('geojson-complexity-worker-v1.js');
  polygonWorker=worker;
  worker.onmessage=({data})=>{
    if(data.ready){if(polygonPage)polygonPage.dataset.polygonReaderReady='true';return;}
    activePolygonRead?.finish(data.error,data.value);
  };
  worker.onerror=()=>{if(activePolygonRead)activePolygonRead.finish('Could not run the local polygon reader.',null,true);else closePolygonReader();};
}
function closePolygonReader(){
  polygonWorker?.terminate();polygonWorker=null;
  if(polygonPage)delete polygonPage.dataset.polygonReaderReady;
}
if(polygonPage)try{warmPolygonReader();}catch{/* Permit a second attempt on file selection. */}
function polygonLoadRead(file,canceled=()=>false){
  return new Promise((resolve,reject)=>{
    activePolygonRead?.finish('Read superseded.',null,true);
    if(!polygonWorker)warmPolygonReader();
    let timer;
    const finish=(error,value,reset=false)=>{
      clearInterval(timer);activePolygonRead=null;
      if(reset)closePolygonReader();
      if(error)reject(Error(error));else resolve(JSON.stringify(value));
    };
    activePolygonRead={finish};
    timer=setInterval(()=>{if(canceled())finish('Read canceled.',null,true);},100);
    try{polygonWorker.postMessage(file);}catch{finish('Could not open that file locally.',null,true);}
  });
}
globalThis.KitPack=[
 {id:'geojson-polygon-payload-budget-review',title:'GeoJSON polygon payload and position count',zh:'GeoJSON 多边形载荷与坐标位置统计',
   desc:'Read a local GeoJSON FeatureCollection to separate uncompressed file size from Polygon and MultiPolygon complexity. List the largest features by position count, without uploading or drawing any coordinates.',
   zhDesc:'本地读取 GeoJSON FeatureCollection，区分未压缩文件大小和多边形坐标数量。按位置数列出最大的要素，不上传或绘制坐标。',
   evidence:[geo+'#section-3.1.6','https://github.com/Leaflet/Leaflet/discussions/10652#discussioncomment-20171245','https://maplibre.org/maplibre-gl-js/docs/guides/large-data/'],
   fields:[f('capture','Local polygon complexity receipt',polygonLoadExample,'area')],offlineInvalidFile:'polygon-payload-file',readLocal:polygonLoadRead,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run({capture}){
     const d=polygonLoadReceipt(capture);
     return ['Local file: '+d.bytes+' bytes (uncompressed).','Features: '+d.features+'; polygon features: '+d.polygonFeatures+'; skipped non-polygon, null or collection geometry: '+d.skipped+'.',
       'Polygon parts: '+d.polygons+'; rings: '+d.rings+'; positions: '+d.positions+'.',
       ...d.top.map(([n,p,r])=>'Feature '+n+': '+p+' positions across '+r+' ring'+(r===1?'':'s')+'.'),
       'Top 10 polygon features at most. Ring closure positions count; winding, topology, transfer compression and browser rendering were not measured.'
     ].join('\n');
   },
   reviewCsv({capture}){return 'feature_position,polygon_positions,rings\r\n'+polygonLoadReceipt(capture).top.map(row=>row.join(',')+'\r\n').join('');},
   expected:'Local file: 269 bytes (uncompressed).\nFeatures: 2; polygon features: 1; skipped non-polygon, null or collection geometry: 1.\nPolygon parts: 1; rings: 2; positions: 10.\nFeature 1: 10 positions across 2 rings.\nTop 10 polygon features at most. Ring closure positions count; winding, topology, transfer compression and browser rendering were not measured.'},
  {id:'geojson-antimeridian-bbox-readback',title:'GeoJSON antimeridian bbox point readback',zh:'GeoJSON 跨日期变更线边界框点位核对',
   desc:'Split a GeoJSON bbox across the antimeridian into STAC Item Search paths or check a point against declared bounds. Runs locally without uploading your file.',
   zhDesc:'按西南东北读取二维 GeoJSON bbox，东经小于西经按跨日期变更线，输出经度跨度及一个点是否落在框内。不判断多边形包含。',
   evidence:[geo+'#section-5.2'],
   fields:[f('geojson','Saved GeoJSON with a declared bbox (optional)','', 'area'),
     f('bbox','BBox: west,south,east,north or west,south,minZ,east,north,maxZ','[177,-20,-178,-16]'),f('point','Point: longitude,latitude (add elevation in metres for 3D; blank for STAC paths)','[-179,-18]')],
   jsonFileExamples:{geojson:'{"type":"Point","bbox":[-179,-18,-179,-18],"coordinates":[-179,-18]}'},
   validateJsonFile(_field,text){declaredGeojsonBbox(text);},
   holdFailedFileInputs:true,
   failedFileLabels:{geojson:'GeoJSON'},
   quickDemos:{
     bboxSeam:{geojson:'',bbox:'[180,-5,-180,5]',point:''},
     bboxSeamPoint:{geojson:'',bbox:'[180,-5,-180,5]',point:'[-180,0]'},
     bboxBand:{geojson:'',bbox:'[-180,-5,180,5]',point:''},
     bboxHeight:{geojson:'',bbox:'[177,-20,40,-178,-16,1250]',point:''},
     bboxAbove:{geojson:'',bbox:'[177,-20,40,-178,-16,1250]',point:'[-179,-18,1251]'},
     bboxStac:{geojson:'',bbox:'[177,-20,-178,-16]',point:''},
     bboxEdge:{geojson:'',bbox:'[177,-1e-7,-178,1e-7]',point:'[179,1e-7]'},
     bboxOutside:{geojson:'',bbox:'[177,-1e-7,-178,1e-7]',point:'[179,101e-9]'}
   },
   bboxSamples:{height:'{"type":"MultiPoint","bbox":[177,-20,40,-178,-16,1250],"coordinates":[[177,-20,40],[-178,-16,1250]]}',"wrapped":"{\"type\":\"MultiPoint\",\"bbox\":[177,-20,-178,-16],\"coordinates\":[[177,-20],[-178,-16]]}","sorted":"{\"type\":\"MultiPoint\",\"bbox\":[-178,-20,177,-16],\"coordinates\":[[177,-20],[-178,-16]]}"},
   isFictionalRun({geojson,bbox,point}){
     if(!bbox&&Object.values(this.bboxSamples).includes(String(geojson).trim()))return true;
     return !geojson&&Object.values(this.quickDemos).some(d=>bbox===d.bbox&&point===d.point);
   },
   examplePeerFields:['bbox','point'],preserveEditedExamplePeers:true,
   normalizeExample(_key,value){return String(value??'').trim();},
   clearExamplePeersWhen(key,value){return key==='geojson'&&Boolean(value.trim());},
   examplePeerNotice:'Untouched example fields cleared. Add a point only to test containment.',
   run({geojson,bbox,point}){
     const fromFile=String(geojson??'').trim();
     if(fromFile&&String(bbox??'').trim())throw Error('Use saved GeoJSON or manually entered bounds, not both.');
     const {w,s,e,n,low,high}=fromFile?declaredGeojsonBbox(fromFile):bboxCorners(bbox);
     const three=low!==undefined;
     const wrap=e<w,limit=180n*unit;
     const summary=(wrap?'Crosses the antimeridian.':'Does not cross the antimeridian.')+'\nLongitude span: '+fmt(wrap?360n*unit-w+e:e-w)+'°.'+
       (w===-limit&&e===limit?'\nAll longitudes in the supplied latitude range. Reversing the endpoints would select only the seam.':'')+
       (three?'\nElevation: '+fmt(low)+' to '+fmt(high)+' m. Horizontal bbox: ['+[w,s,e,n].map(v=>fmt(v)).join(',')+'].':'');
     const ranges=wrap?[[w,limit],[-limit,e]].filter(([l,r])=>l<r):[[w,e]];
     const windows=ranges.map(([l,r])=>(three?[l,s,low,r,n,high]:[l,s,r,n]).map(v=>fmt(v)).join(','));
     const zero='Zero-width extent at ±180°. No positive-width boxes to split. Sorting these endpoints would cover all longitudes.';
     if(!String(point??'').trim()){
       if(!windows.length)return summary+'\n'+zero;
       return [summary,'STAC Item Search (relative GET paths; no requests sent):',
         ...windows.map(coords=>'/search?bbox='+coords),
         ...(windows.length===2?['Follow each next link separately. Merge by collection + Item ID.']:[])].join('\n');
     }
     const [x,y,z]=lonLat(bboxParts(point,three?3:2,three?'3D point (longitude, latitude, elevation)':'Point'),'Point');
     const test=x=>wrap?x>=w||x<=e:x>=w&&x<=e;
     const horizontal=(test(x)||((x===limit||x===-limit)&&test(-x)))&&y>=s&&y<=n;
     const inside=horizontal&&(!three||(z>=low&&z<=high));
     let parts='';
     if(wrap){
       if(!windows.length)parts='\n'+zero;
       else if(windows.length===1)parts='\nEquivalent extent (±180° is one meridian): ['+windows[0]+']';
       else parts='\nNon-wrapping query boxes (use either match; for STAC, deduplicate by collection + Item ID):\n['+windows.join(']\n[')+']';
     }
     return summary+'\nThe supplied point is '+(inside?'inside or on the boundary.':'outside the box.')+(three&&horizontal&&!inside?' Horizontal position fits; elevation is '+(z<low?'below the minimum.':'above the maximum.'):'')+parts;
   },
   expected:'Crosses the antimeridian.\nLongitude span: 5°.\nThe supplied point is inside or on the boundary.\nNon-wrapping query boxes (use either match; for STAC, deduplicate by collection + Item ID):\n[177,-20,180,-16]\n[-180,-20,-178,-16]'},
  {id:'geojson-polygon-ring-winding-review',title:'GeoJSON polygon ring winding review',zh:'GeoJSON 多边形环闭合与绕向核对',
   desc:'Check closure and winding of one simple, non-antimeridian GeoJSON ring. Paste longitude,latitude positions in order. Uses the RFC exterior counterclockwise and hole clockwise convention; does not detect self-intersection or validate full topology.',
   zhDesc:'复核一个不跨日期变更线的简单 GeoJSON 环，检查闭合与外环逆时针／洞顺时针约定。不检测自交或完整拓扑。',
   evidence:[geo+'#section-3.1.6'],
   fields:[f('kind','Ring type: exterior or hole','exterior'),f('coords','One longitude,latitude pair per line','0,0\n0,1\n1,1\n1,0\n0,0','area')],
   run({kind,coords}){
     const k=String(kind??'').trim().toLowerCase();
     if(k!=='exterior'&&k!=='hole')throw Error('Choose exterior or hole.');
     const a=points(coords).map(([raw,i])=>lonLat(pair(raw,'Line '+i),'Line '+i));
     if(a.length<4)throw Error('A linear ring needs at least four positions including closure.');
     const [x,y]=a[0],[u,v]=a.at(-1);
     if(x!==u||y!==v)return 'Ring is not explicitly closed: first and last positions differ.';
     let signed=0n;
     for(let i=1;i<a.length;i++){
       const [p,q]=a[i-1],[r,s]=a[i],d=p-r;
       if(d>=180n*unit||d<=-180n*unit)return 'A longitude edge spans 180° or more. This local winding check does not unwrap it.';
       signed+=p*s-r*q;
     }
     if(!signed)return 'Ring closes, but signed area is zero. Winding is inconclusive.';
     const actual=signed>0n?'counterclockwise':'clockwise',expected=k==='exterior'?'counterclockwise':'clockwise';
     return 'Ring closes. Winding: '+actual+'.\n'+(actual===expected?'Matches the '+k+' convention.':'The '+k+' convention is '+expected+'.');
   },
   expected:'Ring closes. Winding: clockwise.\nThe exterior convention is counterclockwise.'},
  {id:'gdal-world-file-pixel-center-readback',title:'Raster world file pixel center readback',zh:'地图世界文件像素中心坐标核对',
   desc:'Read one raster pixel center in the original coordinate system from a six-line world file. Use zero-based column,row and the world-file order A,D,B,E,C,F. Does not choose a CRS, reproject, or read the raster.',
   zhDesc:'用世界文件 A,D,B,E,C,F 六行和零起始列、行，算原坐标系下一个像素中心。不猜测坐标系、不投影或读图。',
   evidence:['https://gdal.org/en/stable/drivers/raster/wld.html','https://pro.arcgis.com/en/pro-app/latest/help/data/imagery/world-files-for-raster-datasets.htm'],
   fields:[f('coeff','Six world-file values, one per line','60\n0\n0\n-60\n440750\n3751290','area'),f('pixel','Zero-based column,row','2,3')],
   validateWorldFile:worldFile,
   run({coeff,pixel}){
     const [A,D,B,E,C,F]=worldFile(coeff),[col,row]=pair(pixel,'Pixel',whole);
     return 'Pixel center X: '+fmt(A*col+B*row+C)+'.\nPixel center Y: '+fmt(D*col+E*row+F)+'.\nCoordinates are in the original world-file units.';
   },
   expected:'Pixel center X: 440870.\nPixel center Y: 3751110.\nCoordinates are in the original world-file units.'},
  {id:'gdal-world-file-corner-origin-check',title:'World file to GDAL half-pixel origin check',zh:'世界文件转 GDAL 半像素原点核对',
   desc:'Translate a six-line raster world file to the six GDAL geotransform coefficients, including the half-pixel corner shift on rotated grids. Optionally compare an observed transform exactly as pasted. Both inputs must describe the same grid in the same CRS.',
   zhDesc:'把六行世界文件换成 GDAL 的六个仿射参数，旋转网格也计入半像素角点偏移。可与读回参数逐项精确比较；两者必须来自同一网格和坐标系。',
   evidence:['https://gdal.org/en/stable/tutorials/geotransforms_tut.html','https://gdal.org/en/stable/drivers/raster/wld.html','https://github.com/neuroscales/brainhops/issues/224'],
   fields:[f('coeff','World file: A, D, B, E, C, F on separate lines','10\n2\n3\n-10\n100.25\n200','area'),
     f('observed','Observed GDAL GT(0)…GT(5), comma-separated or [array] (optional)','100.25,10,3,200,2,-10','area')],
   validateWorldFile:worldFileForCorner,
   normalizeExample(key,value){
     return (key==='coeff'?value.split('\n').filter(s=>s.trim()):bareTransform(value).split(',')).map(s=>
       s.trim().replace(/^(-?)0+(?=\d)/,'$1').replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'').replace(/^-0$/,'0')).join(',');
   },
   run({coeff,observed}){
     const [A,D,B,E,C,F]=worldFileForCorner(coeff);
     // Scale to 10 decimal places: one half of an input quantum remains exact.
     const expected=[10n*C-5n*(A+B),10n*A,10n*B,10n*F-5n*(D+E),10n*D,10n*E];
     const format=value=>fmt(value,10);
     let out='Expected GDAL GT(0)…GT(5): '+expected.map(format).join(', ')+'.';
     const raw=String(observed??'').trim();
     if(!raw)return out;
     if(raw.length>300)throw Error('Observed transform must be at most 300 characters.');
     const parts=bareTransform(raw).split(',');
     if(parts.length!==6)throw Error('Observed transform needs six comma-separated values in GDAL order.');
     const seen=parts.map((part,i)=>{
       const m=/^(-?)(\d{1,13})(?:\.(\d{1,10}))?$/.exec(part.trim());
       if(!m)throw Error('Observed GT('+i+') needs a plain decimal with up to 13 whole and 10 fractional digits.');
       return (m[1]?-1n:1n)*(BigInt(m[2])*10000000000n+BigInt((m[3]||'').padEnd(10,'0')));
     });
     const deltas=seen.map((v,i)=>v-expected[i]), changed=deltas.flatMap((d,i)=>d===0n?[]:['GT('+i+'): '+(d>0n?'+':'')+format(d)]);
     if(!changed.length)return out+'\nAll six observed coefficients match as pasted.';
     out+='\nObserved minus expected: '+changed.join('; ')+'.';
     if([1,2,4,5].every(i=>!deltas[i])&&seen[0]===C*10n&&seen[3]===F*10n)
       out+='\nThe observed origin equals the world-file pixel center, not the GDAL pixel corner.';
     else out+='\nCompare coordinate precision, grid, CRS and coefficient order before concluding that the raster shifted.';
     return out;
   },
   expected:'Expected GDAL GT(0)…GT(5): 93.75, 10, 3, 204, 2, -10.\nObserved minus expected: GT(0): +6.5; GT(3): -4.\nThe observed origin equals the world-file pixel center, not the GDAL pixel corner.'},
  {id:'gdal-srcwin-output-corner-check',title:'GDAL srcwin crop and resize corner check',zh:'GDAL 栅格裁剪缩放四角核对',
   desc:'Predict the affine transform of an in-bounds integer -srcwin crop at a fixed output size. Compare the four pixel-edge corners with a saved GDAL transform using a map-unit tolerance per axis. Same CRS only; does not check actual pixels, resampling or reprojection.',
   zhDesc:'用原栅格的整数裁剪窗与输出尺寸推算仿射参数，按坐标单位容差比较四个像素边角。只适用于同一坐标系，不检查像素重采样或重投影。',
   evidence:['https://gdal.org/en/stable/programs/gdal_translate.html#cmdoption-gdal_translate-srcwin','https://gdal.org/en/stable/programs/gdal_translate.html#cmdoption-gdal_translate-outsize','https://gdal.org/en/stable/tutorials/geotransforms_tut.html'],
   fields:[f('source','Source GDAL geoTransform: six comma-separated values or [array]','[100,10,3,200,2,-10]','area'),
     f('sourceSize','Source raster width, height','200,100'),f('window','Source window: x offset, y offset, width, height','10,4,80,30'),
     f('outputSize','Output raster width, height','40,10'),
     f('observed','Observed output GDAL geoTransform (optional)','[212,20,9,180,4,-29.99]','area'),
     f('tolerance','Maximum difference per coordinate in map units (blank = exact)','0.05')],
   normalizeExample(key,value){
     try{
       if(key==='source'||key==='observed')return gridTransform(value,key).join(',');
       if(key==='tolerance')return String(gridNumber(value,key));
       return gridInts(value,key==='window'?4:2,key,key==='window'?[0n,0n,1n,1n]:[1n,1n]).join(',');
     }catch{return value;}
   },
   run({source,sourceSize,window,outputSize,observed,tolerance}){
     const src=gridTransform(source,'Source transform');
     const [sw,sh]=gridInts(sourceSize,2,'Source size',[1n,1n]);
     const [x,y,w,h]=gridInts(window,4,'Source window',[0n,0n,1n,1n]);
     const [ow,oh]=gridInts(outputSize,2,'Output size',[1n,1n]);
     if(x+w>sw||y+h>sh)throw Error('Source window extends outside the raster. This check does not pad or clip it.');
     const cap=gridNumber(String(tolerance??'').trim()||'0','Tolerance');
     if(cap<0n)throw Error('Tolerance cannot be negative.');
     const [a,b]=gridPoint(src,x,y),p=v=>fmt(v,gridDigits);
     const expected=[p(a),gridRatio(src[1]*w,ow),gridRatio(src[2]*h,oh),p(b),gridRatio(src[4]*w,ow),gridRatio(src[5]*h,oh)];
     let result='Expected GDAL GT(0)…GT(5): '+expected.join(', ')+'.';
     if(expected.some(s=>s.startsWith('≈')))result+='\n≈ marks rounded display values; corner comparisons are exact for the supplied decimals.';
     if(!String(observed??'').trim())return result+'\nNo observed output transform supplied.';
     const obs=gridTransform(observed,'Observed transform'),abs=v=>v<0n?-v:v;
     let max=0n;
     result+='\nObserved minus expected at pixel-edge corners, in map units:';
     for(const [label,c,r] of [['Top left',0n,0n],['Top right',1n,0n],['Bottom left',0n,1n],['Bottom right',1n,1n]]){
       const [ex,ey]=gridPoint(src,x+c*w,y+r*h), [ox,oy]=gridPoint(obs,c*ow,r*oh);
       const dx=ox-ex,dy=oy-ey;
       for(const d of [dx,dy])if(abs(d)>max)max=abs(d);
       result+='\n'+label+': ΔX '+p(dx)+', ΔY '+p(dy)+'.';
     }
     return result+'\nLargest absolute coordinate difference: '+p(max)+'. '+
       (max<=cap?'Within':'Exceeds')+' the '+p(cap)+' map-unit tolerance per axis.';
   },
   expected:'Expected GDAL GT(0)…GT(5): 212, 20, 9, 180, 4, -30.\nObserved minus expected at pixel-edge corners, in map units:\nTop left: ΔX 0, ΔY 0.\nTop right: ΔX 0, ΔY 0.\nBottom left: ΔX 0, ΔY 0.1.\nBottom right: ΔX 0, ΔY 0.1.\nLargest absolute coordinate difference: 0.1. Exceeds the 0.05 map-unit tolerance per axis.'},
  {id:'gdal-map-point-containing-pixel',title:'GDAL map point to containing pixel',zh:'GDAL 地图坐标反查所在像素',
   desc:'Find the zero-based pixel column and row containing one map point using the full GDAL affine transform, including rotation. Labels out-of-bounds points without clamping. Same CRS only; no raster or projection is loaded.',
   zhDesc:'使用含旋转项的完整 GDAL 仿射参数反查同坐标系下的一处地图点，输出零起始像素列、行，明确标出越界。不读取栅格或重投影。',
   evidence:['https://gdal.org/en/stable/tutorials/geotransforms_tut.html','https://rasterio.readthedocs.io/en/stable/api/rasterio.transform.html#rasterio.transform.rowcol','https://github.com/naturalatlas/node-gdal/issues/296'],
   fields:[f('transform','GDAL geoTransform: six comma-separated values or [array]','[100,10,3,200,2,-10]','area'),
     f('size','Raster width, height','200,100'),f('xy','Map coordinates X,Y in the raster CRS','128.5,184.5')],
   normalizeExample(key,value){
     try{
       if(key==='transform')return gridTransform(value,key).join(',');
       if(key==='size')return gridInts(value,2,key,[1n,1n]).join(',');
       return pair(value,key,gridNumber).join(',');
     }catch{return value;}
   },
   run({transform,size,xy}){
     const [a,b,c,d,e,g]=gridTransform(transform,'Raster transform');
     const [w,h]=gridInts(size,2,'Raster size',[1n,1n]),[x,y]=pair(xy,'Map coordinates',gridNumber);
     let det=b*g-c*e,col=g*(x-a)-c*(y-d),row=b*(y-d)-e*(x-a);
     if(det<0n){det=-det;col=-col;row=-row;}
     const [u,i,edgeU]=inverseGridAxis(col,det),[v,j,edgeV]=inverseGridAxis(row,det);
     const interior=i>=0n&&i<w&&j>=0n&&j<h;
     return 'Fractional pixel column, row: '+u+', '+v+'.\n'+
       'Floored column, row: '+i+', '+j+(interior?' (inside raster).':' (outside raster; do not sample).')+
       (edgeU||edgeV?'\nOn an integer '+(edgeU&&edgeV?'column and row':edgeU?'column':'row')+' grid line. Cells include their lower index edge, not the upper edge.':'')+
       (u.startsWith('≈')||v.startsWith('≈')?'\n≈ marks rounded display values; floor and bounds use the exact supplied decimals.':'');
   },
   expected:'Fractional pixel column, row: 2.25, 2.\nFloored column, row: 2, 2 (inside raster).\nOn an integer row grid line. Cells include their lower index edge, not the upper edge.'},
  {id:'mbtiles-xyz-tms-row-readback',title:'MBTiles XYZ to TMS row readback',zh:'MBTiles XYZ 转 TMS 行号核对',
   desc:'Translate one XYZ tile address to the zoom, column and TMS row used by the MBTiles tiles table. Optional observed row can be compared. No database access or geographic coordinate conversion.',
   zhDesc:'把 XYZ 瓦片地址翻成 MBTiles 的 zoom、列号与 TMS 行号，可填实读数据库行比较。不访问库，不转换地理坐标。',
   evidence:['https://github.com/mapbox/mbtiles-spec/blob/master/1.3/spec.md#tiles'],
   fields:[f('z','XYZ zoom','11'),f('x','XYZ x column','327'),f('y','XYZ y row','791'),f('readback','Observed TMS row (optional)','791')],
   quickDemos:{tmsWorld:{z:'0',x:'0',y:'0',readback:'0'},tmsNorth:{z:'1',x:'0',y:'0',readback:'0'}},
   isFictionalRun(input){
     return Object.values(this.quickDemos).some(d=>Object.keys(d).every(k=>d[k]===String(input[k]??'').trim()));
   },
   run({z,x,y,readback}){
     const zoom=whole(z,'Zoom',0n,31n),limit=(1n<<zoom)-1n,col=whole(x,'XYZ column',0n,limit),row=whole(y,'XYZ row',0n,limit);
     const key=limit-row,s=String(readback??'').trim(),obs=s?whole(s,'Observed TMS row',0n,limit):null;
     return 'Expected MBTiles key (zoom, column, row): '+zoom+', '+col+', '+key+'.'+
       (obs===null?'':obs===key?'\nObserved row matches.':'\nObserved row differs; use the TMS orientation when checking the export.')+
       (zoom===0n?'\nAt zoom 0 both orientations use row 0. Test a higher zoom to distinguish them.':'')+
       '\nSQLite lookup (run separately):\nSELECT COUNT(*) AS matching_tiles FROM tiles WHERE zoom_level = '+zoom+' AND tile_column = '+col+' AND tile_row = '+key+';';
   },
   expected:'Expected MBTiles key (zoom, column, row): 11, 327, 1256.\nObserved row differs; use the TMS orientation when checking the export.\nSQLite lookup (run separately):\nSELECT COUNT(*) AS matching_tiles FROM tiles WHERE zoom_level = 11 AND tile_column = 327 AND tile_row = 1256;'},
  {id:'mbtiles-zoom-coverage-readback',title:'MBTiles metadata vs stored zoom levels',zh:'MBTiles 缩放元数据与实存层级核对',
   desc:'Compare minzoom, maxzoom and the optional default-view zoom with a complete grouped export of the tiles table. Flag missing levels or extra stored levels before delivery. No upload, database rewrite or tile coverage test.',
   zhDesc:'用 tiles 表的完整分组查询核对 minzoom、maxzoom 和可选默认视图级别，找出空缺或声明范围外的实存层。不上传或改写数据库，不核对空间覆盖。',
   evidence:['https://github.com/mapbox/mbtiles-spec/blob/master/1.3/spec.md#metadata','https://github.com/unvt/kata/issues/11'],
   fields:[f('rows','Complete CSV from the grouped tiles query',mbtilesSample,'area'),
     f('min','Declared minzoom (blank if absent)','2'),f('max','Declared maxzoom (blank if absent)','5'),
     f('center','Zoom from center metadata (optional)','4')],
   validateCsvFile(key,text){if(key!=='rows')throw Error('Choose the grouped tile counts field.');mbtilesZoomRows(text);},
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   normalizeExample(key,v){if(key==='rows'){try{return zoomCsvIdentity(v);}catch{return String(v).trim();}}const s=String(v).trim();return /^\d{1,10}$/.test(s)?String(Number(s)):s;},
   clearExamplePeersWhen(key,v){return key==='rows'&&this.normalizeExample(key,v)!==this.normalizeExample(key,mbtilesSample);},
   examplePeerNotice:'Untouched fictional metadata was cleared. Enter metadata from the same archive as the CSV.',
   run({min,max,center,rows}){
     const optional=(s,label)=>String(s??'').trim()?mbtilesZoom(s,label):null;
     const lo=optional(min,'Declared minzoom'),hi=optional(max,'Declared maxzoom'),view=optional(center,'Default-view zoom');
     if(lo!==null&&hi!==null&&lo>hi)throw Error('Declared minzoom must not exceed maxzoom.');
     const found=mbtilesZoomRows(rows);
     if(!found.size)return 'No tile levels in the supplied query output. Verify the source and export before deciding the archive is empty.';
     const levels=[...found.keys()].sort((a,b)=>a-b),a=levels[0],b=levels.at(-1);
     const result=['Stored zoom range: '+a+'–'+b+' ('+levels.length+' distinct levels).'];
     for(const [key,declared,observed] of [['minzoom',lo,a],['maxzoom',hi,b]])
       result.push(declared===null?'No '+key+' supplied (recommended MBTiles 1.3 metadata).':key+': '+declared+(declared===observed?' matches.':' differs from stored '+observed+'.'));
     if(lo!==null&&hi!==null){
       const gaps=Array.from({length:hi-lo+1},(_,i)=>lo+i).filter(k=>!found.has(k));
       if(gaps.length)result.push('No stored rows at declared levels: '+gaps.join(', ')+'. Verify whether sparse coverage is intentional.');
     }
     const outside=levels.filter(k=>(lo!==null&&k<lo)||(hi!==null&&k>hi));
     if(outside.length)result.push('Stored levels outside declared bounds: '+outside.join(', ')+'.');
     if(view!==null)result.push(found.has(view)?'Default-view zoom '+view+' has stored tiles; the center location itself was not checked.':
       'Default-view zoom '+view+' has no rows in this export.');
     return result.join('\n');
   },
   expected:'Stored zoom range: 2–6 (4 distinct levels).\nminzoom: 2 matches.\nmaxzoom: 5 differs from stored 6.\nNo stored rows at declared levels: 4. Verify whether sparse coverage is intentional.\nStored levels outside declared bounds: 6.\nDefault-view zoom 4 has no rows in this export.'},
  {id:'pmtiles-v3-header-span-readback',title:'PMTiles v3 header section span readback',zh:'PMTiles v3 文件头区段范围核对',
   desc:'Read the first 127 bytes of a local PMTiles v3 archive or paste header hex. Check root-directory placement and section ranges against an optional object size. Not a decompressor, tile validator or HTTP check.',
   zhDesc:'本地读取 PMTiles v3 文件前 127 字节，或粘贴十六进制头。核对根目录是否落在首 16 KiB，以及各区段是否超过给定文件长度。不解压、不验证瓦片或 HTTP。',
   evidence:['https://github.com/protomaps/PMTiles/blob/7f60940615abeb7f8ea0a655732b220cfa352c26/spec/v3/spec.md#2-overview','https://github.com/maplibre/maplibre-native/issues/3658'],
   fields:[f('header','First 127 bytes in hex',pmtilesSample,'area'),f('size','Size of the same archive in bytes (optional)','502')],
   normalizeExample(key,v){const s=String(v??'').trim();return key==='header'?s.replace(/\s+/g,'').toLowerCase():s.replace(/^0+(?=\d)/,'');},
   run(input){return this.report(input).text;},
   reviewCsv(input){return this.report(input).csv;},
   report({header,size}){
     const spans=pmtilesHeaderSpans(header), total=String(size??'').trim();
     if(total&&!/^\d{1,20}$/.test(total))throw Error('Archive size needs an unsigned integer byte count.');
     const limit=total?BigInt(total):null;
     if(limit!==null&&(limit<127n||limit>pmtilesAddressSpace))throw Error('Archive size must cover the header and fit the 64-bit byte address space.');
     const lines=spans.map(({name,start,length,end})=>!length?name+': no bytes declared.':name+': bytes ['+start+', '+end+') ('+length+' bytes).');
     const issues=[],csv=['section,finding,start_byte,end_byte_exclusive,other_section,excess_bytes'];
     const active=spans.filter(span=>span.length!==0n),root=spans[0];
     function issue(span,code,text,other='',excess=''){
       issues.push(text);
       csv.push([span.key,code,span.start,span.end,other,excess].join(','));
     }
     if(!root.length)issue(root,'root_empty','Root directory has no bytes declared.');
     else if(root.end>16384n)issue(root,'root_outside_first_16k','Root directory extends beyond byte 16383 (the first 16 KiB).','',root.end-16384n);
     for(const span of active){
       if(span.start<BigInt(pmtilesHeaderLength))issue(span,'intersects_header',span.name+' starts inside the 127-byte header.');
       if(span.end>pmtilesAddressSpace)issue(span,'offset_overflow',span.name+' extends beyond the 64-bit byte address space.','',span.end-pmtilesAddressSpace);
       if(limit!==null&&span.end>limit)issue(span,'past_archive_end',span.name+' extends beyond the supplied archive size.','',span.end-limit);
     }
     for(const [i,a] of active.entries())for(const b of active.slice(i+1))
       if(a.start<b.end&&b.start<a.end)issue(a,'sections_overlap',a.name+' overlaps '+b.name.toLowerCase()+'.',b.key);
     if(limit===null)csv.push(',archive_size_not_checked,,,,');
     return {text:[...lines,...(issues.length?issues:['No checked span issues. This does not validate directory contents.']),
       ...(limit===null?['Archive size not supplied; end-of-file was not checked.']:[])].join('\n'),csv:csv.join('\r\n')+'\r\n'};
   },
   expected:'Root directory: bytes [127, 152) (25 bytes).\nJSON metadata: bytes [152, 202) (50 bytes).\nLeaf directories: no bytes declared.\nTile data: bytes [202, 502) (300 bytes).\nNo checked span issues. This does not validate directory contents.'},
  {id:'topojson-quantized-arc-readback',title:'TopoJSON quantized arc readback',zh:'TopoJSON 量化弧段坐标核对',
   desc:'Decode the positions of one quantized TopoJSON arc in stored order using its transform scale and translate. Enter the first absolute integer pair followed by delta pairs. Use only two-dimensional arcs; no topology stitching or arc reversal.',
   zhDesc:'按保存顺序解读一条二维量化 TopoJSON 弧段：首行整数坐标，后续为增量，应用给定 scale/translate。不拼接拓扑或逆转弧。',
   evidence:['https://github.com/topojson/topojson-specification#212-transforms','https://github.com/topojson/topojson-specification#213-arcs'],
   fields:[f('scale','Transform scale x,y','0.1,0.2'),f('origin','Transform translate x,y','10,20'),
     f('arc','First pair then delta pairs','5,10\n-2,3\n1,-4','area')],
   run({scale,origin,arc}){
     const [a,b]=pair(scale,'Scale'),[c,d]=pair(origin,'Translate'),values=points(arc);
     if(!a||!b)throw Error('Use a nonzero scale on each axis.');
     if(values.length<2)throw Error('An arc needs at least two positions.');
     let x=0n,y=0n;
     return values.map(([s,i])=>{
       const [p,q]=pair(s,'Line '+i,(v,name)=>whole(v,name,-2147483648n,2147483647n));
       x+=p;y+=q;
       return fmt(a*x+c)+','+fmt(b*y+d);
     }).join('\n');
   },
   expected:'10.5,22\n10.3,22.6\n10.4,21.8'}
];
})();
