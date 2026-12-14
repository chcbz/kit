'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const tool=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-csv-delivery-handoff.js'),'utf8')+'\nglobalThis.KitPack',{URL}).find(x=>x.id==='csv-record-physical-line-locator');
test('pandas EOF row is not a physical line; locate both record and field',()=>{
 for(const prefix of ['','pandas.errors.ParserError: Error tokenizing data. C error: ']){
  const where=prefix+'EOF inside string starting at row 2';
  assert.throws(()=>tool.run({where,data:tool.eofFixture.replaceAll('\n','\r\n')}),e=>{
   assert.deepEqual({...e.csvSyntaxPosition},{startLine:4,inspectLine:5,detectedLine:6});return true;
  });
  const r=tool.runWithLocalPositions({where,data:tool.eofFixed});
  assert.match(r.text,/No unclosed field.*\nSource records: 4.*Physical lines: 6/);
  assert.equal(r.positions.length,0);assert.equal(r.countOnly,true);
  assert(tool.isFictionalRun({data:tool.eofFixed}));
 }
});
test('EOF starting at zero, no inferred rows, no arbitrary tracebacks',()=>{
 const where='EOF inside string starting at row 0';
 assert.throws(()=>tool.run({where,data:'"open'}),/Quoted field is not closed/);
 for(const msg of ['file.csv: '+where,where+'\nsecret',where+' extra'])assert.throws(()=>tool.run({where:msg,data:tool.eofFixed}),/Use record=/);
});
