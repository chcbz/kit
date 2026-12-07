'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-print.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const sample=t=>Object.fromEntries(t.fields.map(([id,,value])=>[id,value]));
const epub=tools.get('epub-mimetype-prefix-check'),book=tools.get('epub-distributor-isbn-readback');

test('EPUB check reads byte values and distinguishes encoding, header and truncation',()=>{
 const {prefix}=sample(epub),fixture=Buffer.from(prefix,'hex');
 assert.equal(epub.run({prefix}),epub.expected);
 assert.equal(epub.run({prefix:prefix.toUpperCase().match(/../g).join(' ')}),epub.expected);
 const edit=update=>{const b=Buffer.from(fixture);update(b);return epub.run({prefix:b.toString('hex')});};
 assert.match(edit(b=>b.writeUInt16LE(8,8)),/not STORED/);
 assert.match(edit(b=>b.writeUInt16LE(1,6)),/indicates encryption/);
 assert.match(edit(b=>b.writeUInt16LE(8,6)),/data descriptor is signaled/);
 assert.match(edit(b=>b.writeUInt16LE(4,28)),/declares an extra field/);
 assert.match(edit(b=>b.writeUInt16LE(0,14)),/CRC does not match/);
 assert.match(edit(b=>b[38]=0),/MIME payload is not exactly/);
 assert.match(edit(b=>b[30]=0),/first local ZIP entry is not named/);
 assert.match(epub.run({prefix:prefix.slice(0,-4)}),/not enough bytes to read/);
 assert.throws(()=>epub.run({prefix:prefix+'0'}),/plain|offsets/);
});
test('ISBN handoff normalizes the same ISBN but separates missing, wrong and unusable IDs',()=>{
 const {src}=sample(book),header=src.split('\n')[0];
 assert.equal(book.run({src}),book.expected);
 assert.match(book.run({src:header+'\nE1\t9781234567897\tURN:ISBN:978-1-234-56789-7\t978 1 234 56789 7'}),/Both readbacks match approved: 1/);
 assert.match(book.run({src:header+'\nE1\t9781234567897\turn:uuid:demo\t9781234567890'}),/EPUB value is not a usable ISBN-13; Distributor value is not a usable ISBN-13/);
 assert.throws(()=>book.run({src:src.replace('978-1-234-56789-7','9790000000001')}),/approved value/);
 assert.throws(()=>book.run({src:src.replace('Proof B','Proof A')}),/unique nonblank/);
});
