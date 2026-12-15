(() => {
'use strict';
const id='dxf-insunits-handoff-review',limit=262144;
const units=['unitless','inches','feet','miles','millimeters','centimeters','meters','kilometers','microinches','mils','yards','angstroms','nanometers','microns','decimeters','decameters','hectometers','gigameters','astronomical units','light years','parsecs','US survey feet','US survey inches','US survey yards','US survey miles'];
// Exact millimeters per unit. US survey foot = 1200/3937 meters.
const sizes={
  1:[127n,5n,'inch'],2:[1524n,5n,'foot'],3:[1609344n,1n,'mile'],4:[1n,1n,'millimeter'],
  5:[10n,1n,'centimeter'],6:[1000n,1n,'meter'],7:[1000000n,1n,'kilometer'],9:[127n,5000n,'mil'],
  10:[4572n,5n,'yard'],14:[100n,1n,'decimeter'],21:[1200000n,3937n,'US survey foot'],
  22:[100000n,3937n,'US survey inch'],23:[3600000n,3937n,'US survey yard'],24:[6336000000n,3937n,'US survey mile']
};
const briefCodes=Object.keys(sizes).map(Number);
function relation(code,target){
 const [a,b,name]=sizes[code],[c,d]=sizes[target];
 let n=a*d,m=b*c,x=n,y=m;
 while(y)[x,y]=[y,x%y];
 n/=x;m/=x;
 let amount=n+'/'+m;
 for(let scale=1n,digits=0;digits<=9;scale*=10n,digits++){
  if(n*scale%m)continue;
  const raw=String(n*scale/m).padStart(digits+1,'0');
  amount=digits?raw.slice(0,-digits)+'.'+raw.slice(-digits):raw;
  break;
 }
 return 'Unit relation: 1 '+name+' = '+amount+' '+units[target]+'.';
}
const head=unit=>['999','Kit fictional drawing handoff','0','SECTION','2','HEADER','9','$ACADVER','1','AC1015','9','$MEASUREMENT','70','1',
 ...(unit===null?[]:['9','$INSUNITS','70',String(unit)]),'0','ENDSEC'].join('\r\n')+'\r\n';
const sample=unit=>head(unit)+'0\r\nSECTION\r\n2\r\nENTITIES\r\n0\r\nENDSEC\r\n0\r\nEOF\r\n';
const samples=Object.fromEntries([['inch',1],['mm',4],['unitless',0],['missing',null]].map(([k,u])=>[k,sample(u)]));
const caveat='Header evidence only. Not a measurement, importer test, or instruction to rescale the drawing.';
function readHeader(text){
  if(text.startsWith('AutoCAD Binary DXF')||text.startsWith('AC10')||text.slice(0,128).includes('\u0000'))
    throw Error('Use a text DXF export; binary DXF, DWG and UTF-16 are not supported.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
  let i=0,n=0;
  function take(){
    if(i+1>=lines.length)throw Error('No complete HEADER section was found within the first 256 KiB.');
    const code=lines[i++].trim(),value=lines[i++].trim();n++;
    if(!/^\d{1,4}$/.test(code)||/[\u0000]/.test(value))throw Error('Invalid DXF group at pair '+n+'. Open a text DXF file.');
    return [Number(code),value];
  }
  function next(){let pair=take();while(pair[0]===999)pair=take();return pair;}
  let [code,value]=next();
  if(code!==0||value!=='SECTION')throw Error('Expected a DXF SECTION followed by HEADER.');
  [code,value]=next();
  if(code!==2||value!=='HEADER')throw Error('Use a text DXF whose first section is HEADER.');
  let version='',unit=null,seen=false,gotValue=false,unitPosition=0;
  while(true){
    [code,value]=next();
    if(code===0){
      if(value!=='ENDSEC')throw Error('Unexpected DXF group before the end of HEADER.');
      break;
    }
    if(code!==9)continue;
    if(value==='$INSUNITS'){
      if(seen)throw Error('HEADER contains more than one $INSUNITS declaration.');
      seen=true;unitPosition=n;
      const [type,number]=next();
      if(type!==70||!/^\+?\d{1,5}$/.test(number))throw Error('Expected a numeric group 70 value after $INSUNITS.');
      unit=Number(number);gotValue=true;
    }else if(value==='$ACADVER'){
      const [type,name]=next();
      if(type!==1||version||!/^AC\d{4}$/.test(name))throw Error('Invalid or duplicate $ACADVER value.');
      version=name;
    }
  }
  return {unit:gotValue?unit:null,version,unitPosition};
}
function inspect({capture,expected}){
  let c;try{c=JSON.parse(capture);}catch{throw Error('Open a local text DXF before running.');}
  if(!c||!(c.unit===null||Number.isSafeInteger(c.unit)&&c.unit>=0&&c.unit<=99999)||
      !Number.isSafeInteger(c.unitPosition)||c.unitPosition<0||!/^$|^AC\d{4}$/.test(c.version))
    throw Error('No supported DXF header capture.');
  if(expected!==''&&!briefCodes.map(String).includes(expected))throw Error('Choose an approved drawing unit, or leave it unselected.');
  const code=c.unit;
  const result=code===null?'not_declared':code===0?'explicit_unitless':code>=units.length?'unknown_unit_code':
    expected===''?'declared_only':Number(expected)===code?'matches_brief':'differs_from_brief';
  return {...c,result,expected};
}
const results={not_declared:'The header does not declare drawing units.',
 explicit_unitless:'The header explicitly says unitless. Confirm the intended unit with the sender.',
 unknown_unit_code:'The declared code is outside the documented 0–24 range.',
 declared_only:'No approved drawing unit was supplied.',matches_brief:'Declared unit matches the approved drawing unit.',
 differs_from_brief:'Declared unit differs from the approved drawing unit. Confirm before importing.'};
const capture=JSON.stringify({...readHeader(samples.inch),fictional:true});
globalThis.KitPack=[{
 id,title:'DXF drawing unit declaration check',zh:'DXF 图纸单位声明核对',
 desc:'Read $INSUNITS from a local text DXF. Distinguish a missing header variable, explicitly unitless, and a named unit that does not match the handoff brief.',
 zhDesc:'本地读取文本 DXF 的 $INSUNITS，区分未声明、明确无单位及与交付约定不同的单位。不打开 CAD，不测几何尺寸。',
 evidence:['https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm','https://ezdxf.readthedocs.io/en/stable/concepts/units.html#insunits','https://github.com/deepnest-next/deepnest/issues/223','https://github.com/FreeCAD/FreeCAD/issues/10253'],
 fields:[['capture','Local DXF header',capture,'area'],['expected','Approved drawing unit (optional)','4','text']],
 fixture:{samples,briefCodes:briefCodes.map(code=>[code,units[code]])},
 isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
 async readLocal(file,canceled){
   const bytes=await file.slice(0,limit).arrayBuffer();
   if(canceled())throw Error('Reading superseded by a different file.');
   const text=new TextDecoder('windows-1252').decode(bytes).replace(/^ï»¿/,'');
   return JSON.stringify({...readHeader(text),fictional:file.size===bytes.byteLength&&Object.values(samples).includes(text)});
 },
 run(input){
   const {unit,version,unitPosition,expected,result}=inspect(input);
   return ['DXF version header: '+(version||'not declared')+'.',
     '$INSUNITS: '+(unit===null?'not declared':unit+' ('+(units[unit]||'unrecognized')+'), header pair '+unitPosition)+'.',
     ...(expected!==''?['Approved drawing unit: '+units[Number(expected)]+'.']:[]),
     results[result],...(result==='differs_from_brief'&&sizes[unit]?[relation(unit,expected)]:[]),caveat].join('\n');
 },
 reviewCsv(input){return 'check,result\r\ninsert_units,'+inspect(input).result+'\r\n';},
 expected:'DXF version header: AC1015.\n$INSUNITS: 1 (inches), header pair 8.\nApproved drawing unit: millimeters.\n'+results.differs_from_brief+'\nUnit relation: 1 inch = 25.4 millimeters.\n'+caveat
}];
})();
