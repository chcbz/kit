'use strict';
const assert=require('node:assert/strict');
require('../tools/bulk/media.js');
const crop=globalThis.KitPack.find(t=>t.id==='center-crop-window');
const run=(w,h,x,y)=>crop.run({source:w+'x'+h,ratio:x+':'+y});
assert.equal(run(1920,1080,1,1),crop.expected);
assert.match(run(1920,1080,9,16),/x=658, y=4, width=603, height=1072\n2x2 grid, same ratio: x=662, y=12, width=594, height=1056/);
assert.equal(run(100000,100000,99999,99999),'x=0, y=0, width=100000, height=100000');
let total=0;
function nearest(room){
 let best=0;
 for(let i=2;i<=room;i+=2)if(Math.abs(room-2*i)<Math.abs(room-2*best))best=i;
 return best;
}
for(let w=1;w<=22;w++)for(let h=1;h<=22;h++)for(let x=1;x<=6;x++)for(let y=1;y<=6;y++){
 total++;
 const fits=[];
 for(let a=1;a<=w;a++)for(let b=1;b<=h;b++)if(a*y===b*x)fits.push([a,b]);
 if(!fits.length){assert.throws(()=>run(w,h,x,y),/cannot fit/);continue;}
 const [u,v]=fits.at(-1);
 const [first,second]=run(w,h,x,y).split('\n');
 assert.equal(first,'x='+Math.floor((w-u)/2)+', y='+Math.floor((h-v)/2)+', width='+u+', height='+v);
 const aligned=fits.filter(([a,b])=>a%2===0&&b%2===0).at(-1);
 if(!aligned){assert.match(second,/No exact-ratio/);continue;}
 const [a,b]=aligned;
 assert.equal((second||first).replace('2x2 grid, same ratio: ',''),'x='+nearest(w-a)+', y='+nearest(h-b)+', width='+a+', height='+b);
}
console.log(total,'small frame/ratio combinations checked against exhaustive rectangles.');
