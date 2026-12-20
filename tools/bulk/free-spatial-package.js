(() => {
'use strict';
const gp='https://www.geopackage.org/spec140/index.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function number(raw,label,min=-1e20,max=1e20){
  const s=String(raw??'').trim(),n=Number(s);
  if(!decimal.test(s)||!Number.isFinite(n)||n<min||n>max)throw Error(label+' needs a number from '+min+' through '+max+'.');
  return n;
}
function positive(raw,label){const n=number(raw,label);if(n<=0)throw Error(label+' must be positive.'); return n;}
function whole(raw,label,min,max){
  const s=String(raw??'').trim(),n=Number(s);
  if(!/^\d{1,10}$/.test(s)||n<min||n>max)throw Error(label+' needs an integer from '+min+' through '+max+'.');
  return n;
}
const fmt=n=>n===0?'0':String(Number(n.toPrecision(12)));
function exactDecimal(raw,label,allowZero=false){
  const text=String(raw??'').trim();
  if(allowZero)number(text,label,0);else positive(text,label);
  const [mantissa,rawExponent='0']=text.toLowerCase().split('e'),exponent=Number(rawExponent);
  if(text.length>128||!Number.isSafeInteger(exponent)||Math.abs(exponent)>400)
    throw Error(label+' exceeds the supported decimal length or exponent.');
  const [whole,fraction='']=mantissa.replace(/^[+-]/,'').split('.');
  const n=BigInt((whole+fraction)||'0')*(mantissa.startsWith('-')?-1n:1n),power=exponent-fraction.length;
  if(n<0n)throw Error(label+' must not be negative.');
  return power>=0?[n*10n**BigInt(power),1n]:[n,10n**BigInt(-power)];
}
function approximateRatio(n,d){
  if(n===0n)return 0;
  const a=(n<0n?-n:n).toString(),b=d.toString();
  const mantissa=s=>Number(s[0]+'.'+s.slice(1,17));
  return Number((n<0n?'-':'')+(mantissa(a)/mantissa(b))+'e'+(a.length-b.length));
}
const integerBandTypes={
  byte:['Byte',8n,false],uint8:['Byte',8n,false],int8:['Int8',8n,true],
  uint16:['UInt16',16n,false],int16:['Int16',16n,true],uint32:['UInt32',32n,false],int32:['Int32',32n,true],
  uint64:['UInt64',64n,false],int64:['Int64',64n,true]
};
function nodataInteger(raw){
  const s=String(raw??'').trim().toLowerCase();
  if(s==='unset'||s==='nan')return s;
  if(s.length>100||!decimal.test(s))throw Error('Enter a decimal value, NaN or unset. Infinity is not an integer NoData value.');
  const [mantissa,exp='0']=s.split('e'),exponent=Number(exp);
  if(!Number.isSafeInteger(exponent)||Math.abs(exponent)>10000)throw Error('Exponent is outside this check’s range (−10,000 through 10,000).');
  const [before,after='']=mantissa.replace(/^[+-]/,'').split('.');
  const all=(before+after).replace(/^0+/,'');
  if(!all)return 0n;
  const digits=all.replace(/0+$/,'');
  const shift=exponent-after.length+all.length-digits.length;
  if(shift<0)return 'fractional';
  if(shift+digits.length>20)return 'outside';
  return (mantissa.startsWith('-')?-1n:1n)*BigInt(digits)*10n**BigInt(shift);
}
const kmlSample='<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><MultiGeometry>\n'+
 '<LineString><coordinates>1,2 3,4,5</coordinates></LineString>\n'+
 '<LineString><coordinates>6,7 8,95</coordinates></LineString>\n'+
 '</MultiGeometry></Placemark></kml>';
function kmlLines(s){
 if(!s.startsWith('<'))return [s];
 if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|\u0000/i.test(s))throw Error('Use KML without DTDs, entity declarations or stylesheets.');
 const doc=new DOMParser().parseFromString(s,'application/xml'),root=doc.documentElement;
 const ns='http://www.opengis.net/kml/2.2';
 if(doc.getElementsByTagNameNS('*','parsererror').length||root.localName!=='kml'||root.namespaceURI!==ns)
   throw Error('Use well-formed KML with the KML 2.2 namespace or paste the coordinate tuples alone.');
 const lines=Array.from(doc.getElementsByTagNameNS(ns,'LineString'));
 if(!lines.length||lines.length>200)throw Error('Expected 1 to 200 KML LineString elements. Points, rings and gx:Track are not checked.');
 return lines.map(line=>{
   const nodes=Array.from(line.children).filter(n=>n.localName==='coordinates'&&n.namespaceURI===ns);
   return nodes.length===1&&!nodes[0].children.length?nodes[0].textContent.trim():'';
 });
}
function kmlReview({tuples}){
 const s=String(tuples??'').trim();
 if(!s||s.length>160000)throw Error('Paste coordinate tuples or KML up to 160,000 characters.');
 const xml=s.startsWith('<'),lines=kmlLines(s),issues=[],messages=[];
 let valid=0,altitude=0,total=0;
 lines.forEach((line,index)=>{
  const flag=(pos,code,msg)=>{
    issues.push([index+1,pos||'',code]);
    if(messages.length<100)messages.push((xml?'LineString '+(index+1)+': ':'')+(pos?'Tuple '+pos+': ':'')+msg);
  };
  if(!line){flag(0,'coordinates_element','Expected one direct, nonempty coordinates element containing text.');return;}
  const list=line.split(/\s+/);
  if(list.length>1000)throw Error('LineString '+(index+1)+': review at most 1,000 tuples per line.');
  total+=list.length;
  if(list.length===1)flag(0,'too_few_tuples','A LineString requires at least two coordinate tuples.');
  list.forEach((row,i)=>{
   const a=row.split(',');
   if((a.length!==2&&a.length!==3)||a.some(x=>!decimal.test(x)||!Number.isFinite(Number(x)))){
    flag(i+1,'tuple_format','expected lon,lat or lon,lat,alt with no internal spaces.');return;
   }
   const [x,y]=a.map(Number);
   if(Math.abs(x)>180||Math.abs(y)>90){flag(i+1,'degree_bounds','longitude or latitude is outside degree bounds.');return;}
   valid++;
   if(a.length===3)altitude++;
  });
 });
 return {issues,text:(xml?'LineStrings: '+lines.length+'. Findings: '+issues.length+'.\n':'')+
  'Valid tuples: '+valid+' of '+total+'. Valid tuples with explicit altitude: '+altitude+'.\n'+
  (messages.join('\n')||'No checked tuple issue.')+(issues.length>100?'\nOnly the first 100 findings shown. Download CSV for all.':'')};
}
// Three synthetic encodings of POINT (1 2) in SRS 4326.
const gpLittlePoint='0101000000000000000000f03f0000000000000040';
const gpXY='000000000000f03f'.repeat(2)+'0000000000000040'.repeat(2);
function gpHex(bytes){
  const text=String(bytes??'').trim();
  // SQLite quote(BLOB) returns a single X'...' literal. No SQL evaluation.
  const literal=/^x'([a-f0-9]{16,154})'$/i.exec(text);
  return (literal?literal[1]:text.replace(/[ \t\r\n]/g,'')).toLowerCase();
}
function coreWkbName(type){
  const family=type%1000,layout=Math.floor(type/1000);
  if(layout>3||family<1||family>7)return '';
  const names=['Point','LineString','Polygon','MultiPoint','MultiLineString','MultiPolygon','GeometryCollection'];
  return names[family-1]+['',' Z',' M',' ZM'][layout];
}
const gpDemos={
 plainPoint:{bytes:'47500001e6100000'+gpLittlePoint},
 xyPoint:{bytes:'47500003e6100000'+gpXY+gpLittlePoint},
 opposite:{bytes:'47500001e6100000'+'00000000013ff00000000000004000000000000000'}
};
globalThis.KitPack=[
  {id:'web-mercator-xyz-point-tile-readback',title:'Web Mercator XYZ point-to-tile readback',zh:'Web Mercator 经纬度定位 XYZ 瓦片',
   desc:'Find the XYZ tile address containing a WGS 84 point at a supplied zoom. Uses a square Web Mercator tile grid and the northern row origin. Does not request tiles, infer another matrix set, or clamp out-of-range latitudes.',
   zhDesc:'按北起行的 Web Mercator 正方形网格，求 WGS 84 经纬度在指定缩放级别所在 XYZ 瓦片。不请求瓦片、不猜其他矩阵，也不夹紧超出投影范围的纬度。',
   evidence:['https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames#Derivation_of_tile_names'],
   fields:[f('lon','Longitude in degrees','-73.9857'),f('lat','Latitude in degrees','40.7484'),f('zoom','XYZ zoom (0–24)','12')],
   run({lon,lat,zoom}){
     const a=number(lon,'Longitude',-180,180),limit=Math.atan(Math.sinh(Math.PI))*180/Math.PI;
     const b=number(lat,'Latitude',-limit,limit),z=whole(zoom,'Zoom',0,24),n=2**z;
     const clamp=x=>Math.min(n-1,Math.max(0,Math.floor(x)));
     const x=clamp(n*(a+180)/360),y=clamp(n*(1-Math.asinh(Math.tan(b*Math.PI/180))/Math.PI)/2);
     const w=x*360/n-180,e=(x+1)*360/n-180,latitude=t=>Math.atan(Math.sinh(Math.PI*(1-2*t/n)))*180/Math.PI;
     return 'XYZ tile: '+z+'/'+x+'/'+y+'.\nTile bounds W,S,E,N: '+[w,latitude(y+1),e,latitude(y)].map(t=>t.toFixed(6)).join(', ')+'.\n'+
       (a===180?'Longitude +180 uses the eastern edge of the last column.':'Rows increase southward.');
   },expected:'XYZ tile: 12/1206/1539.\nTile bounds W,S,E,N: -74.003906, 40.713956, -73.916016, 40.780541.\nRows increase southward.'},
  {id:'wms-epsg4326-bbox-axis-preview',title:'WMS EPSG:4326 BBOX axis order preview',zh:'WMS EPSG:4326 外包框轴顺序预览',
   desc:'Translate a west,south,east,north EPSG:4326 bounding box to WMS 1.1.1 or 1.3.0 parameter order. Rejects antimeridian crossing; does not send GetMap, reproject or apply server-specific overrides.',
   zhDesc:'将西南东北顺序的 EPSG:4326 包围框按 WMS 1.1.1 或 1.3.0 转成参数序。拒绝跨日期变更线，不请求 GetMap、不投影转换或处理厂商特例。',
   evidence:['https://docs.geoserver.org/main/en/user/services/wms/basics/#axis-ordering'],
   fields:[f('bounds','West,south,east,north in degrees','-74.1,40.5,-73.7,40.9'),f('version','WMS version (1.1.1 or 1.3.0)','1.3.0')],
   run({bounds,version}){
     const t=String(bounds??'').split(',');
     if(t.length!==4)throw Error('Enter west,south,east,north.');
     const [w,s,e,n]=t.map((v,i)=>number(v,'Coordinate '+(i+1),i%2?-90:-180,i%2?90:180));
     if(w>=e||s>=n)throw Error('Use a non-crossing box with west < east and south < north.');
     if(!['1.1.1','1.3.0'].includes(version))throw Error('Version must be 1.1.1 or 1.3.0.');
     const modern=version==='1.3.0';
     const fragment=v=>v==='1.3.0'
       ?'VERSION=1.3.0&CRS=EPSG:4326&BBOX='+[s,w,n,e].join(',')
       :'VERSION=1.1.1&SRS=EPSG:4326&BBOX='+[w,s,e,n].join(',');
     return (modern?'CRS':'SRS')+'=EPSG:4326\nBBOX='+(modern?[s,w,n,e]:[w,s,e,n]).join(',')+'\n'+
       (modern?'Axis order: latitude, longitude.':'Axis order: longitude, latitude.')+
       '\nSelected parameters:\n'+fragment(version)+'\nSame extent, other version:\n'+fragment(modern?'1.1.1':'1.3.0');
   },expected:'CRS=EPSG:4326\nBBOX=40.5,-74.1,40.9,-73.7\nAxis order: latitude, longitude.\nSelected parameters:\nVERSION=1.3.0&CRS=EPSG:4326&BBOX=40.5,-74.1,40.9,-73.7\nSame extent, other version:\nVERSION=1.1.1&SRS=EPSG:4326&BBOX=-74.1,40.5,-73.7,40.9'},
  {id:'geopackage-binary-header-wkb-offset',title:'GeoPackage binary header and WKB offset readback',zh:'GeoPackage 几何头与 WKB 偏移核对',
   desc:'Locate the WKB offset in a GeoPackage geometry BLOB. Paste hex to read the header, SRS ID, envelope size and optional WKB byte order and type code. No database upload.',
   zhDesc:'粘贴 GeoPackage 几何字段的十六进制前缀，核对 SRS ID、包围盒长度、WKB 偏移、字节序和类型码。不上传数据库。',
   evidence:[gp+'#gpb_format'],
   quickDemos:gpDemos,
   isFictionalRun({bytes}){return Object.values(gpDemos).some(x=>x.bytes===gpHex(bytes));},
   fields:[f('bytes','Geometry BLOB prefix in hex (8 to 77 bytes)','47 50 00 03 e6 10 00 00')],
   run({bytes}){
     const raw=gpHex(bytes);
     if(raw.length>154||!/^(?:[\da-f]{2}){8,77}$/i.test(raw))throw Error('Supply 8 to 77 complete hex bytes, starting with the GP header.');
     const b=raw.toLowerCase().match(/../g).map(s=>parseInt(s,16));
     if(b[0]!==0x47||b[1]!==0x50||b[2]!==0)throw Error('Expected GP magic and header version byte 0.');
     const flag=b[3],little=!!(flag&1),env=(flag>>1)&7,empty=!!(flag&16),extended=!!(flag&32);
     if((flag&192)||env>4||empty&&env!==0)throw Error('Reserved flags, envelope code, or empty geometry envelope are inconsistent.');
     const s=b.slice(4,8);if(little)s.reverse();
     const id=(s[0]<<24)|(s[1]<<16)|(s[2]<<8)|s[3],size=[0,32,48,48,64][env];
     const header='Header order: '+(little?'little-endian':'big-endian')+'. SRS id: '+id+'.\nGeometry: '+(empty?'empty':'non-empty')+'; '+(extended?'extended':'standard')+'.\n'+
       'Envelope: '+['none','XY','XYZ','XYM','XYZM'][env]+' ('+size+' bytes).\nExpected '+(extended?'geometry payload':'WKB')+' offset: '+(8+size)+' bytes from the start.';
     if(b.length===8||extended)return header;
     const offset=8+size,available=b.length-offset;
     if(available<1)return header+'\nNo WKB byte supplied. Include at least '+(offset+1)+' bytes to reach the byte-order marker.';
     const marker=b[offset];
     if(marker!==0&&marker!==1)return header+'\nInvalid WKB byte-order marker at offset '+offset+': expected 00 or 01.';
     const order='\nWKB order: '+(marker?'little-endian':'big-endian')+(Boolean(marker)===little?'.':' (different from the header).');
     if(available<5)return header+order+'\nIncomplete WKB type code: supply '+(offset+5)+' bytes in total.';
     const type=new DataView(Uint8Array.from(b).buffer).getUint32(offset+1,marker===1);
     const name=coreWkbName(type);
     return header+order+'\nWKB type code: '+type+'. Coordinates not checked.'+(name?'\nDeclared WKB type: '+name+'.':'');
   },expected:'Header order: little-endian. SRS id: 4326.\nGeometry: non-empty; standard.\nEnvelope: XY (32 bytes).\nExpected WKB offset: 40 bytes from the start.'},
  {id:'geopackage-tile-matrix-span-tieout',title:'GeoPackage tile matrix span tie-out',zh:'GeoPackage 瓦片矩阵幅宽核对',
   desc:'Check one GeoPackage zoom matrix against its matrix-set extent. Compares matrix cells × tile pixels × pixel size to the declared width and height in native CRS units. Uses your absolute tolerance; no reprojection or coverage check.',
   zhDesc:'核对一个 GeoPackage 缩放矩阵与矩阵集范围。按矩阵数量 × 单瓦片像素数 × 像素大小与声明宽高对比，使用指定绝对容差。不重投影或检查实际覆盖。',
   evidence:[gp+'#tile_matrix',gp+'#_tile_matrix_set'],
   fields:[f('bounds','Matrix-set min_x,min_y,max_x,max_y','0,0,1024,1024'),f('grid','Matrix width,height in tiles','2,2'),
     f('tile','Tile width,height in pixels','256,256'),f('pixel','Pixel x,y size in CRS units','2,1.999'),f('tolerance','Absolute tolerance in CRS units','0.01')],
   run({bounds,grid,tile,pixel,tolerance}){
     function parse(raw,n,label,fn){const a=String(raw??'').split(',');if(a.length!==n)throw Error(label+' expects '+n+' comma-separated values.');return a.map((v,i)=>fn(v,label+' '+(i+1)));}
     const [a,b,c,d]=parse(bounds,4,'Extent',number);
     if(c<=a||d<=b)throw Error('Expected increasing extent bounds.');
     const count=(v,l)=>whole(v,l,1,2147483647),g=parse(grid,2,'Matrix count',count),t=parse(tile,2,'Tile size',count),
       p=parse(pixel,2,'Pixel size',positive),tol=number(tolerance,'Tolerance',0),declared=[c-a,d-b];
     return g.map((v,i)=>{
       const observed=v*t[i]*p[i],delta=observed-declared[i];
       return ['X','Y'][i]+': matrix span '+fmt(observed)+', declared '+fmt(declared[i])+', delta '+fmt(delta)+
         ' ('+(Math.abs(delta)<=tol?'within':'outside')+' tolerance).';
     }).join('\n');
   },expected:'X: matrix span 1024, declared 1024, delta 0 (within tolerance).\nY: matrix span 1023.488, declared 1024, delta -0.512 (outside tolerance).'},
  {id:'ogc-tile-scale-cell-size-readback',title:'OGC tile nominal scale vs cell size readback',zh:'OGC 瓦片名义比例尺与像元大小核对',
   desc:'Apply the OGC nominal 0.28 mm reference pixel to compare a tile matrix scaleDenominator with its declared cell size. The decimal tolerance check is exact; displayed values are rounded. Use a known meters-per-unit factor for a projected CRS.',
   zhDesc:'按 OGC 名义 0.28 mm 像素，将 tile matrix 的 scaleDenominator 与声明像元大小比对。容差按十进制精确判断，显示值会舍入；须提供已知的投影坐标单位换算米系数。',
   evidence:['https://docs.ogc.org/is/17-083r4/17-083r4.html'],
   fields:[f('scale','Scale denominator','100000'),f('factor','Projected CRS meters per unit','1'),f('cell','Advertised cell size in CRS units','27.9'),f('tolerance','Absolute cell-size tolerance','0.01')],
   run({scale,factor,cell,tolerance}){
     const [d,de]=exactDecimal(scale,'Scale denominator'),[u,ue]=exactDecimal(factor,'Meters per unit'),
       [a,ae]=exactDecimal(cell,'Advertised cell size'),[t,te]=exactDecimal(tolerance,'Tolerance',true);
     // 0.28 mm = 7 / 25000 meters. Compare the exact decimal cross-products before formatting.
     const nominalNum=d*7n*ue,nominalDen=de*25000n*u;
     const deltaNum=a*nominalDen-nominalNum*ae,deltaDen=ae*nominalDen;
     const expected=approximateRatio(nominalNum,nominalDen),delta=approximateRatio(deltaNum,deltaDen);
     if(!Number.isFinite(expected))throw Error('Computed cell size is outside the finite numeric range.');
     const within=(deltaNum<0n?-deltaNum:deltaNum)*te<=t*deltaDen;
     const deltaDisplay=delta===0&&deltaNum!==0n?(deltaNum<0n?'negative':'positive')+' (below display precision)':fmt(delta);
     return 'Expected nominal cell size: '+fmt(expected)+' CRS units.\nAdvertised minus expected: '+deltaDisplay+' CRS units.\n'+
       (within?'Within the supplied tolerance.':'Outside the supplied tolerance.');
   },expected:'Expected nominal cell size: 28 CRS units.\nAdvertised minus expected: -0.1 CRS units.\nOutside the supplied tolerance.'},
  {id:'wmts-tile-matrix-limits-readback',title:'WMTS TileMatrixLimits row and column readback',zh:'WMTS 瓦片图层行列边界核对',
   desc:'Check one zero-based tile request against the full matrix and a layer’s inclusive limits. Copy numeric values for the same matrix identifier from WMTS capabilities. Does not fetch capabilities or tiles, flip rows, or handle variable-width grids.',
   zhDesc:'核对一条从零编号的瓦片请求是否落在完整矩阵及图层的闭区间内。从 WMTS Capabilities 抄取同一矩阵标识的字段。不请求能力文档或瓦片、不翻转行、不处理可变列宽网格。',
   evidence:['https://docs.ogc.org/is/17-083r4/17-083r4.html#toc20','https://github.com/3liz/lizmap-web-client/issues/2166'],
   fields:[f('matrix','MatrixWidth,MatrixHeight','8,4'),f('limits','MinTileRow,MaxTileRow,MinTileCol,MaxTileCol','1,2,2,6'),f('request','TileRow,TileCol','3,6')],
   quickDemos:{
     layerEdge:{matrix:'8,8',limits:'2,4,1,5',request:'4,5'},
     outsideLayer:{matrix:'8,8',limits:'2,4,1,5',request:'5,5'},
     outsideMatrix:{matrix:'8,8',limits:'2,4,1,5',request:'8,5'}
   },
   isFictionalRun(input){
     const defaults=Object.fromEntries(this.fields.map(([key,,value])=>[key,value]));
     return [defaults,...Object.values(this.quickDemos)].some(demo=>Object.entries(demo).every(([key,value])=>{
       const actual=String(input[key]??'').split(',').map(part=>part.trim()),expected=value.split(',');
       return actual.length===expected.length&&actual.every((part,i)=>/^\d{1,10}$/.test(part)&&Number(part)===Number(expected[i]));
     }));
   },
   run({matrix,limits,request}){
     const parse=(raw,count,label,min)=>{
       const values=String(raw??'').split(',');
       if(values.length!==count)throw Error(label+' needs '+count+' comma-separated integers.');
       return values.map(v=>whole(v,label,min,2147483647));
     };
     const [width,height]=parse(matrix,2,'Matrix size',1),
       [minRow,maxRow,minCol,maxCol]=parse(limits,4,'Layer limits',0),
       [row,col]=parse(request,2,'Requested indices',0);
     if(minRow>maxRow||minCol>maxCol)throw Error('Layer minimum must not exceed its maximum.');
     const full='Matrix bounds (inclusive): rows 0–'+(height-1)+', columns 0–'+(width-1)+'.';
     const layer='Layer limits (inclusive): rows '+minRow+'–'+maxRow+', columns '+minCol+'–'+maxCol+'.';
     const invalid=[maxRow>=height?'MaxTileRow must be at most MatrixHeight − 1.':'',
       maxCol>=width?'MaxTileCol must be at most MatrixWidth − 1.':''].filter(Boolean);
     if(invalid.length)return [full,layer,'Invalid layer limits: '+invalid.join(' ')].join('\n');
     const edges=(rowMin,rowMax,colMin,colMax)=>[
       row<rowMin?'TileRow '+row+' is below '+rowMin+'.':row>rowMax?'TileRow '+row+' exceeds '+rowMax+'.':'',
       col<colMin?'TileCol '+col+' is below '+colMin+'.':col>colMax?'TileCol '+col+' exceeds '+colMax+'.':''
     ].filter(Boolean);
     const outsideMatrix=edges(0,height-1,0,width-1),outsideLayer=edges(minRow,maxRow,minCol,maxCol);
     const outcome=outsideMatrix.length?'Request is outside the full matrix.':
       outsideLayer.length?'Request is inside the full matrix but outside the layer limits.':
       'Request is inside the advertised layer limits; this does not verify the tile exists.';
     return [full,layer,outcome,...(outsideMatrix.length?outsideMatrix:outsideLayer)].join('\n');
   },expected:'Matrix bounds (inclusive): rows 0–3, columns 0–7.\nLayer limits (inclusive): rows 1–2, columns 2–6.\nRequest is inside the full matrix but outside the layer limits.\nTileRow 3 exceeds 2.'},
  {id:'geotiff-single-nodata-tag-fit',title:'GeoTIFF shared NoData tag fit',zh:'GeoTIFF 多波段共用 NoData 标签核对',
   desc:'Check whether intended GeoTIFF band NoData values agree for the single GDAL_NODATA tag used by the GDALGeoTIFF profile. Enter decimal values, NaN, or unset. Does not inspect TIFF bytes, masks, sidecars or pixel type ranges.',
   zhDesc:'核对多波段计划使用的 NoData 是否能共用 GDALGeoTIFF 的单个 GDAL_NODATA 标签。可填十进制、NaN 或 unset。不查看 TIFF 字节、掩膜、旁车或像素类型范围。',
   evidence:['https://gdal.org/en/stable/drivers/raster/gtiff.html#nodata-value'],
   fields:[f('bands','One proposed NoData value per band','-9999\n-9.999e3\nunset','area')],
   run({bands}){
     const s=String(bands??'').trim();
     if(!s||s.length>20000)throw Error('Paste one NoData value per band.');
     const r=s.split(/\r?\n/);
     if(r.length>500)throw Error('Review at most 500 bands.');
     function key(v,i){
       const k=v.trim().toLowerCase();
       if(k==='nan'||k==='unset')return k;
       if(k.length>80||!decimal.test(k))throw Error('Band '+(i+1)+' needs a decimal, NaN, or unset.');
       const [m,e='0']=k.split('e'),exp=Number(e),[a,b='']=m.replace(/^[+-]/,'').split('.');
       if(!Number.isSafeInteger(exp)||Math.abs(exp)>10000)throw Error('Exponent is outside this preview range.');
       const digits=(a+b).replace(/^0+/,'');
       if(!digits)return '0';
       const cut=digits.replace(/0+$/,'');
       return (m.startsWith('-')?'-':'')+cut+'e'+(exp-b.length+digits.length-cut.length);
     }
     const keys=r.map(key),groups=new Map(),unset=keys.filter(x=>x==='unset').length;
     keys.forEach((k,i)=>{
       if(!groups.has(k))groups.set(k,[]);
       const ranges=groups.get(k),last=ranges.at(-1);
       if(last&&last[1]===i)last[1]=i+1;
       else ranges.push([i+1,i+1]);
     });
     const detail=Array.from(groups.values(),ranges=>{
       const first=ranges[0][0],label=r[first-1].trim();
       return label+': '+(ranges.length===1&&ranges[0][1]===first?'band ':'bands ')+
         ranges.map(([lo,hi])=>lo===hi?String(lo):lo+'–'+hi).join(', ');
     });
     return 'Bands: '+r.length+'. Unset: '+unset+'. Distinct set values: '+(groups.size-(unset?1:0))+'.\n'+
       (unset===r.length?'No band requests a NoData tag.':groups.size===1?
         'All supplied bands request the same value. Check support for the sample type separately.':
         'A single shared GDAL_NODATA tag cannot express the supplied per-band choices.')+'\n'+detail.join('\n');
   },expected:'Bands: 3. Unset: 1. Distinct set values: 1.\nA single shared GDAL_NODATA tag cannot express the supplied per-band choices.\n-9999: bands 1–2\nunset: band 3'},
  {id:'gdal-integer-nodata-value-fit',title:'GDAL integer NoData value fit',zh:'GDAL 整型栅格 NoData 值范围核对',
   desc:'Check whether one proposed raw NoData value fits a full-width GDAL integer band without rounding. Flags NaN, fractional values, range errors and integers that change through a Float64 conversion. Does not open a raster or validate its driver.',
   zhDesc:'检查一个原始 NoData 值是否能无舍入地放入 GDAL 全位宽整型波段，区分 NaN、小数、越界及经 Float64 后变值的整数。不打开栅格或验证驱动。',
   evidence:['https://gdal.org/en/stable/user/raster_data_model.html#raster-band','https://gdal.org/en/stable/doxygen/classGDALRasterBand.html','https://github.com/NatLabRockies/reVX/issues/273'],
   fields:[f('type','Full-width GDAL integer type: Byte, Int8, UInt16, Int16, UInt32, Int32, UInt64 or Int64','Byte'),
     f('value','Proposed raw NoData: decimal, NaN or unset','-9999')],
   normalizeExample(key,value){
     try{return key==='type'?(integerBandTypes[value.trim().toLowerCase()]?.[0]||value):String(nodataInteger(value));}
     catch{return value;}
   },
   run({type,value}){
     const key=String(type??'').trim().toLowerCase();
     if(!Object.hasOwn(integerBandTypes,key))throw Error('Choose one of the full-width integer band types listed above.');
     const [name,bits,signed]=integerBandTypes[key],half=1n<<(bits-1n);
     const min=signed?-half:0n,max=signed?half-1n:(1n<<bits)-1n;
     const n=nodataInteger(value);
     let result='Sample type: '+name+' ('+min+' through '+max+').\n';
     if(n==='unset')return result+'No NoData value requested. This does not check existing metadata or a mask.';
     if(n==='nan')return result+'Does not fit: NaN is not an integer sample.';
     if(n==='fractional')return result+'Does not fit: the proposed decimal is not a whole number.';
     if(n==='outside'||n<min||n>max)return result+'Does not fit: the proposed integer is outside the sample range.';
     result+='Fits as an integer sample: '+n+'.';
     if(BigInt(Number(n))!==n)result+='\nFloat64 changes this integer. Use type-specific Int64 or UInt64 NoData accessors and verify the file after writing.';
     return result+'\nThis does not check driver support, reduced NBITS, masks or collision with valid samples.';
   },expected:'Sample type: Byte (0 through 255).\nDoes not fit: the proposed integer is outside the sample range.'},
  {id:'kml-linestring-coordinate-tuple-review',title:'KML LineString coordinate tuple review',zh:'KML 线段坐标元组核对',
   desc:'Open KML 2.2 locally or paste LineString coordinates. Find malformed tuples and out-of-range longitude or latitude. Export positions without names or coordinates.',
   zhDesc:'本地打开 KML 2.2 或粘贴 LineString 坐标，检查元组格式和经纬度范围，导出不含地名和坐标的问题序号。',
   evidence:['https://developers.google.com/kml/documentation/kmlreference#linestring'],
   fields:[f('tuples','Coordinates element contents','-122.3,47.2 45,95 -122.1,47.1,24','area')],
   holdFailedFileInputs:true,
   quickDemos:{kmlExample:{tuples:kmlSample}},
   validateTextFile(text){if(!text.trim().startsWith('<'))throw Error('Choose a KML XML file.');kmlLines(text.trim());},
   run(input){return kmlReview(input).text;},
   reviewCsv(input){
     return ['linestring_position,tuple_position,issue',...kmlReview(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },expected:'Valid tuples: 2 of 3. Valid tuples with explicit altitude: 1.\nTuple 2: longitude or latitude is outside degree bounds.'}
];
})();
