'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const live=process.argv.includes('--live');
const {execFileSync}=require('node:child_process');
const site='https://kit.chcbz.net';
const pages=[
 ['redirect-desk/sample-review.html','?via=kit-migration-inventory#review-scope',/Shopify Redirect Map Review/,/free; the optional US\$19.*one prepared map/],
 ['print-size-check/collection-guide-sample.html','#worksheet-brief',/Digital Wall Art Print Size Guide/,/50 artworks locally for free; the optional US\$15.*up to 10/],
 ['caption-preflight/checklist-sample.html','?via=kit-caption-results#checklist-pilot',/English SRT Delivery Checklist/,/free sample.*optional US\$19.*one English SRT brief/],
];
function get(path){
 if(!live)return fs.readFileSync('public/'+path);
 return execFileSync('curl',['-fsS','--max-time','12',site+'/'+path],{maxBuffer:1000000});
}
function headFields(html){
 const head=html.toString().split(/<\/head>/i)[0];
 const tags=[...head.matchAll(/<(?:meta|link)\b([^>]+)>/gi)].map(([,content])=>
  Object.fromEntries([...content.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map(([,key,value])=>[key,value])));
 const one=(key,kind,value)=>{
  const found=tags.filter(t=>t[kind]===key);
  assert.equal(found.length,1,key+' must be set once');
  return found[0][value];
 };
 const titles=[...head.matchAll(/<title>([^<]+)<\/title>/gi)];
 assert.equal(titles.length,1);
 const meta=name=>one(name,'name','content');
 const og=key=>one('og:'+key,'property','content');
 return {url:one('canonical','rel','href'),title:titles[0][1],desc:meta('description'),siteName:og('site_name'),
  ogUrl:og('url'),ogTitle:og('title'),ogDesc:og('description'),image:og('image'),alt:og('image:alt'),
  imageType:og('image:type'),width:og('image:width'),height:og('image:height'),
  type:og('type'),card:meta('twitter:card')};
}
const imgPath='portal-assets/share-card.png';
const img=get(imgPath);
assert.equal(img.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.equal(img.subarray(12,16).toString(),'IHDR');
for(const [path,variant,title,desc] of pages){
 const f=headFields(get(path));
 assert.equal(f.url,site+'/'+path);
 assert.equal(f.ogUrl,f.url);
 assert.match(f.title,title);
 assert.match(f.desc,desc);
 assert.equal(f.ogTitle,f.title);
 assert.equal(f.ogDesc,f.desc);
 assert.equal(f.siteName,'Kit / CHCBZ');
 assert.equal(f.image,site+'/'+imgPath);
 assert.equal(f.imageType,'image/png');
 assert.equal(f.width,String(img.readUInt32BE(16)));
 assert.equal(f.height,String(img.readUInt32BE(20)));
 assert.match(f.alt,/Kit/);
 assert.equal(f.type,'article');
 assert.equal(f.card,'summary_large_image');
 if(live)assert.deepEqual(headFields(get(path+variant)),f,'tracking link cannot change share properties');
}
console.log(`${live?'Live':'Local'}: three distinct sample titles, their precise offer scope, canonical share URLs and shared PNG verified.`);
