'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-contact-handoff.js');
const tool=KitPack.find(t=>t.id==='vcard-structured-name-component-readback');
const property=data=>tool.run({format:'property',data});
test('unfold before decoding and keep exactly one of two leading spaces',()=>{
 const {foldedName,splitName}=tool.quickDemos;
 assert.equal(property(foldedName.data.replace('\n','\r\n')+'\r\n'),tool.expected);
 assert.match(property(splitName.data),/^Family: \["Public"," Jr."\]/);
 assert(tool.isFictionalRun(foldedName));
 assert.equal(property('N:Public\\\r\n\t, Jr.;Jane,Jean;;Dr.;PhD'),tool.expected);
});
test('quoted parameter delimiters do not become part of the family name',()=>{
 assert.equal(property('x.n;ALTID="ref:1;2";VALUE=text:林;乐;;;'),tool.run({data:'林;乐;;;'}));
 assert.match(property('N:Last;First;;;'),/Suffix: \[""\]/);
 assert.match(tool.run({data:'N:Literal;A;;;'}),/Family: \["N:Literal"\]/);
});
test('reject unrelated properties, multiple logical lines and unsupported parameters',()=>{
 for(const value of ['FN:Public;Jane;;;',' N:A;B;;;','N:A;B;;;\nTEL:555','N;ALTID="unfinished:Public;Jane;;;','N;ENCODING=B:A;B;;;','N;VALUE=uri:A;B;;;','N;LANGUAGE=en;language=en:A;B;;;','N:A;B;;;\n '])
  assert.throws(()=>property(value));
});
test('SORT-AS does not reorder the value or split on a quoted colon',()=>{
 const plain=property('N:Public;John;Quinlan;Mr.;Esq.');
 for(const attr of ['Public,John','"Public,John"','"Public: J.",John',',John,','"A;B","C:D"'])
  assert.equal(property('N;SORT-AS='+attr+';LANGUAGE=en:Public;John;Quinlan;Mr.;Esq.'),plain);
 assert.throws(()=>property('N;SORT-AS="a,b:Public;John;Quinlan;Mr.;Esq.'),/colon/);
 assert.throws(()=>property('N;SORT-AS="Koura,Osamu":Koura;Osamu;;'),/five name components/);
});

test('vCard group rule uses the card instead of manual values and never echoes member addresses',()=>{
 const t=KitPack.find(x=>x.id==='vcard-kind-member-rule-review');
 const check=card=>t.run({card,kind:'org',count:'2'});
 const {missingKind,foldedGroup}=t.quickDemos;
 assert(t.isFictionalRun(missingKind));
 assert.match(check(missingKind.card),/^Effective KIND: individual\. MEMBER properties: 1\.\nFinding:/);
 const group=foldedGroup.card.replace('KIND:group','x.Kind;X-A="a:b":GROUP').replaceAll('\n','\r\n');
 assert.equal(check(group),'Effective KIND: group. MEMBER properties: 1.\nMEMBER is allowed, not required.\nStandard MEMBER prefixes — mailto: 1; urn:uuid: 0; other or empty: 0.\nCounts are property occurrences, not distinct people or verified addresses.');
 assert.match(check(group.replace('item1.MEMB','item1.X-MEMB')),/properties: 0\.\nMEMBER is allowed/);
 assert.equal(check(''),t.expected);
 for(const bad of [group+'\r\n'+group,group.replace('GROUP',''),group.replace('FN:', 'KIND:org\r\nFN:'),group.replace('4.0','3.0'),group.repeat(1000)])assert.throws(()=>check(bad));
});

test('vCard group migration separates URI prefixes and extensions without disclosing identities',()=>{
 const t=KitPack.find(x=>x.id==='vcard-kind-member-rule-review');
 const {mixedMembers,extensionMembers}=t.quickDemos;
 assert(t.isFictionalRun(mixedMembers)&&t.isFictionalRun(extensionMembers));
 assert.match(t.run(mixedMembers),/Standard MEMBER prefixes — mailto: 1; urn:uuid: 1; other or empty: 0/);
 const x=t.run(extensionMembers);
 assert.match(x,/Effective KIND: individual\. MEMBER properties: 0/);
 assert.match(x,/X-ADDRESSBOOKSERVER-KIND properties: 1 \(group: 1\)/);
 assert.match(x,/X-ADDRESSBOOKSERVER-MEMBER properties: 1\. mailto: 0; urn:uuid: 1/);
 const rows=['g.MEMBER;X-NOTE="urn:uuid:foo":MAILTO:private@example.org','member:mai',' lto:private@example.org','MEMBER:tel:+123','MEMBER:','MEMBER:urn:uuidx:test','item1.X-AddressBookServer-Member:URN:UUID:secret','NOTE:MEMBER:mailto:nobody','X-OTHER-MEMBER:mailto:nobody'];
 const y=t.run({card:extensionMembers.card.replace('END:VCARD',rows.join('\n')+'\nEND:VCARD')});
 assert.match(y,/individual\. MEMBER properties: 5\.\nFinding:/);
 assert.match(y,/Standard MEMBER prefixes — mailto: 2; urn:uuid: 0; other or empty: 3/);
 assert.match(y,/X-ADDRESSBOOKSERVER-MEMBER properties: 2\. mailto: 0; urn:uuid: 2/);
 assert.doesNotMatch(y,/private|example|secret|bcad3471|123|nobody/i);
});
