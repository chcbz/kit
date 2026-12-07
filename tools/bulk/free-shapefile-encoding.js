'use strict';
(()=>{
 const span='Declarations only: no DBF attribute records, geometry, or receiving application were checked.';
 const control={ldid:87,cpg:'UTF-8',cst:false,example:true};
 function capture(text){
  let x;try{x=JSON.parse(text);}catch{throw Error('Open a local DBF or load the example first.');}
  if(!x||!Number.isInteger(x.ldid)||x.ldid<0||x.ldid>255||typeof x.cst!=='boolean'||
   !(x.cpg===null||typeof x.cpg==='string'&&x.cpg.length<=128))throw Error('Invalid header readback.');
  return x;
 }
 function header(bytes,size){
  if(bytes.length!==32||!([0x03,0x83].includes(bytes[0])))throw Error('Expected a classic 32-byte dBASE III DBF header.');
  const length=bytes[8]+bytes[9]*256,record=bytes[10]+bytes[11]*256;
  if(length<33||(length-33)%32||length>size||record<1)throw Error('DBF header length or record width is invalid.');
  return bytes[29];
 }
 globalThis.KitShapeDbfHeader=header;
 function label(raw){
  const name=raw.replace(/^[ \t]+|[ \t\r\n]+$/g,'').toUpperCase();
  return ({'UTF-8':'UTF-8','UTF8':'UTF-8','65001':'UTF-8','1252':'Windows-1252','CP1252':'Windows-1252',
   'WINDOWS-1252':'Windows-1252','1250':'Windows-1250','CP1250':'Windows-1250','WINDOWS-1250':'Windows-1250',
   'ISO-8859-1':'ISO-8859-1'})[name]||null;
 }
 function run({source}){
  const {ldid,cpg,cst}=capture(source);
  const byte='0x'+ldid.toString(16).toUpperCase().padStart(2,'0');
  const legacy=ldid===0x57?'ISO-8859-1':null;
  const code=cpg===null?null:label(cpg);
  return ['DBF language-driver ID: '+byte+(legacy?' (documented GDAL fallback: '+legacy+').':ldid===0?' (unset).':'. Mapping not assessed in this check.'),
   cpg===null?'Same-name CPG not supplied.':code?'CPG label: '+code+'.':'CPG supplied, but its label is empty or outside this check’s supported set.',
   ...(cst?['A same-name CST was supplied. It is not a CPG and was not interpreted.']:[]),
   ...(code&&legacy&&code!==legacy?['Declarations differ: dropping the CPG can change how an importer interprets text.']:
    cpg===null&&legacy?['Without a CPG, GDAL documents '+legacy+' as the fallback for this LDID; verify actual attributes in the receiving application.']:[]),
   span].join('\n');
 }
 globalThis.KitPack=[{
  id:'shapefile-dbf-cpg-encoding-readback',title:'Shapefile DBF and CPG encoding readback',zh:'Shapefile DBF 与 CPG 字符编码声明核对',
  desc:'Read the language-driver byte of a local shapefile DBF and check its same-name CPG before a GIS handoff. See what changes when a UTF-8 declaration is left out.',
  zhDesc:'在浏览器本地读取 Shapefile 的 DBF 编码字节，核对同名 CPG，并识别 UTF-8 声明遗漏；不读取属性数据。',
  evidence:['https://gdal.org/en/stable/drivers/vector/shapefile.html#encoding','https://github.com/qgis/QGIS/issues/50603','https://github.com/qgis/QGIS/issues/53811'],
  fields:[['source','Local encoding declarations',JSON.stringify(control),'area']],
  isFictionalRun({source}){try{return capture(source).example===true;}catch{return false;}},
  run,
  expected:'DBF language-driver ID: 0x57 (documented GDAL fallback: ISO-8859-1).\nCPG label: UTF-8.\nDeclarations differ: dropping the CPG can change how an importer interprets text.\n'+span
 }];
})();
