'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

test('ZIP report navigation requires a trusted submission with a visible completed result', () => {
  const calls = [];
  const form = {}, run = {disabled:false}, output = {value:'Findings: 0.'};
  const report = {
    hidden:false,
    setAttribute:(key,value)=>calls.push([key,value]),
    focus:opts=>calls.push(['focus',opts.preventScroll]),
    scrollIntoView:opts=>calls.push(['scroll',opts.block]),
  };
  const elements = {'#tool-form':form,'#tool-run':run,'#tool-result':report,'#tool-output':output};
  let submit;
  require('./free-zip-handoff.js');
  const tool=globalThis.KitPack.find(t=>t.id==='zip-delivery-case-collision-review');
  const main = {dataset:{kitId:tool.id},querySelector:id=>elements[id],addEventListener:(name,fn)=>{assert.equal(name,'submit');submit=fn;}};
  let panel,refresh;
  output.after=node=>{panel=node;};
  const document = {querySelector:()=>main,createElement:()=>({
    style:{},children:[],listeners:{},
    get options(){return this.children;},
    insertBefore(child,sibling){this.children.splice(this.children.indexOf(sibling),0,child);},
    append(...nodes){this.children.push(...nodes);},
    setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn;},replaceChildren(){this.children=[];},
    add(option){this.children.push(option);}
  })};
  class MutationObserver {
    constructor(fn){refresh=fn;}
    observe(node,opts){assert.equal(node,report);assert.equal(opts.attributeFilter[0],'hidden');}
  }
  class Option {constructor(label){this.label=label;}}
  vm.runInNewContext(fs.readFileSync(require.resolve('./zip-delivery-result-focus.js'),'utf8'),{
    document,MutationObserver,Option,KitPack:[tool]
  });
  assert.equal(panel.hidden,true);
  const select=panel.children.find(el=>el.id==='zip-finding-row');
  function inspect(entries,target='',expectedPaths=''){
    const input={entries,target,expectedPaths};
    for(const [key,value] of Object.entries(input))elements['#f-'+key]={value};
    output.value=tool.run(input);
    refresh();
    assert.equal(panel.hidden,false);
    assert.equal(panel.open,false);
    assert.equal(select.children.length,0);
    panel.open=true;
    select.selectedIndex=-1;
    panel.listeners.toggle();
    return select.children.map(o=>o.label);
  }
  assert.deepEqual(inspect('other.txt\nfile.txt','file.txt'),['#1 · archive 2 vs destination 1']);
  // Two risks on a single coordinate must keep their separate CSV positions.
  assert.deepEqual(inspect('dir/NUL.a?\ncase.txt\nCase.txt','a\nb\nname?','other\nmissing'),[
    '#1 · archive 1 · part 2','#2 · archive 1 · part 2','#3 · archive 3 vs archive 2',
    '#4 · destination 3 · part 1','#5 · expected 1','#6 · expected 2'
  ]);
  const type=panel.children.find(el=>el.id==='zip-finding-type');
  assert.equal(type.children[0].label,'All types (6)');
  assert.equal(type.children.length,5);
  assert.doesNotMatch(type.children.map(o=>o.label).join(' '),/NUL|case.txt|missing/);
  type.selectedIndex=2;type.listeners.change();
  assert.deepEqual(select.children.map(o=>o.label),['#2 · archive 1 · part 2','#4 · destination 3 · part 1']);
  type.selectedIndex=4;type.listeners.change();
  assert.deepEqual(select.children.map(o=>o.label),['#5 · expected 1','#6 · expected 2']);
  report.hidden=true;
  refresh();
  assert.equal(panel.hidden,true);
  assert.equal(select.children.length,0);
  report.hidden=false;
  assert.deepEqual(calls.splice(0),[['aria-label','ZIP filename findings']]);
  submit({target:{},isTrusted:true});
  submit({target:form,isTrusted:false});
  report.hidden = true;
  submit({target:form,isTrusted:true});
  report.hidden = false;
  run.disabled = true;
  submit({target:form,isTrusted:true});
  run.disabled = false;
  output.value = '';
  submit({target:form,isTrusted:true});
  assert.deepEqual(calls,[]);
  output.value = 'Findings: 1.';
  submit({target:form,isTrusted:true});
  assert.equal(report.tabIndex,-1);
  assert.deepEqual(calls,[['focus',true],['scroll','start']]);
});
