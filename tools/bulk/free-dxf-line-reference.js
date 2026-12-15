(() => {
'use strict';
const id='dxf-reference-line-length-review', limit=1048576, coords=[10,20,30,11,21,31];
const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const units={mm:'millimeters',in:'inches'};
const handle=s=>/^[a-f0-9]{1,16}$/i.test(s)?s.toUpperCase().replace(/^0+(?=.)/,''):'';
const entity=(h,end,space=[])=>['0','LINE','5',h,'100','AcDbEntity','8','0',...space,'100','AcDbLine','10','0','20','0','30','0','11',end[0],'21',end[1],'31',end[2]];
const sample=['999','Kit fictional 3-4-12 reference line','0','SECTION','2','HEADER','9','$ACADVER','1','AC1015','9','$INSUNITS','70','4','0','ENDSEC',
  '0','SECTION','2','ENTITIES',...entity('2A',[3,4,12]),...entity('2B',[10,0,0],['67','1','410','Layout1']),'0','ENDSEC','0','EOF'].join('\r\n')+'\r\n';
function parse(source){
  if(/\x00/.test(source)||source.startsWith('AutoCAD Binary DXF'))throw Error('Use text DXF, not binary DXF, DWG or UTF-16.');
  const lines=source.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/);
  while(lines.length%2&&lines.at(-1)==='')lines.pop();
  if(lines.length%2)throw Error('Incomplete DXF group pair.');
  let section='',found=false,eof=false,type='',tags=null,nesting=0;
  const usable=[],handles=new Set();
  function finish(){
    if(!tags)return;
    if(nesting)throw Error('Unclosed entity control group.');
    const values=code=>tags.get(code)||[];
    const one=code=>{
      const data=values(code);
      if(data.length>1)throw Error('Duplicate DXF group '+code+' in an entity.');
      return data[0];
    };
    const raw=one(5), h=raw===undefined?'':handle(raw);
    if(raw!==undefined){
      if(!h||h==='0'||handles.has(h))throw Error('Invalid or duplicate entity handle in ENTITIES.');
      handles.add(h);
    }
    if(type!=='LINE')return;
    const space=one(67),layout=one(410);
    if(space!==undefined&&!/^[01]$/.test(space))throw Error('Unknown LINE space flag.');
    if(layout==='')throw Error('Empty LINE layout name.');
    if(space==='1'||(layout!==undefined&&layout.toUpperCase()!=='MODEL'))return;
    const points=coords.map(code=>{
      const s=one(code);
      return s!==undefined&&decimal.test(s)?s:null;
    });
    usable.push({h,points:points.every(v=>v!==null&&Number.isFinite(Number(v)))?points:null});
  }
  for(let i=0;i<lines.length;i+=2){
    const code=lines[i].trim(),value=lines[i+1].trim();
    if(!/^\d{1,4}$/.test(code))throw Error('Malformed DXF group code at line '+(i+1)+'.');
    const g=Number(code);
    if(g===999)continue;
    if(eof)throw Error('Unexpected groups after DXF EOF.');
    if(g===0){
      finish();tags=null;nesting=0;
      if(value==='SECTION'){
        if(section||lines[i+2]?.trim()!=='2'||!lines[i+3]?.trim())throw Error('Malformed DXF SECTION.');
        section=lines[i+3].trim();i+=2;
        if(section==='ENTITIES'){
          if(found)throw Error('More than one ENTITIES section.');
          found=true;
        }
      }else if(value==='ENDSEC'){
        if(!section)throw Error('Unexpected DXF ENDSEC.');
        section='';
      }else if(value==='EOF'){
        if(section)throw Error('Unclosed DXF section.');
        eof=true;
      }else if(section==='ENTITIES'){
        type=value;tags=new Map();
      }else if(!section)throw Error('DXF entity outside a section.');
    }else if(!section||(section==='ENTITIES'&&!tags)){
      throw Error('Unexpected group outside a DXF entity or section.');
    }else if(tags){
      if(g===102){
        if(value.startsWith('{'))nesting++;
        else if(value==='}'&&nesting)nesting--;
        else throw Error('Malformed entity control group.');
      }else if(!nesting&&[5,67,410,...coords].includes(g)){
        if(!tags.has(g))tags.set(g,[]);
        tags.get(g).push(value);
      }
    }
  }
  if(!eof||!found)throw Error('A complete text DXF with ENTITIES and EOF is required.');
  if(!usable.length)throw Error('No supported model-space LINE found in ENTITIES.');
  return usable;
}
const capture=JSON.stringify({lines:parse(sample),fictional:true});
const fmt=n=>String(Number(n.toPrecision(12)));
// Preserve the DXF decimals through subtraction and the inclusive squared
// comparison. A display approximation (Math.hypot) must never decide a fit.
function commonScale(values){
  const parts=values.map(value=>{
    const s=String(value);
    const [mantissa,power='0']=s.toLowerCase().split('e');
    if(s.length>128||!decimal.test(s)||Math.abs(Number(power))>400)
      throw Error('Use decimal values up to 128 characters with exponents from -400 to 400.');
    const fraction=mantissa.split('.')[1]||'';
    return {digits:BigInt(mantissa.replace('.','')),power:Number(power)-fraction.length};
  });
  const scale=Math.min(...parts.map(p=>p.power));
  return {scale,ints:parts.map(p=>p.digits*10n**BigInt(p.power-scale))};
}
function review({capture:raw,entityHandle='',unit='',approved='',tolerance=''}){
  let data;try{data=JSON.parse(raw);}catch{throw Error('Open a local text DXF first.');}
  if(!Array.isArray(data?.lines)||!data.lines.length)throw Error('No LINE data loaded.');
  const search=entityHandle.trim(), h=handle(search);
  if(search&&(!h||h==='0'))throw Error('Use a plain hexadecimal LINE handle from the delivered file.');
  if(data.lines.length>1&&!data.lines.some(line=>line.h))throw Error('This DXF has several LINE records but no usable handles. Ask for a handle-preserving export or a one-LINE verification file.');
  if(!search&&data.lines.length!==1)throw Error('More than one model-space LINE. Enter the reference LINE handle.');
  const selected=search?data.lines.find(line=>line.h===h):data.lines[0];
  if(!selected)throw Error('No model-space LINE matches that handle in the delivered file.');
  const p=selected.points;
  if(!Array.isArray(p)||p.length!==6||!p.every(v=>typeof v==='string'&&Number.isFinite(Number(v))))throw Error('The selected LINE must explicitly store six finite endpoint coordinates.');
  const ref=approved.trim(),tol=tolerance.trim(),compare=Boolean(unit||ref||tol);
  const expected=Number(ref),margin=Number(tol);
  if(compare&&(!Object.hasOwn(units,unit)||!decimal.test(ref)||!decimal.test(tol)||!Number.isFinite(expected)||expected<=0||!Number.isFinite(margin)||margin<0||(margin===0&&/[1-9]/.test(tol.split(/e/i)[0]))))
    throw Error('Choose a confirmed common unit, a positive reference length and a nonnegative tolerance, or leave all three blank.');
  const {scale,ints}=commonScale(compare?[...p,ref,tol]:p);
  const delta=ints.slice(3,6).map((end,i)=>end-ints[i]);
  const [dx,dy,dz]=delta.map(n=>Number(n+'e'+scale));
  const wcs=Math.hypot(dx,dy,dz),xy=Math.hypot(dx,dy);
  if(!Number.isFinite(wcs)||!wcs)throw Error('Reference LINE has zero or unrepresentable length.');
  let result='drawing_units_only',details='';
  if(compare){
    const squared=delta.reduce((sum,n)=>sum+n*n,0n),target=ints[6],band=ints[7];
    const lower=target>band?target-band:0n,upper=target+band;
    result=squared>=lower*lower&&squared<=upper*upper?'within_tolerance':'outside_tolerance';
    // Rationalize |length - target| to avoid cancellation near a boundary.
    const diff=squared-target*target;
    const digits=String(diff<0n?-diff:diff);
    const exponent=Math.floor(Math.log10(Math.max(wcs,expected)));
    const denominator=10**Math.max(-323,exponent);
    const numerator=Number(digits+'e'+(2*scale-Math.max(-323,exponent)));
    const deviation=Number.isFinite(numerator)?numerator/(wcs/denominator+expected/denominator):Math.abs(wcs-expected);
    const shown=diff&&deviation===0?'below display precision':fmt(deviation);
    details='\nApproved 3D reference: '+fmt(expected)+' ± '+fmt(margin)+' '+units[unit]+'. Absolute difference: '+shown+' '+units[unit]+'.\n'+
      (result==='within_tolerance'?'Within entered tolerance.':'Outside entered tolerance.')+
      (shown===fmt(margin)&&squared!==lower*lower&&squared!==upper*upper?' Display values are rounded; the comparison uses the original decimals.':'');
  }
  const label=unit?' '+units[unit]:' drawing units (unconfirmed)';
  return {result,output:'WCS 3D length: '+fmt(wcs)+label+'.\nWCS XY projection: '+fmt(xy)+label+'.'+details+
    '\nSource LINE only. No unit inference, CAD import test, or cut acceptance.'};
}
const form={capture,entityHandle:'',unit:'mm',approved:'13',tolerance:'0'};
globalThis.KitPack=[{
  id,title:'DXF reference LINE length check',zh:'DXF 基准直线长度核对',
  desc:'Read one model-space LINE in a local text DXF. Separate 3D endpoint distance from the XY projection and compare the source length with an independently approved reference.',
  zhDesc:'离线测量文本 DXF 的模型空间基准直线，区分三维长度和 XY 投影；只按外部确认的单位与容差比较，不根据图纸头推断。',
  evidence:['https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-DXF/files/GUID-FCEF5726-53AE-4C43-B4EA-C84EB8686A66.htm','https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-DXF/files/GUID-3610039E-27D1-4E23-B6D3-7E60B22BB5BD.htm','https://ezdxf.readthedocs.io/en/stable/dxfentities/dxfentity.html#ezdxf.entities.DXFEntity.dxf.handle'],
  fields:[['capture','Local DXF LINE data',capture,'area'],['entityHandle','LINE handle (if more than one)','', 'text'],['unit','Independently confirmed unit for both lengths','mm','text'],['approved','Approved 3D length','13','text'],['tolerance','Absolute tolerance in that same unit','0','text']],
  fixture:{sample},
  quickDemos:{atLimit:{...form,approved:'12.95',tolerance:'0.05'},overLimit:{...form,approved:'12.95',tolerance:'0.049'} },
  isFictionalRun({capture:raw}){try{return JSON.parse(raw)?.fictional===true;}catch{return false;}},
  async readLocal(file,canceled){
    if(file.size>limit)throw Error('Text DXF exceeds 1 MiB. Export a small separate verification drawing.');
    const bytes=await file.arrayBuffer();
    if(canceled())throw Error('Reading superseded by a different file.');
    const source=new TextDecoder('windows-1252').decode(bytes).replace(/^ï»¿/,'');
    const ls=parse(source);
    return JSON.stringify({lines:ls,fictional:source===sample});
  },
  run(input){return review(input).output;},
  reviewCsv(input){return 'check,result\r\nreference_line_length,'+review(input).result+'\r\n';},
  expected:review(form).output
}];
})();
