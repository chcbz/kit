'use strict';
// Exercise the deployed scripts with the deployed form defaults, without analytics or a persistent browser.
const a=require('node:assert/strict'), vm=require('node:vm');
const host='https://kit.chcbz.net';
const fetchText=async path=>{
  const r=await fetch(host+path,{headers:{DNT:'1'},signal:AbortSignal.timeout(10000)});
  a.equal(r.status,200,path);
  return r.text();
};
class Element{
  constructor(defaultValue=''){this.defaultValue=defaultValue;this.value=defaultValue;this.textContent='';this.children=[];this.hidden=false;}
  get valueAsNumber(){return this.value===''?NaN:Number(this.value);}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this.value='';}
  click(){this.onclick?.();}
}
async function main(){
  const base='/caption-preflight/';
  const [html,guide,invite,rss]=await Promise.all([base,base+'checklist-sample.html','/invitations/','/invitations/field-notes.rss'].map(fetchText));
  a.match(invite,/href="\/caption-preflight\/checklist-sample\.html#lines-per-cue"/);
  const feedItem=rss.split('<item>').find(item=>item.includes('<link>'+host+base+'checklist-sample.html#lines-per-cue</link>'));
  a.ok(feedItem,'feed includes the written-lines exercise link');
  a.match(feedItem.split('</item>')[0],/<description>[^<]*three-line cue/);
  for(const example of ['line-count','line-count-recheck'])a.ok(guide.includes('?example='+example+'#results'));
  const url=name=>html.match(new RegExp('<script src="('+name+'\\.js\\?[^"]+)"'))[1];
  const [engine,ui]=await Promise.all([fetchText(base+url('checker')),fetchText(base+url('ui'))]);
  function open(query=''){
    const nodes=new Map(), counts=[];
    for(const [,id,value] of html.matchAll(/<input id="([^"]+)" type="number"[^>]+value="(\d+)"/g))
      nodes.set(id,new Element(value));
    const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
    const context=vm.createContext({
      document:{getElementById:get,createElement:()=>new Element(),createDocumentFragment:()=>new Element()},
      window:{kitUsed:name=>counts.push(name)},location:{search:query},URLSearchParams,TextEncoder,TextDecoder,
      Option:class{constructor(text,value){this.text=text;this.value=value;}}
    });
    vm.runInContext(engine,context);vm.runInContext(ui,context);
    return {get,counts};
  }
  const initial=open();
  a.equal(initial.get('max-lines').valueAsNumber,0);
  const before=open('?example=line-count');
  a.match(before.get('summary').textContent,/1 findings.*max. 2 lines\/cue/);
  a.equal(before.get('rows').children[0].children[0].children[2].textContent,'Too many lines');
  a.deepEqual(before.counts,[]);
  before.get('max-lines').value='21';
  before.get('max-lines').oninput();
  a.equal(before.get('results').hidden,true);
  a.match(before.get('error').textContent,/lines per cue/);
  before.get('reset-limits').click();
  a.match(before.get('summary').textContent,/0 findings.*lines-per-cue check off/);
  a.deepEqual(before.counts,[]);
  const after=open('?example=line-count-recheck');
  a.match(after.get('summary').textContent,/0 findings.*max. 2 lines\/cue/);
  a.deepEqual(after.counts,[]);
  console.log('Production scripts: invite and RSS links, three-line finding, invalid threshold, restored defaults and clean recheck; no telemetry.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
