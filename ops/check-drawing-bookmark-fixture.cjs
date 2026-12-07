'use strict';
// Generates and reads two synthetic PDFs; --publish also writes the worked-example assets.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {PDFDocument,PDFDict,PDFArray,PDFName,PDFHexString,StandardFonts}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');

const name=PDFName.of;
const sheetByPage=['A-101','E-201','M-301']; // Independent fixture title-block manifest, not OCR.

async function fixture(targetPages){
  const doc=await PDFDocument.create({updateMetadata:false}),c=doc.context;
  const font=await doc.embedFont(StandardFonts.Helvetica);
  const pages=sheetByPage.map(sheet=>{
    const page=doc.addPage([430,310]);
    page.drawText('Fictional drawing set - not for construction',{x:22,y:277,size:12,font});
    page.drawRectangle({x:290,y:25,width:115,height:46,borderWidth:1});
    page.drawText('SHEET '+sheet,{x:300,y:44,size:14,font});
    return page;
  });
  const root=c.obj({Type:'Outlines',Count:sheetByPage.length});
  const rootRef=c.register(root);
  const nodes=sheetByPage.map((id,i)=>c.obj({
    Title:PDFHexString.fromText(id),Parent:rootRef,Dest:[pages[targetPages[i]-1].ref,'Fit']
  }));
  const refs=nodes.map(node=>c.register(node));
  for(let i=0;i<nodes.length;i++){
    if(i>0)nodes[i].set(name('Prev'),refs[i-1]);
    if(i<refs.length-1)nodes[i].set(name('Next'),refs[i+1]);
  }
  root.set(name('First'),refs[0]);
  root.set(name('Last'),refs.at(-1));
  doc.catalog.set(name('Outlines'),rootRef);
  doc.catalog.set(name('PageMode'),name('UseOutlines'));
  return doc.save();
}

async function readFixture(bytes){
  const doc=await PDFDocument.load(bytes,{updateMetadata:false});
  const pageNumbers=new Map(doc.getPages().map(({ref},i)=>[ref.toString(),i+1]));
  const root=doc.catalog.lookup(name('Outlines'),PDFDict);
  const links=[];
  // Freshly generated fixture is known to have exactly three flat local /Fit entries.
  let ref=root.get(name('First'));
  for(let i=0;i<sheetByPage.length;i++){
    const item=doc.context.lookup(ref,PDFDict);
    const sheet=item.lookup(name('Title'),PDFHexString).decodeText();
    const dest=item.lookup(name('Dest'),PDFArray);
    assert.equal(dest.get(1).toString(),'/Fit');
    links.push([sheet,pageNumbers.get(dest.get(0).toString())]);
    ref=item.get(name('Next'));
  }
  assert.equal(ref,undefined);
  return links;
}

(async()=>{
  const publish=process.argv.includes('--publish');
  const output=path.join(__dirname,'../public/collections/print/drawing-bookmark-proof');
  const assets=new Map(), csv=rows=>rows.map(row=>row.join(',')).join('\r\n')+'\r\n';
  for(const [label,targets,expected] of [['shifted',[1,3,3],[['E-201',3,'M-301']]],['control',[1,2,3],[]]]){
    const bytes=await fixture(targets);
    const links=await readFixture(bytes);
    assert.deepEqual(links,sheetByPage.map((sheet,i)=>[sheet,targets[i]]));
    assert.ok(links.every(([,page])=>Number.isInteger(page)&&page>=1&&page<=sheetByPage.length));
    const mismatches=links.flatMap(([sheet,page])=>sheet===sheetByPage[page-1]?[]:[[sheet,page,sheetByPage[page-1]]]);
    assert.deepEqual(mismatches,expected);
    assets.set('fictional-'+label+'.pdf',bytes);
    assets.set(label+'-bookmarks.csv',csv([['bookmark_ordinal','intended_sheet_id','destination_page'],
      ...links.map(([sheet,page],i)=>[i+1,sheet,page])]));
    assets.set(label+'-exceptions.csv',csv([['bookmark_ordinal','destination_page','issue_code'],
      ...links.flatMap(([sheet,page],i)=>sheet!==sheetByPage[page-1]?[[i+1,page,'sheet_id_mismatch']]:[])]));
    console.log(label+': 3/3 valid page destinations; '+mismatches.length+' wrong sheet match(es)'+
      (mismatches.length?' ('+mismatches[0].join(' → ')+')':'')+'.');
  }
  if(publish){
    assets.set('title-block-readback.csv',csv([['physical_page','visible_sheet_id'],...sheetByPage.map((sheet,i)=>[i+1,sheet])]));
    await fs.mkdir(output,{recursive:true});
    await Promise.all([...assets].map(([file,bytes])=>fs.writeFile(path.join(output,file),bytes)));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
