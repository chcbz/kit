'use strict';
// Run with Node, a Playwright module path and its Chromium binary. Review and
// commit the HTML and versioned PNGs together; the site build needs no browser.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const cards=require('./guide-share-cards.json');
const root=path.resolve(__dirname,'../public');
const site='https://kit.chcbz.net';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const template=`<!doctype html><meta charset="utf-8"><style>
 *{box-sizing:border-box;margin:0}
 body{font-family:"DejaVu Sans",sans-serif;color:#142e30;background:#f7f5eb;padding:62px 74px}
 header,footer{display:flex;align-items:center;justify-content:space-between;font-size:30px}
 header{font-weight:bold}header b{border-radius:10px;padding:8px 21px;background:#123d39;color:white;font-size:36px}
 header span{color:#196554}
 main{height:360px;display:flex;align-items:center}
 h1{font-size:81px;letter-spacing:-3px;line-height:1.07;text-wrap:balance}
 footer{border-top:3px solid #d2dbd0;padding-top:31px;font-size:29px;letter-spacing:-.7px}
 footer b{white-space:nowrap;font-size:25px;color:#196554}
 section{display:flex;gap:9px;align-items:center}
 i{width:19px;height:19px;border-radius:50%;background:#ff955e}
 </style><header><b>Kit</b><section><i></i><span></span></section></header>
 <main><h1></h1></main><footer><p></p><b>kit.chcbz.net</b></footer>`;
(async()=>{
 const browser=await require(process.argv[2]||'playwright').chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await p.route('**/*',r=>r.abort());
  await p.setContent(template);
  fs.mkdirSync(path.join(root,'portal-assets'),{recursive:true});
  for(const [route,copy] of Object.entries(cards)){
   assert.match(route,/^\/(?:[a-z0-9-]+\/)+[a-z0-9-]+\.html$/);
   const file=path.join(root,route);
   const original=fs.readFileSync(file,'utf8');
   const html=original.replace(/<!-- Kit guide share -->[\s\S]*?<!-- End guide share -->\n/,'');
   const head=html.split('</head>')[0];
   assert.ok(head.includes('rel="canonical" href="'+site+route+'"'),route);
   assert.doesNotMatch(head,/property="og:image"|name="twitter:card"/);
   const fits=await p.evaluate(([topic,title,note])=>{
    const el=q=>document.querySelector(q);
    el('span').textContent=topic;
    el('p').textContent=note;
    const h=el('h1');
    h.textContent=title;
    for(let px=81;px>=62;px--){
     h.style.fontSize=px+'px';
     if(h.offsetHeight<=300&&h.scrollWidth<=h.clientWidth)break;
    }
    return h.offsetHeight<=300&&h.scrollWidth<=h.clientWidth&&el('p').offsetHeight<50&&
     el('p').getBoundingClientRect().right+30<el('footer b').getBoundingClientRect().left&&
     el('footer').getBoundingClientRect().bottom<=603;
   },copy);
   assert.ok(fits,route);
   const png=await p.screenshot();
   const hash=crypto.createHash('sha256').update(png).digest('hex').slice(0,12);
   const img='/portal-assets/guide-'+path.basename(route,'.html')+'-'+hash+'.png';
   fs.writeFileSync(path.join(root,img),png);
   const tags=['<!-- Kit guide share -->'];
   const meta=(key,value)=>tags.push('<meta property="og:'+key+'" content="'+esc(value)+'">');
   if(!head.includes('property="og:title"')){
    meta('type','article');meta('site_name','Kit');meta('url',site+route);
    meta('title',copy[0]+': '+copy[1]);meta('description',copy[2]);
   }
   meta('image',site+img);meta('image:type','image/png');meta('image:width','1200');
   meta('image:height','630');meta('image:alt',copy[0]+': '+copy[1]+' '+copy[2]);
   tags.push('<meta name="twitter:card" content="summary_large_image">','<!-- End guide share -->');
   const tag=head.match(/<link rel="canonical"[^>]*>/)[0];
   fs.writeFileSync(file,html.replace(tag,()=>tags.join('\n')+'\n'+tag));
  }
  console.log(Object.keys(cards).length+' guide cards rendered.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
