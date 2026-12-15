(()=>{
'use strict';
const id='catalog-product-gallery-readback';
const examples={
  swapPlan:JSON.stringify([{sku:'blue',featured:'blue.jpg',gallery:[]},{sku:'red',featured:'red.jpg',gallery:[]}]),
  swapResult:JSON.stringify([{sku:'red',featured:'blue.jpg',gallery:[]},{sku:'blue',featured:'red.jpg',gallery:[]}]),
  sharedCover:JSON.stringify([{sku:'red',featured:'blue.jpg',gallery:[]},{sku:'blue',featured:'blue.jpg',gallery:[]}]),
  approved:JSON.stringify([{sku:'001',featured:'3.jpg',gallery:[]},{sku:'002',featured:'front.jpg',gallery:['left.jpg','back.jpg']}],null,2),
  observed:JSON.stringify([{sku:'001',featured:'3.jpg',gallery:['2.jpg']},{sku:'002',featured:'left.jpg',gallery:['left.jpg']}],null,2),
  control:JSON.stringify([{sku:'001',featured:'3.jpg',gallery:[]},{sku:'002',featured:'front.jpg',gallery:['back.jpg','left.jpg']}],null,2),
  'clone-approved':'[{"sku":"lamp-copy-2026","featured":"target/front.jpg","gallery":["target/side.jpg","target/detail.jpg"]}]',
  'clone-observed':'[{"sku":"lamp-copy-2026","featured":"target/front.jpg","gallery":[]}]'
};
const sheetHeader='sku\trole\timage_ref';
const sheets=Object.fromEntries(Object.entries(examples).map(([name,snapshot])=>[name,[sheetHeader,...JSON.parse(snapshot).flatMap(o=>[
  ...(o.featured!==null?[[o.sku,'featured',o.featured].join('\t')]:[]),
  ...o.gallery.map(v=>[o.sku,'gallery',v].join('\t')),
  ...(o.featured===null&&!o.gallery.length?[[o.sku,'none',''].join('\t')]:[])
])].join('\n')]));
const atom=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(v);
const own=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
function readJson(raw,side){
  const s=String(raw??'').replace(/^\uFEFF/,'');
  if(s.length>160000)throw Error(side+': limit to 160,000 characters.');
  let rows;
  try{rows=JSON.parse(s);}catch{throw Error(side+': use a UTF-8 JSON array.');}
  if(!Array.isArray(rows)||rows.length>600)throw Error(side+': use a JSON array of up to 600 products.');
  if(side==='Approved'&&!rows.length)throw Error('Approved: include at least one product.');
  return rows.map((o,i)=>{
    if(!o||Array.isArray(o)||typeof o!=='object'||Object.keys(o).length!==3||
       !own(o,'sku')||!own(o,'featured')||!own(o,'gallery')||!atom(o.sku,160)||
       (o.featured!==null&&!atom(o.featured,512))||!Array.isArray(o.gallery)||o.gallery.length>60||!o.gallery.every(v=>atom(v,512)))
      throw Error(side+' row '+(i+1)+': require sku, featured (exact image reference or null) and gallery (array of up to 60 exact image references).');
    return {sku:o.sku,featured:o.featured,gallery:o.gallery,position:i+1};
  });
}
function readSheet(raw,side){
  const s=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
  if(s.length>160000)throw Error(side+': limit to 160,000 characters.');
  const rows=s.split('\n');
  if(rows.shift()!==sheetHeader)throw Error(side+': use a JSON array or the exact TSV header sku, role, image_ref.');
  const products=new Map();
  for(const [i,text] of rows.entries()){
    if(!text)continue;
    const line=i+2,cells=text.split('\t'),[sku,role,ref]=cells;
    if(cells.length!==3||!atom(sku,160)||!['featured','gallery','none'].includes(role)||(role==='none'?ref!=='':!atom(ref,512)))
      throw Error(side+' line '+line+': use exact SKU, featured/gallery with one image reference, or none with an empty reference.');
    if(!products.has(sku))products.set(sku,{sku,featured:null,gallery:[],position:line,empty:false,featuredLine:null,galleryLines:[]});
    const entry=products.get(sku);
    if(entry.empty||(role==='none'&&(entry.featured!==null||entry.gallery.length))||(role==='featured'&&entry.featured!==null))
      throw Error(side+' line '+line+': conflict with an earlier featured or none row for this SKU.');
    if(role==='none')entry.empty=true;
    else if(role==='featured'){entry.featured=ref;entry.featuredLine=line;}
    else{entry.gallery.push(ref);entry.galleryLines.push(line);}
    if(products.size>600||entry.gallery.length>60)throw Error(side+' line '+line+': at most 600 SKUs and 60 gallery references per SKU.');
  }
  if(side==='Approved'&&!products.size)throw Error('Approved: include at least one product.');
  return [...products.values()];
}
const read=(raw,side)=>/^[\uFEFF\s]*[\[{]/.test(String(raw??''))?readJson(raw,side):readSheet(raw,side);
const signature=rows=>JSON.stringify(rows.map(r=>JSON.stringify([r.sku,r.featured,[...r.gallery].sort()])).sort());
const fictional=new Set(Object.entries(examples).map(([k,v])=>signature(read(v,k==='approved'?'Approved':'Observed'))));
function group(rows){
  const bySku=new Map();
  for(const row of rows){if(!bySku.has(row.sku))bySku.set(row.sku,[]);bySku.get(row.sku).push(row);}
  return bySku;
}
const codes={
  missing_product_capture:'destination product row unverified',
  duplicate_product_capture:'duplicate product row; no comparison',
  repeated_gallery_reference:'repeated gallery reference; no comparison',
  featured_differs:'featured image reference differs',
  missing_gallery_reference:'approved gallery reference absent',
  unexpected_gallery_reference:'extra gallery reference in readback'
};
function check({approved,observed}){
  const a=group(read(approved,'Approved')),b=group(read(observed,'Observed')),findings=[];
  let matched=0,comparable=0;
  // Require unique ownership on both sides, including out-of-scope rows.
  function owners(groups){
    const refs=new Map();
    for(const rows of groups.values())for(const item of rows){
      if(item.featured!==null)refs.set(item.featured,refs.has(item.featured)?null:item);
    }
    return refs;
  }
  const planned=owners(a),observedRefs=owners(b),changed=new Map(),swaps=[];
  for(const [sku,plan] of a){
    const capture=b.get(sku)??[],add=(code,p=null,q=null,slot=null,lines=[])=>findings.push([p?.position??'',q?.position??'',slot??'',code,lines]);
    const [p]=plan,[q]=capture;
    if(plan.length>1||capture.length>1){
      for(const item of plan)add('duplicate_product_capture',item);
      for(const item of capture)add('duplicate_product_capture',null,item);
      continue;
    }
    if(!q){add('missing_product_capture',p);continue;}
    const ps=new Set(p.gallery),qs=new Set(q.gallery);
    if(ps.size!==p.gallery.length||qs.size!==q.gallery.length){add('repeated_gallery_reference',p,q);continue;}
    comparable++;
    const before=findings.length;
    if(p.featured!==q.featured)add('featured_differs',p,q,null,[p.featuredLine,q.featuredLine]);
    if(p.featured!==q.featured&&planned.get(p.featured)===p&&observedRefs.get(q.featured)===q)
      changed.set(p.featured,{p,q});
    p.gallery.forEach((v,i)=>{if(!qs.has(v))add('missing_gallery_reference',p,q,i+1,[p.galleryLines?.[i]]);});
    q.gallery.forEach((v,i)=>{if(!ps.has(v))add('unexpected_gallery_reference',p,q,i+1,[null,q.galleryLines?.[i]]);});
    if(before===findings.length)matched++;
  }
  for(const {p,q} of changed.values()){
    const other=changed.get(q.featured);
    if(other&&other.q.featured===p.featured&&p.position<other.p.position)
      swaps.push([p.position,other.p.position,q.position,other.q.position]);
  }
  return {total:a.size,comparable,matched,findings,swaps,outside:[...b.keys()].filter(sku=>!a.has(sku)).length};
}
const caveat='Gallery order and image bytes were not checked. No images were requested, and no catalog was modified.';
const heading='approved_record,observed_record,gallery_position,finding';
globalThis.KitPack=[{
  id,title:'Product featured image and gallery readback',zh:'商品主图与图库交付核对',
  desc:'Compare the approved featured image and gallery image references with a fresh product capture by exact SKU. Find stale, missing or changed references. No image requests or store connection.',
  zhDesc:'按精确 SKU 对照批准清单和交付读回，找出主图差异、图库遗留或缺失引用。不请求图片、不连接店铺。',
  evidence:['https://github.com/woocommerce/woocommerce/issues/34839','https://github.com/PrestaShop/PrestaShop/issues/33460','https://github.com/MahoCommerce/maho/discussions/2100'],
  fields:[['approved','Approved product image snapshot',examples.approved,'area'],['observed','Independent observed product image snapshot',examples.observed,'area']],
  examples,sheets,quickDemos:{galleryMixed:{approved:examples.approved,observed:examples.observed},galleryControl:{approved:examples.approved,observed:examples.control},
    swapCovers:{approved:examples.swapPlan,observed:examples.swapResult},
    reusedCover:{approved:examples.swapPlan,observed:examples.sharedCover},
    gallerySheet:{approved:sheets.approved,observed:sheets.observed},
    galleryCloneMissing:{approved:examples['clone-approved'],observed:examples['clone-observed']},
    galleryCloneControl:{approved:examples['clone-approved'],observed:examples['clone-approved']}},
  acceptsJsonArray:true,
  holdFailedFileInputs:true,
  validateJsonFile(field,raw){readJson(raw,field==='approved'?'Approved':'Observed');},
  validateTsvFile(field,raw){readSheet(raw,field==='approved'?'Approved':'Observed');},
  isFictionalRun({approved,observed}){
    try{return fictional.has(signature(read(approved,'Approved')))&&fictional.has(signature(read(observed,'Observed')));}
    catch{return false;}
  },
  run(input){
    const {total,comparable,matched,findings,swaps,outside}=check(input);
    const lead='Approved SKU groups: '+total+'; compared: '+comparable+'; exact featured and gallery matches: '+matched+'. Outside-scope observed SKU groups: '+outside+'.';
    const lines=findings.slice(0,50).map(([p,q,pos,code,source])=>{
      const locations=source.flatMap((line,i)=>line?[(i?'observed':'approved')+' TSV line '+line]:[]);
      return 'Approved '+(p||'–')+' / observed '+(q||'–')+': '+codes[code]+(pos?' (gallery position '+pos+')':'')+
        (locations.length?' ['+locations.join('; ')+']':'')+'.';
    });
    const hints=swaps.length?['Reciprocal featured reference pairs: '+swaps.length+' (first 25 shown).',
      ...swaps.slice(0,25).map(([x,y,u,v])=>'Approved records '+x+' and '+y+': featured references exchanged in observed records '+u+' and '+v+' respectively.')]:[];
    return [lead,...hints,...lines,...(findings.length>50?['Showing 50 findings. Download the findings CSV for the full list.']:[]),caveat].join('\n');
  },
  reviewCsv(input){return [heading,...check(input).findings.map(r=>r.slice(0,4).join(','))].join('\r\n')+'\r\n';},
  expected:'Approved SKU groups: 2; compared: 2; exact featured and gallery matches: 0. Outside-scope observed SKU groups: 0.\nApproved 1 / observed 1: extra gallery reference in readback (gallery position 1).\nApproved 2 / observed 2: featured image reference differs.\nApproved 2 / observed 2: approved gallery reference absent (gallery position 2).\n'+caveat
}];
})();
