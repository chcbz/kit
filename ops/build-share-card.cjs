'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.argv[2]||'playwright');
const project=path.resolve(__dirname,'..');
const output=path.join(process.env.KIT_PORTAL_OUT||path.join(project,'public'),'portal-assets/share-card.png');

async function main(){
  const browser=await chromium.launch();
  try{
    const tab=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
    await tab.route('http**',r=>r.abort());
    await tab.goto(pathToFileURL(path.join(project,'portal/share-card.svg')).href);
    await tab.evaluate(()=>document.fonts.ready.then(()=>true));
    fs.mkdirSync(path.dirname(output),{recursive:true});
    const temp=output+'.new';
    await tab.screenshot({path:temp,type:'png'});
    fs.renameSync(temp,output);
    console.log('Rendered Kit 1200 × 630 sharing image.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
