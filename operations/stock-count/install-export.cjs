'use strict';
const {readFileSync,writeFileSync,renameSync}=require('node:fs'),{resolve}=require('node:path');
function addExport(html){
  if(!html.includes('data-kit-id="stock-count-variance"'))throw Error('Expected the stock count page');
  if(html.includes('id="variance-csv-download"'))return html;
  const anchor='Download result as TXT</button>';if(!html.includes(anchor))throw Error('Missing TXT control');
  html=html.replace(anchor,anchor+' <button id="variance-csv-download" type="button" hidden>Download variance review CSV</button>');
  html=html.replace('A plain-text copy of the result, not an import file.','TXT is a plain-text copy. The review CSV contains only discrepancies, with the original data row (excluding the header and blank lines) and a zero-net recheck flag. A flag of yes means the variances for that exact SKU cancel across the entered bins; recheck those bins anyway. It does not adjust stock. Import bin and SKU as text in your spreadsheet to keep leading zeros.');
  return html.replace('</head>','<script defer src="variance-export-v1.js?v=source-rows"></script></head>');
}
module.exports=addExport;
if(require.main===module){
  const page=resolve(process.argv[2]||resolve(__dirname,'../../public/tools/stock-count-variance/index.html'));
  const previous=readFileSync(page,'utf8'), html=addExport(previous);
  if(html!==previous){writeFileSync(page+'.stock-new',html);renameSync(page+'.stock-new',page);}
}
