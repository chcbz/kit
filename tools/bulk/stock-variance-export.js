'use strict';
(()=> {
  // Interpret a snapshot only after the page's existing stock tool accepted it.
  function csvReport(text,validate) {
    validate({csv:text});
    const rows=[], fields=[];let value='',quoted=false;
    const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    function cell(){fields.push(value.trim());value='';}
    function row(){cell();if(fields.some(Boolean)||fields.length>1)rows.push(fields.splice(0));else fields.length=0;}
    for(let i=0;i<input.length;i++){
      const c=input[i];
      if(c==='"'){if(quoted&&input[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
      else if(!quoted&&c===',')cell();else if(!quoted&&c==='\n')row();else value+=c;
    }
    row();
    const quote=s=>'"'+s.replace(/"/g,'""')+'"';
    const id=s=>quote(/^[\s\u0000-\u001f]*[=+@-]/.test(s)?"'"+s:s);
    const body=['bin,sku,system,counted,variance,data_row,zero_net_recheck'];
    const findings=[], totals=new Map();
    rows.slice(1).forEach(([bin,sku,q,c],index)=>{
      const system=Number(q),counted=Number(c),diff=counted-system;
      if(!diff)return;
      findings.push({bin,sku,system,counted,diff,row:index+1});
      totals.set(sku,(totals.get(sku)||0)+diff);
    });
    for(const {bin,sku,system,counted,diff,row} of findings){
      body.push([id(bin),id(sku),system,counted,diff,row,totals.get(sku)===0?'yes':'no'].join(','));
    }
    return '\uFEFF'+body.join('\r\n')+'\r\n';
  }
  if(typeof module!=='undefined')module.exports=csvReport;
  if(typeof document==='undefined')return;
  const el=x=>document.getElementById(x),tool=globalThis.KitPack.find(t=>t.id==='stock-count-variance');
  const form=el('tool-form'),button=el('variance-csv-download'),result=el('tool-result');
  if(!tool||!button)return;
  button.hidden=false;
  button.addEventListener('click',()=>{
    if(result.hidden||!el('tool-output').value)return;
    try {
      const input=el('f-csv').value,report=csvReport(input,tool.run);
      const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download=input===tool.fields[0][2]?'stock-count-variance-example.csv':'stock-count-variance-review.csv';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent='CSV download requested. Matched counts are omitted; no differences means headers only.';
    }catch{el('tool-status').textContent='Could not export the review. Run the count again or copy the text result.';}
  });
})();
