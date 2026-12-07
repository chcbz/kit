(() => {
'use strict';
const field=(key,label,value,type='text')=>[key,label,value,type];
const need=(valid,msg)=>{if(!valid)throw new Error(msg)};
function whole(value,label){
  const raw=String(value??'').trim();
  need(/^\d{1,15}$/.test(raw),label+' must be a non-negative integer (up to 15 digits).');
  return BigInt(raw);
}
globalThis.KitPack=[
  {id:'gs1-sscc-label-review',title:'GS1 SSCC shipment label review',zh:'GS1 物流箱码验收',
    desc:'Check a shipment label list for invalid GS1 AI (00) Serial Shipping Container Codes and repeated valid codes. Enter one 18-digit SSCC per line, optionally prefixed by literal (00). Does not decode a barcode, check GS1 assignment or search other shipments.',
    zhDesc:'按行复核 GS1 物流标签的 18 位 SSCC 校验位，并找出重复有效箱码。支持显式 (00) 前缀；不解码条码，不核对编码归属或其他批次。',
    evidence:['https://github.com/gs1/gs1-syntax-dictionary/blob/main/gs1-syntax-dictionary.txt'],
    fields:[field('labels','SSCC list: one logistic unit per line','(00)106141411234567897\n106141411234567897\n000123456789012344','area')],
    run({labels}){
      const input=String(labels??'').replace(/^\uFEFF/,'');
      const rows=input.split(/\r\n?|\n/).map((line,i)=>[line.trim(),i+1]).filter(([x])=>x);
      need(input.length<=70000&&rows.length>0&&rows.length<=2000,'Paste 1–2,000 label values within 70,000 characters.');
      const out=[],seen=new Map();
      for(const [text,i] of rows){
        const code=/^(?:\(00\)\s*)?(\d{18})$/.exec(text)?.[1];
        if(!code){out.push('Line '+i+': expected 18 digits, optionally after (00).');continue;}
        let sum=0;
        for(let j=0;j<17;j++)sum+=Number(code[j])*(j%2?1:3);
        if((10-sum%10)%10!==Number(code[17])){out.push('Line '+i+': check digit does not match.');continue;}
        if(seen.has(code))out.push('Line '+i+': repeats the valid SSCC on line '+seen.get(code)+'.');
        else seen.set(code,i);
      }
      return out.join('\n')||'No format, check digit or repeat flags across '+rows.length+' supplied label values.';
    },
    expected:'Line 2: repeats the valid SSCC on line 1.\nLine 3: check digit does not match.'},
  {id:'sitemap-uncompressed-limit-review',title:'Sitemap uncompressed limit review',zh:'站点地图解压后容量核对',
    desc:'Check one sitemap file using its URL-entry count and uncompressed byte length. Use decimal byte counts from the XML, not the on-disk .gz length. Does not parse XML or check search indexing.',
    zhDesc:'按 URL 条目数和解压后的字节数复核单个站点地图。不要填 gzip 文件大小；不解析 XML，也不检查是否收录。',
    evidence:['https://www.sitemaps.org/protocol.html'],
    fields:[field('urls','URL entry count','49800'),field('bytes','Uncompressed XML bytes','52430000')],
    run({urls,bytes}){
      const count=whole(urls,'URL entry count'),size=whole(bytes,'Uncompressed bytes');
      need(count>0n&&size>0n,'Provide a nonempty sitemap with at least one URL and byte.');
      const bounds=[[count,50000n,'URL entries'],[size,52428800n,'Uncompressed bytes']];
      return bounds.map(([n,limit,label])=>label+': '+(n>limit?'over limit by '+(n-limit):(limit-n)+' remaining')+' (limit '+limit+').').join('\n');
    },
    expected:'URL entries: 200 remaining (limit 50000).\nUncompressed bytes: over limit by 1200 (limit 52428800).'}
];
})();
