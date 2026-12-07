const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='parcel-billable-weight');
const base={l:'30',w:'30',h:'25',kg:'4.5',div:'5000',inc:'0.5'};
const run=(changes={})=>tool.run({...base,...changes});
const context=length=>'Packed dimensions: '+length+' × 30 × 25 cm\nActual: 4.5 kg; divisor 5000 cm³/kg.\n';

test('an exact tie on the increment is not rounded up',()=>{
 assert.equal(run(),context('30')+'Dimensional: 4.5 kg\nBilling basis: both weights (equal); increment 0.5 kg.\nChargeable estimate: 4.5 kg');
});

test('a rounded display does not hide a crossed billing boundary',()=>{
 assert.equal(run({l:'30.000001'}),context('30.000001')+'Dimensional: 4.5 kg (display rounded; exact value used)\nBilling basis: dimensional weight; increment 0.5 kg.\nThe exact dimensional weight is above the displayed 4.5 kg boundary.\nChargeable estimate: 5 kg');
 assert.equal(run({l:'29.999999'}),context('29.999999')+'Dimensional: 4.5 kg (display rounded; exact value used)\nBilling basis: actual weight; increment 0.5 kg.\nChargeable estimate: 4.5 kg');
});

test('a greater actual weight controls the estimate',()=>{
 assert.match(run({l:'30.000001',kg:'4.51'}),/actual weight; increment 0\.5 kg\.\nChargeable estimate: 5 kg$/);
 assert.doesNotMatch(run({l:'30.000001',kg:'4.51'}),/above the displayed/);
});

test('exact decimal increments and input limits are preserved',()=>{
 assert.equal(run({l:'10',w:'10',h:'10',kg:'0.28',inc:'0.01'}).split('\n').at(-1),'Chargeable estimate: 0.28 kg');
 assert.throws(()=>run({inc:'0'}),/Increment must be positive/);
 assert.throws(()=>run({l:'30.0000001'}),/Length supports up to six decimals/);
});
