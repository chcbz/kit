(()=>{
'use strict';
const example='id\tnotes\r\n006\t"Résumé\tfirst\r\nsecond"\r\n007\tReady\r\n';
const limit=2*1024*1024,recordLimit=5000;
const encodings=['UTF-8 without BOM','UTF-8 with BOM','UTF-16LE with BOM','UTF-16BE with BOM'];
function inspect(bytes){
 const at=(...head)=>head.every((n,i)=>bytes[i]===n);
 if(at(255,254,0,0)||at(0,0,254,255))throw Error('UTF-32 is not supported. Confirm the encoding with the exporter.');
 const n=at(255,254)?2:at(254,255)?3:at(239,187,191)?1:0;
 const start=n===1?3:n?2:0;
 let text;
 try{text=new TextDecoder(n===2?'utf-16le':n===3?'utf-16be':'utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(start));}
 catch{throw Error('Bytes do not match '+encodings[n]+'. This check does not guess a legacy encoding or BOM-less UTF-16.');}
 if(/\x00/.test(text))throw Error('NUL bytes after decoding. Check whether the file is binary or UTF-16 without a BOM.');
 const widths=[],mismatches=[];
 let line=1,first=1,fields=1,blank=0,state=0,have=false;
 // 0 field start; 1 unquoted; 2 quoted; 3 after closing quote.
 const end=()=>{
   if(have){
     if(widths.length>=recordLimit)throw Error('Use up to 5,000 nonblank records.');
     if(widths.length&&widths[0]!==fields)mismatches.push([first,fields]);
     widths.push(fields);
   }else ++blank;
   fields=1;state=0;have=false;
 };
 for(let i=0;i<text.length;i++){
   const c=text[i];
   if(c==='\r'||c==='\n'){
     if(c==='\r'&&text[i+1]==='\n')++i;
     if(state!==2){end();first=line+1;}
     ++line;continue;
   }
   have=true;
   if(state===2){
     if(c==='"'){if(text[i+1]==='"')++i;else state=3;}
   }else if(c==='\t'){fields++;state=0;}
   else if(c==='"'&&state===0)state=2;
   else if(c==='"'||state===3)throw Error('Not valid under this quoted TSV dialect near physical line '+line+'. Check the delimiter and quoting before import.');
   else state=1;
 }
 if(state===2)throw Error('An opening quote is not closed in the record starting on physical line '+first+'.');
 if(have)end();
 if(!widths.length)throw Error('No nonblank records to check.');
 return {encoding:encodings[n],rows:widths.length,columns:widths[0],blank,mismatches,fictional:text===example};
}
function checked(raw){
 let s;try{s=JSON.parse(raw);}catch{throw Error('Open a local Unicode text export or use the fictional example.');}
 const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 if(!s||!encodings.includes(s.encoding)||!int(s.rows,1,recordLimit)||!int(s.columns,1,limit+1)||!int(s.blank,0,limit)||
    typeof s.fictional!=='boolean'||!Array.isArray(s.mismatches)||s.mismatches.length>=s.rows||
    s.mismatches.some(x=>!Array.isArray(x)||x.length!==2||!int(x[0],1,limit+1)||!int(x[1],1,limit+1)||x[1]===s.columns))
   throw Error('Invalid local summary. Open the file again.');
 return s;
}
const scope='Checks decoding and tab-separated record widths only. No cell values are displayed or uploaded.';
const expected='Encoding: UTF-16LE with BOM.\nNonblank records: 3 (including the first record). First record fields: 2. Blank lines outside quotes: 0.\nWidth differences: 0.\n'+scope;
globalThis.KitPack=[{
 id:'excel-unicode-text-tsv-preflight',title:'Excel Unicode Text (UTF-16 TSV) import check',zh:'Excel Unicode 文本（UTF-16 TSV）导入预检',
 desc:'Open an Excel Unicode Text export and verify its encoding and quote-aware tab column counts separately. Inspect uneven record widths without showing cell values.',
 zhDesc:'打开 Excel Unicode 文本导出文件，分别核对编码和引号感知的制表符列数，不显示单元格内容。',
 evidence:['https://github.com/thomasfosterau/effect-document/issues/90','https://github.com/fderuiter/QRCraftly-web/issues/1287','https://github.com/kodpen/PinegrapCMS/issues/834'],
 fields:[['capture','Local text export summary',JSON.stringify({encoding:encodings[2],rows:3,columns:2,blank:0,mismatches:[],fictional:true}),'area']],
 fixtureText:example,
 async readLocal(file){
   if(!file.size||file.size>limit)throw Error('Choose one nonempty text export up to 2 MiB.');
   return JSON.stringify(inspect(new Uint8Array(await file.arrayBuffer())));
 },
 isFictionalRun({capture}){try{return checked(capture).fictional;}catch{return false;}},
 run({capture}){
   const {encoding,rows,columns,blank,mismatches}=checked(capture);
   return ['Encoding: '+encoding+'.','Nonblank records: '+rows+' (including the first record). First record fields: '+columns+'. Blank lines outside quotes: '+blank+'.',
     'Width differences: '+mismatches.length+'.',
     ...(columns===1?['The first record does not demonstrate multiple tab-separated columns. Check your export format before import.']:[]),
     ...mismatches.slice(0,80).map(([line,count])=>'Record starting on physical line '+line+': '+count+' fields.'),
     ...(mismatches.length>80?['Showing the first 80 differences.']:[]),scope].join('\n');
 },
 expected
}];
})();
