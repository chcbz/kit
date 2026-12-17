'use strict';
// Only generated examples: no user XML, network, or schema downloads.
const {mkdtempSync, writeFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
require('../tools/bulk/free-xml-schema-handoff.js');
const checker = id => globalThis.KitPack.find(tool => tool.id === id).run;
const count = checker('xsd-particle-occurrence-count-review');
const nilCheck = checker('xsd-xsi-nil-nillable-review');
const cases = [
  ['missing', ''],
  ['empty', '<sku/>'],
  ['text', '<sku>A</sku>'],
  ['nil', '<sku xsi:nil="true"/>'],
  ['nil with space', '<sku xsi:nil="true"> </sku>'],
  ['nil with text', '<sku xsi:nil="1">A</sku>'],
  ['explicit false', '<sku xsi:nil="false">A</sku>'],
  ['twice', '<sku>A</sku><sku>B</sku>']
];
const cwd = mkdtempSync(join(tmpdir(), 'kit-orders-'));
let tested = 0;
try {
  console.log('min max nillable | '+cases.map(([label]) => label).join(' | '));
  for (const min of ['', '0']) for (const max of ['', 'unbounded']) for (const nillable of ['false','true']) {
    const attrs = (min ? ' minOccurs="0"' : '') + (max ? ' maxOccurs="unbounded"' : '');
    const schema = `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:element name="order"><xs:complexType><xs:sequence>
    <xs:element name="sku" type="xs:string" nillable="${nillable}"${attrs}/>
  </xs:sequence></xs:complexType></xs:element>
</xs:schema>`;
    writeFileSync(join(cwd,'order.xsd'),schema);
    const results = [];
    for (const [label, child] of cases) {
      const xml = `<order xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${child}</order>`;
      writeFileSync(join(cwd,'order.xml'),xml);
      const run = spawnSync('xmllint',['--nonet','--noout','--schema','order.xsd','order.xml'],
        {cwd,encoding:'utf8',timeout:5000});
      if (run.error) throw run.error;
      // Exit 3 is a validation failure. A broken schema or unreadable input is not a result.
      assert.ok(run.status === 0 || run.status === 3, run.stderr);
      // These shortcuts describe the eight literals above, not an XML parser.
      const seen = String(child.split('<sku').length - 1);
      const nil = child.match(/xsi:nil="([^"]+)"/)?.[1] || 'absent';
      const content = child.includes('</sku>') ? 'yes' : 'no';
      const fits = count({min,max,seen}).endsWith('Within bounds.');
      const allowed = !nilCheck({nillable,nil,content,fixed:'no'}).includes('Finding:');
      assert.equal(fits && allowed, run.status === 0, [label,schema,xml,run.stderr].join('\n'));
      results.push(run.status === 0 ? 'pass' : 'fail');
      tested++;
    }
    console.log([min || '1',max || '1',nillable].join(' ')+' | '+results.join(' | '));
  }
  console.log(tested+' generated documents agreed with xmllint.');
} finally {
  rmSync(cwd,{recursive:true,force:true});
}
