'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

test('ZIP report navigation requires a trusted submission with a visible completed result', () => {
  const calls = [];
  const form = {}, run = {disabled:false}, output = {value:'Findings: 1.'};
  const report = {
    hidden:false,
    setAttribute:(key,value)=>calls.push([key,value]),
    focus:opts=>calls.push(['focus',opts.preventScroll]),
    scrollIntoView:opts=>calls.push(['scroll',opts.block]),
  };
  const elements = {'#tool-form':form,'#tool-run':run,'#tool-result':report,'#tool-output':output};
  let submit;
  const main = {querySelector:id=>elements[id],addEventListener:(name,fn)=>{assert.equal(name,'submit');submit=fn;}};
  let panel,refresh;
  output.after=node=>{panel=node;};
  const document = {querySelector:()=>main,createElement:()=>({
    style:{},children:[],append(...nodes){this.children.push(...nodes);},
    setAttribute(){},addEventListener(){},replaceChildren(){this.children=[];},
    add(option){this.children.push(option);}
  })};
  class MutationObserver {
    constructor(fn){refresh=fn;}
    observe(node,opts){assert.equal(node,report);assert.equal(opts.attributeFilter[0],'hidden');}
  }
  class Option {constructor(label){this.label=label;}}
  vm.runInNewContext(fs.readFileSync(require.resolve('./zip-delivery-result-focus.js'),'utf8'),{
    document,MutationObserver,Option
  });
  assert.equal(panel.hidden,true);
  output.value='archive line 2 vs destination line 1: conflict.';
  refresh();
  assert.equal(panel.hidden,false);
  assert.equal(panel.open,false);
  assert.equal(panel.children[1].children[0].label,'archive 2 vs destination 1');
  output.value='archive line 1 path part 2: reserved device.\narchive line 1 path part 2: character.\nexpected line 2: missing.\ndestination line 3 path part 1: character.\narchive line 3 vs archive line 2: alias.';
  refresh();
  assert.deepEqual(panel.children[1].children.map(o=>o.label),[
    'archive 1 · part 2','expected 2','destination 3 · part 1','archive 3 vs archive 2'
  ]);
  report.hidden=true;
  refresh();
  assert.equal(panel.hidden,true);
  assert.equal(panel.children[1].children.length,0);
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
