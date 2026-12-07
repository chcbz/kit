const test=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=fs.readFileSync(__dirname+'/../../public/kit-events.js','utf8');
const guide='/print-size-check/crop-guide.html';
function collect(pathname, navigator={}, search='', realTool, manual) {
  const calls=[], callbacks={}, window={};
  vm.runInNewContext(code, {
    location:{origin:'https://kit.chcbz.net',pathname,search}, navigator,window,URLSearchParams,
    document:{querySelectorAll(selector){a.equal(selector,'[data-crop-guide-demo]');return [{addEventListener:(type,fn)=>{callbacks[type]=fn;}}];}},
    fetch(path,options){calls.push([path,options.body.toString(),options.credentials,options.referrerPolicy]);return Promise.resolve();},
  });
  callbacks.click?.();callbacks.click?.();
  if(realTool){window.kitUsed?.(realTool);window.kitUsed?.(realTool);}
  if(manual){window.kitManualPrintCheck?.();window.kitManualPrintCheck?.();}
  return calls;
}
test('successful manual checks send a single fixed event only on the checker and respect DNT/GPC',()=>{
  const url='/print-size-check/', seen=[['/api/event','tool=print-size-check&kind=visit','omit','no-referrer']];
  a.deepEqual(collect(url,{},'',null,true),[...seen,['/api/event','tool=print-size-check&kind=manual_size_check','omit','no-referrer']]);
  a.deepEqual(collect('/caption-preflight/',{},'',null,true),[['/api/event','tool=caption-preflight&kind=visit','omit','no-referrer']]);
  a.deepEqual(collect(url,{doNotTrack:'1'},'',null,true),[]);
  a.deepEqual(collect(url,{globalPrivacyControl:true},'',null,true),[]);
});
test('guide records fixed page and click events once, with no metadata or credentials',()=>{
  a.deepEqual(collect(guide), [
    ['/api/event','tool=print-size-check&kind=guide','omit','no-referrer'],
    ['/api/event','tool=print-size-check&kind=guide_click','omit','no-referrer'],
  ]);
});
test('SRT only classifies the exact public example link and never transmits query data',()=>{
  const path='/caption-preflight/utf8/';
  a.deepEqual(collect(path,{},'?example=utf16'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=utf8-bom'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=renamed-vtt'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=bad-timecode'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=replacement'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=windows-1256'),[['/api/event','tool=srt-utf8&kind=example_entry','omit','no-referrer']]);
  a.deepEqual(collect(path,{},'?example=utf16&extra=private-value'),[['/api/event','tool=srt-utf8&kind=visit','omit','no-referrer']]);
  a.deepEqual(collect(path,{globalPrivacyControl:true},'?example=utf16'),[]);
});
test('does not change regular or opted-out counters',()=>{
  a.deepEqual(collect(guide,{doNotTrack:'1'}),[]);
  a.deepEqual(collect(guide,{globalPrivacyControl:true}),[]);
  a.deepEqual(collect('/print-size-check/'),[['/api/event','tool=print-size-check&kind=visit','omit','no-referrer']]);
});
test('only the exact Shopify share link receives a fixed demo event',()=>{
  const path='/redirect-desk/check.html', search='?example=map-findings&via=shopify-community';
  a.deepEqual(collect(path,{},search),[['/api/event','tool=redirect-desk&kind=shopify_demo_open','omit','no-referrer']]);
  a.deepEqual(collect(path,{},search+'&extra=private-value'),[]);
  a.deepEqual(collect(path,{doNotTrack:'1'},search),[]);
  a.deepEqual(collect(path,{globalPrivacyControl:true},search),[]);
});
test('tagged guide clicks and file runs use fixed labels and remain separate',()=>{
  const kinds=calls=>calls.map(row=>new URLSearchParams(row[1]).get('kind'));
  a.deepEqual(kinds(collect(guide,{},'?via=designer-news')),['guide','designer_guide_open','guide_click','designer_demo_click']);
  a.deepEqual(kinds(collect('/print-size-check/index.html',{},'?example=frame-fit&via=designer-news')),['visit']);
  a.deepEqual(kinds(collect('/print-size-check/index.html',{},'?example=frame-fit&via=designer-news','print-size-check')),['visit','use','designer_file_run']);
  a.deepEqual(kinds(collect(guide,{},'?via=designer-news&email=private')),['guide','guide_click']);
  const path='/caption-preflight/utf8/', query='?example=windows-1252&via=subtle';
  a.deepEqual(kinds(collect(path,{},query)),['example_entry','subtle_example_open']);
  a.deepEqual(kinds(collect(path,{},query,'srt-utf8')),['example_entry','subtle_example_open','use','subtle_file_run']);
  a.deepEqual(collect(path,{globalPrivacyControl:true},query,'srt-utf8'),[]);
});
