'use strict';
// Replay the same postMessage boundary in separate VMs. No GA library or network.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const assets=process.argv[2]||path.resolve(__dirname,'../public/portal-assets');
const read=file=>new vm.Script(fs.readFileSync(path.join(assets,file),'utf8'),{filename:file});
const sender=read('tool-analytics-v1.js'),receiver=read('tool-analytics-frame-v1.js');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net',secret='private-example';
const github='https://github.com/org/repo?ref='+secret;
const cases=[
 ['bundle-build-capacity',''],
 ['googlebot-robots-path-match','#robots-path-inputs'],
 ['json-patch-array-move-index-preview','#move-forward'],
 ['shopify-variant-inventory-policy-readback',''],
 ['json-i-json-duplicate-member-review','#check-json-ci']
];
function replay(id,suffix,referrer,expected,navigator={},deny=false){
 const canonical=site+'/tools/'+id+'/';
 const parent={},window={parent,addEventListener(type,f){assert.equal(type,'message');this.receive=f;}};
 const document={createElement:()=>({}),head:{append(){}}};
 receiver.runInNewContext({window,document},{timeout:800});
 let load,run;
 const bridge={setAttribute(){},addEventListener(type,f){if(type==='load')load=f;},
   contentWindow:{postMessage(data,target){
    assert.equal(target,relay);assert.ok(!JSON.stringify(data).includes(secret));
    window.receive({origin:site,source:parent,data});
   }}};
 const page={dataset:{kitId:id},querySelector(){return null;},querySelectorAll(){return [];},
   addEventListener(type,f){if(type==='kit:real-tool-run')run=f;},
   append(frame){assert.equal(frame.referrerPolicy,'no-referrer');load();}};
 sender.runInNewContext({location:new URL(canonical+suffix),navigator,URL,URLSearchParams,
   localStorage:{getItem:()=>deny?'deny':null},
   document:{referrer,querySelector:()=>page,createElement:()=>bridge,getElementById:()=>null}},{timeout:800});
 if(run)run();
 if(expected===false){assert.equal(window.dataLayer,undefined,id+suffix);return;}
 const events=window.dataLayer.filter(x=>x[0]==='event');
 assert.deepEqual(events.map(x=>x[1]).join(','),'page_view,kit_tool_run',id);
 for(const e of events){
  assert.equal(e[2].kit_entry,expected,id+suffix);
  assert.equal(e[2].page_location,canonical);assert.equal(e[2].page_referrer,'');
 }
 const config=window.dataLayer.find(x=>x[0]==='config')[2];
 assert.equal(config.campaign_source,expected,id);
 assert.equal(config.campaign_medium,expected?'referral':undefined);
 assert.ok(!JSON.stringify(window.dataLayer).includes(secret));
}
for(const [id,suffix] of cases){
 replay(id,suffix,github,'github_origin');
 replay(id,suffix,'https://github.com.example.org/'+secret,undefined);
 replay(id,suffix,'',undefined);
 replay(id,suffix,github,false,{doNotTrack:'1'});
 replay(id,suffix,github,false,{globalPrivacyControl:true});
 replay(id,suffix,github,false,{},true);
 replay(id,'?raw='+secret,github,false);
 replay(id,'#'+secret,github,false);
}
replay(...cases[2],'https://jsonpatch.com/'+secret,'jsonpatch_origin');
console.log('Five GitHub entries and JSON Patch editorial distinction: 41 offline relay scenarios passed.');

const gltf='gltf-required-extension-receiver-check',listing='?ref=threejsresources';
replay(gltf,listing,'','threejsresources_link');
replay(gltf,listing,github,'threejsresources_link');
replay(gltf,'','',undefined);
replay(gltf,listing,'',false,{doNotTrack:'1'});
replay(gltf,listing,'',false,{globalPrivacyControl:true});
replay(gltf,listing,'',false,{},true);
for(const tail of ['&extra=private-example','&ref=threejsresources','#private-example','#example','-fake'])
 replay(gltf,listing+tail,'',false);
replay('bundle-build-capacity',listing,'',false);
console.log('Three.js Resources: 12 exact-link and privacy checks passed.');
