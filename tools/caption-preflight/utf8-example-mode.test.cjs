'use strict';
// Test the converter's actual DOM event handlers without a browser process or a network request.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('switching sample encodings compares the same bytes, revokes old approval and never counts file use',()=>{
 const root=process.env.KIT_TEST_CAPTION_ROOT||path.join(__dirname,'../../public/caption-preflight'), nodes=new Map();
 const element=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',files:[],events:{},focus(){},addEventListener(k,f){this.events[k]=f}});return nodes.get(id)};
 const calls=[],context=vm.createContext({TextDecoder,TextEncoder,Uint8Array,DataView,document:{getElementById:element},location:{search:'?example=windows-1252'},window:{kitUsed:x=>calls.push(x)}});
 for(const f of ['checker.js','utf8/convert.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context);
 const mode=element('source-encoding'),dl=element('download'),review=element('reviewed'),status=element('status');
 assert.match(element('preview-text').textContent,/Café — €5/);
 review.checked=true;review.events.change();assert.equal(dl.disabled,false);
 mode.value='unicode';mode.events.change();assert.match(status.textContent,/Cannot decode as UTF-8/);assert.equal(dl.hidden,true);assert.equal(element('example-handoff').hidden,false);
 mode.value='windows-1252';mode.events.change();assert.match(element('preview-text').textContent,/Café — €5/);assert.equal(review.checked,false);assert.equal(dl.disabled,true);assert.equal(dl.textContent,'Download sample SRT');
 element('own-srt').events.click();assert.equal(mode.value,'unicode');assert.equal(dl.hidden,true);assert.equal(status.textContent,'');assert.equal(element('example-handoff').hidden,true);assert.deepEqual(calls,[]);
});
test('SRT links classify new and older fixed demos separately from tool visits',()=>{
 const root=process.env.KIT_TEST_CAPTION_ROOT||path.join(__dirname,'../../public/caption-preflight');
 const code=fs.readFileSync(path.resolve(root,'../kit-events.js'),'utf8');
 for(const [search,kind] of [['?example=gb18030','example_entry'],['?example=renamed-ass','example_entry'],
  ['?example=late-accent','example_entry'],['','visit'],['?example=gb18030&file=fixture','visit']]){
  const hits=[];
  vm.runInNewContext(code,{URLSearchParams,location:{origin:'https://kit.chcbz.net',pathname:'/caption-preflight/utf8/',search},
   navigator:{},window:{},fetch:(_,opts)=>{hits.push(opts.body.toString());return Promise.resolve();}});
  assert.deepEqual(hits,['tool=srt-utf8&kind='+kind]);
 }
});
