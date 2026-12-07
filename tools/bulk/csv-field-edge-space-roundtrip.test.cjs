'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-field-edge-space-roundtrip-review');
const demo=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const codes=input=>tool.reviewCsv({...demo,...input}).trimEnd().split('\r\n').slice(1).map(row=>row.split(',').at(-1));
test('equivalent quoting and reordered data preserve exact cell values in control',()=>{
 a.equal(tool.run(demo),tool.expected);
 a.deepEqual(codes(demo),['edge_removed','edge_removed','whitespace_only_cleared']);
 a.deepEqual(codes(tool.quickDemos.fixed),[]);
 a.equal(tool.isFictionalRun({...demo,after:'\ufeff'+demo.after.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('mixed tabs and spaces, additions, NBSP and actual multiline text',()=>{
 const before='row_key;reference\na;" \tVALUE "\nb;plain\nc;\u00a0NBSP\nd;"start \n"\ne;secret';
 const after='row_key;reference\na;"\tVALUE"\nb;" plain"\nc;NBSP\nd;"start \n "\ne;else';
 const input={...demo,before,after,delimiter:'semicolon'};
 a.deepEqual(codes(input),['edge_removed','edge_changed','other_value_changed','edge_changed','other_value_changed']);
 a.doesNotMatch(tool.run(input)+tool.reviewCsv(input),/VALUE|plain|NBSP|secret/);
});
test('duplicate keys cannot produce a trim finding and invalid text rejects',()=>{
 a.deepEqual(codes({before:'row_key,reference\na,x \na, x',after:'row_key,reference\na,x'}),Array(3).fill('ambiguous_key'));
 a.throws(()=>tool.run({...demo,after:'row_key,reference\na,"unclosed'}),/not closed/);
});
