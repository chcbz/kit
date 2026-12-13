'use strict';
// node tools/print-size-check/build-frame-card.cjs PLAYWRIGHT CHROMIUM OUTPUT.png [portrait]
const {chromium}=require(process.argv[2]);
(async()=>{
const b=await chromium.launch({executablePath:process.argv[3]});
try{
const p=await b.newPage({viewport:{width:1200,height:630},javaScriptEnabled:false});
const portrait=process.argv[5]==='portrait';
const landscape='<svg width="360" height="360" viewBox="0 0 360 360" xmlns="http://www.w3.org/2000/svg"><rect width="360" height="360" fill="#f3ca86"/><circle cx="105" cy="100" r="50" fill="#d95730"/><path d="M0 204L112 148 188 193 340 65 360 77V360H0" fill="#bf6342"/><path d="M0 154Q120 242 360 175V360H0" fill="#477b70"/><path d="M0 254Q198 320 360 196V360H0" fill="#143f3c"/><path d="M0 305Q170 253 360 317V360H0" fill="#83aa92"/></svg>';
const art=portrait?landscape.replace('width="360"','width="270"').replace('0 0 360 360','45 0 270 360'):landscape;
const [shape,pixels,fill,trim,fit,border]=portrait?
 ['3:4 photo.','3,600 × 4,800',450,'Trim 150 px top and bottom',480,'0.25 in on each side']:
 ['Square art.','3,000 × 3,000',300,'Crop 10% on each side',375,'1 in above and below'];
await p.setContent(`<style>
*{box-sizing:border-box}body{background:#fbf6ed;color:#163d38;margin:0;font:24px "DejaVu Sans",sans-serif}
main{display:flex;align-items:center;justify-content:space-between;height:630px;padding:44px 56px}
h1{font-size:65px;line-height:1.06;letter-spacing:-3px;margin:34px 0}
p{line-height:1.45;margin:0}b{font-size:20px;color:#994226;letter-spacing:2px}
figure{margin:0;text-align:center}strong{display:block;font-size:31px;margin-bottom:20px}
.frame{background:white;outline:3px solid #163d38;width:288px;height:360px;display:grid;place-items:center;overflow:hidden}
svg{display:block;flex-shrink:0}.fill svg{margin-left:-36px;justify-self:start}.fit svg{width:288px;height:288px}
figcaption{margin-top:22px;font-weight:bold;font-size:22px}small{display:block;font-size:20px;margin-top:7px;font-weight:normal}
${portrait?'.fill svg{width:288px;height:384px;margin:0;align-self:center}.fill{grid-template-rows:360px}.fit svg{width:270px;height:360px}':''}
</style><main><div><b>KIT / PRINT SIZE CHECK</b><h1>${shape}<br>8 × 10 in<br>frame.</h1><p>One ${pixels} px file.<br>Two ways to print it.</p></div>
<figure><strong>Fill</strong><div class="frame fill">${art}</div><figcaption>${fill} PPI<small>${trim}</small></figcaption></figure>
<figure><strong>Fit</strong><div class="frame fit">${art}</div><figcaption>${fit} PPI<small>${border}</small></figcaption></figure></main>`);
await p.screenshot({path:process.argv[4]});
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
