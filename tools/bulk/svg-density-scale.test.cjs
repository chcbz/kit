const {test}=require('node:test'),a=require('node:assert/strict');
require('./exp-print.js');
const tool=KitPack.find(t=>t.id==='svg-import-scale-review');
const {olderFit,cssFit,pointFit,mixedFit}=tool.quickDemos;
test('recognize three two-axis conventions and keep the legacy export',()=>{
 for(const [trial,rate] of [[olderFit,90],[cssFit,96],[pointFit,72]]){
  a.ok(tool.isFictionalRun(trial));
  a.match(tool.run(trial),new RegExp(rate+' px/in'));
 }
 a.equal(tool.viewportReview(pointFit).hint,'both_fit_72_px_per_in');
 a.match(tool.reviewCsv(olderFit),/both_fit_90_px_per_in/);
 a.equal(tool.viewportReview({...pointFit,previewUnits:'',previewWidth:'33.867',previewHeight:'16.933'}).hint,'both_fit_72_px_per_in');
});
test('a single matching axis is not a shared fit',()=>{
 a.match(tool.run(mixedFit),/No shared fit.*Width: 96 px\/in. Height: 72 px\/in/);
 a.match(tool.reviewCsv(mixedFit),/no_shared_density/);
 a.equal(tool.viewportReview({...mixedFit,svgWidth:'1in'}).message,'');
});
test('neither a broad tolerance nor an exact mismatch implies a single cause',()=>{
 a.match(tool.run({...cssFit,tolerance:'2'}),/Multiple shared fits: 96, 90/);
 a.equal(tool.viewportReview({...pointFit,tolerance:'0'}).hint,'no_shared_density');
 a.equal(tool.viewportReview({...cssFit,tolerance:'0'}).hint,'');
});
