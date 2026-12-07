'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-config-handoff');
const t=KitPack.find(x=>x.id==='toml-inline-table-version-layout-review');
const header='physical_line,issue\r\n',csv=source=>t.reviewCsv({source});
test('released examples cover table-level newline and comma without blaming array layout',()=>{
 const [risk,control]=t.layoutExamples;
 assert.equal(t.run({source:risk}),t.expected);
 assert.equal(csv(risk),header+'1,table_level_newline\r\n6,table_trailing_comma\r\n');
 assert.equal(csv(control),header);
 assert.equal(t.isFictionalRun({source:'\uFEFF'+risk.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('nested inline tables are independent even inside multiline arrays',()=>{
 assert.equal(csv('{ vals = [\n {\n a = "value", # not array tail\n },\n], x = 2 }'),
  header+'2,table_level_newline\r\n3,table_trailing_comma\r\n');
 assert.equal(csv('{ t = { x = 1, }, }'),header+'1,table_trailing_comma\r\n1,table_trailing_comma\r\n');
});
test('delimiters in quotes, multiline string values and comment bodies do not count',()=>{
 assert.equal(csv('{ "quoted.}" = "a \\"quote" , text = """row\n} # ,""" , lit = \'{,}\' } # ,'),
  header);
 assert.equal(csv('{ a = 1, # fake }\n }'),header+'1,table_trailing_comma\r\n1,table_level_newline\r\n');
 assert.equal(csv("{ a = '''first\nsecond''''', b = [1,2,] }"),header);
 assert.equal(csv('{ a = """one\\\n   two""" }'),header);
});
test('rejects multiple values and malformed structural boundaries before reporting',()=>{
 for(const source of ['', 'sample={a=1}', '{ a = [{ x = 1 }]','{ a = ] }','{ a = "bad\nline" }','{ a = 1 } {...}','{ a=1\r}'])
  assert.throws(()=>csv(source));
 assert.throws(()=>csv('{ a='+'['.repeat(48)+'1'+']'.repeat(48)+'}'),/48/);
});
test('the report omits private data and CSV does not truncate',()=>{
 const value='{ a = ['+Array.from({length:95},()=>'{ private = "do not expose", }').join(',')+'] }';
 assert.match(t.run({source:value}),/First 80 shown/);
 assert.doesNotMatch(t.run({source:value}),/do not expose/);
 assert.equal(csv(value).split('\r\n').length,97);
});
