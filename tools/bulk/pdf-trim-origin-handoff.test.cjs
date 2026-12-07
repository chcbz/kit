'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const receipt=require('../../outreach/pikepdf-trim-origin-show-and-tell-768-20261205.json');
require('./free-pdf-trim-origin-handoff.js');
const [tool]=globalThis.KitPack, csv=(inventory,baseline='1')=>tool.reviewCsv({inventory,baseline});
const columns='physical_page,issue,shift_x_pt,shift_y_pt\r\n';
const edit=(index,transform)=>{
  const lines=tool.fixture.split('\n'), cells=lines[index].split('\t');
  transform(cells);lines[index]=cells.join('\t');return lines.join('\n');
};
test('sample matches the independently read-back public reproduction',()=>{
  assert.deepEqual(tool.fixture.split('\n').slice(1),receipt.reproduction.cases.map(x=>[x.page,0,1,x.media_box.join(' '),x.trim_box.join(' ')].join('\t')));
  assert.equal(csv(tool.fixture),columns+'3,origin_shift,-2,0\r\n');
  assert.equal(csv(tool.repairedFixture),columns);
  assert.equal(csv(tool.fixture,'3'),columns+'1,origin_shift,2,0\r\n2,origin_shift,2,0\r\n');
  assert.ok(tool.isFictionalRun({inventory:'\uFEFF'+tool.repairedFixture.replaceAll('\n','\r\n')+'\r\n'}));
});
test('only locatable comparable equal-size boxes may produce a shift',()=>{
  for(const [change,expected] of [
    [x=>x[1]='90','rotation_differs'],
    [x=>x[1]='-','unknown_rotation'],
    [x=>x[2]='2','unknown_user_unit'],
    [x=>x[4]='-','unavailable_box'],
    [x=>x[4]='99 218 714 992','invalid_box'],
    [x=>x[4]='120 218 713 992','trim_size_differs'],
  ])assert.equal(csv(edit(3,change)),columns+'3,'+expected+',,\r\n');
  assert.throws(()=>csv(edit(1,x=>x[4]='-')),/Reference page 1/);
});
test('micro-point change is not rounded to zero',()=>{
  assert.equal(csv(edit(3,x=>x[4]='118.000001 218 712.000001 992')),columns+'3,origin_shift,-0.000001,0\r\n');
});
test('skipped physical page or incorrect reference cannot produce a handoff',()=>{
  assert.throws(()=>csv(edit(2,x=>x[0]='3')),/physical page 2/);
  assert.throws(()=>csv(tool.fixture,'4'),/reference page/);
});
