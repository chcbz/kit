(() => {
'use strict';
const id='xliff12-review-state-roundtrip',ns='urn:oasis:names:tc:xliff:document:1.2',max=262144;
const before=[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<xliff xmlns="'+ns+'" version="1.2">',
  '  <file original="fictional-guide.xml" source-language="en" target-language="fr" datatype="xml"><body>',
  '    <group id="navigation">',
  '      <trans-unit id="save" approved="yes"><source>Save</source><target state="final">Enregistrer</target></trans-unit>',
  '      <trans-unit id="close" approved="no"><source>Close</source><target state="translated">Fermer</target></trans-unit>',
  '    </group>',
  '  </body></file>',
  '</xliff>',
].join('\n');
const changed=before.replace(' approved="yes"','').replace('state="final"','state="translated"');
const norm=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
const children=(node,name)=>Array.from(node.children).filter(e=>e.namespaceURI===ns&&e.localName===name);
const labels={
  file_original_changed:'file original value differs; confirm these are the intended two versions',
  file_languages_changed:'at least one declared file language differs; confirm the two versions',
  unit_missing:'no matching unit ID in the export',unit_extra:'no matching unit ID in the original',
  approved_attribute_removed:'explicit unit approval attribute removed',
  approved_attribute_added:'explicit unit approval attribute added',
  approved_attribute_changed:'explicit unit approval attribute changed',
  target_element_removed:'target element removed; target state not compared',
  target_element_added:'target element added; target state not compared',
  target_state_removed:'explicit target state removed',
  target_state_added:'explicit target state added',
  target_state_changed:'explicit target state changed'
};
const caveat='Literal review metadata only. Not translation quality, import compatibility, or proof of review.';
function parse(s,side){
  const fail=message=>{throw Error(side+': '+message);};
  if(typeof s!=='string'||s.length>max||!s.trim()||/<!DOCTYPE|<!ENTITY|\0/i.test(s))
    fail('provide up to 256 Ki characters of UTF-8 XLIFF without a DTD or entity declaration.');
  const doc=new DOMParser().parseFromString(norm(s),'application/xml'),root=doc.documentElement;
  if(root?.namespaceURI!==ns||root.localName!=='xliff'||root.getAttribute('version')!=='1.2'||
     doc.getElementsByTagNameNS('*','parsererror').length)
    fail('expected well-formed, namespaced XLIFF 1.2, not XLIFF 2.x.');
  const files=children(root,'file');
  if(files.length!==1)fail('use a standalone document with exactly one XLIFF file element.');
  const file=files[0],bodies=children(file,'body'),original=file.getAttribute('original');
  if(bodies.length!==1||!original?.trim())fail('expected one body and a usable file original attribute.');
  const units=new Map();
  const stack=Array.from(bodies[0].children).reverse();
  while(stack.length){
    const e=stack.pop();
    if(e.namespaceURI!==ns)continue;
    if(e.localName==='group'){
      for(let i=e.children.length-1;i>=0;i--)stack.push(e.children[i]);
    }else if(e.localName==='trans-unit'){
      const key=e.getAttribute('id'),n=units.size+1;
      if(n>2500)fail('at most 2,500 translation units per file.');
      if(!key?.trim()||key!==key.trim()||units.has(key))fail('missing, whitespace-padded or duplicate translation-unit ID at position '+n+'.');
      const targets=children(e,'target');
      if(targets.length>1||children(e,'source').length!==1)
        fail('expected one source and at most one direct target at unit position '+n+'.');
      units.set(key,{n,approved:e.getAttribute('approved'),hasTarget:targets.length===1,state:targets[0]?.getAttribute('state')??null});
    }
  }
  if(!units.size)fail('no supported trans-unit records in the file body.');
  return {units,original,languages:['source-language','target-language'].map(key=>file.getAttribute(key))};
}
function check({before:a,after:b}){
  const first=parse(a,'Original'),second=parse(b,'Export'),flags=[];
  let count=0;
  if(first.original!==second.original)flags.push(['','','file_original_changed']);
  if(first.languages.some((l,i)=>l!==second.languages[i]))flags.push(['','','file_languages_changed']);
  function attribute(p,x,y,key){
    if(x===y)return;
    flags.push([...p,key+(x===null?'_added':y===null?'_removed':'_changed')]);
  }
  for(const [id,orig] of first.units){
    const next=second.units.get(id);
    if(!next){flags.push([orig.n,'','unit_missing']);continue;}
    count++;
    const p=[orig.n,next.n];
    attribute(p,orig.approved,next.approved,'approved_attribute');
    if(orig.hasTarget!==next.hasTarget)flags.push([...p,next.hasTarget?'target_element_added':'target_element_removed']);
    else if(orig.hasTarget)attribute(p,orig.state,next.state,'target_state');
  }
  for(const [id,next] of second.units)if(!first.units.has(id))flags.push(['',next.n,'unit_extra']);
  return {count,flags,orig:first.units.size,dest:second.units.size};
}
const line=([a,b,code])=>(a||b?'Original unit '+(a||'—')+' / export unit '+(b||'—')+': ':'File: ')+labels[code]+'.';
const downloads={original:before,changed};
globalThis.KitPack=[{
  id,title:'XLIFF 1.2 review state round-trip check',zh:'XLIFF 1.2 导出前后审核状态核对',
  desc:'Compare two saved XLIFF 1.2 documents by translation unit ID. Find missing units or target elements and changes to explicit approval and target state without uploading the text.',
  zhDesc:'按翻译单元 ID 离线比较两份 XLIFF 1.2，区分审核属性变化、译文节点丢失与整个单元缺失。报告只含位置和问题码。',
  evidence:['https://docs.oasis-open.org/xliff/v1.2/os/xliff-core.html#approved','https://docs.oasis-open.org/xliff/v1.2/os/xliff-core.html#state','https://github.com/DP-Hridayan/XLIFF-Editor/issues/1','https://github.com/Automattic/xliff/issues/28'],
  fields:[['before','Original XLIFF 1.2',before,'area'],['after','Exported XLIFF 1.2',changed,'area']],
  validateTextFileForField(raw,key){parse(raw,key==='after'?'Export':'Original');},
  maxInputChars:max,
  discardPriorOnFile:true,holdFailedFileInputs:true,
  quickDemos:{changed:{before,after:changed},control:{before,after:before}},
  fixture:downloads,
  isFictionalRun({before:a,after:b}){return [before,changed].includes(norm(a))&&[before,changed].includes(norm(b));},
  run(input){
    const {count,flags,orig,dest}=check(input);
    return ['Original units: '+orig+'. Export units: '+dest+'. Matched by ID: '+count+'. Findings: '+flags.length+'.',
      ...flags.slice(0,80).map(line),...(flags.length>80?['First 80 findings shown; CSV lists all.']:[]),caveat].join('\n');
  },
  reviewCsv(input){return ['original_unit_position,export_unit_position,issue',...check(input).flags.map(r=>r.join(','))].join('\r\n')+'\r\n';},
  expected:'Original units: 2. Export units: 2. Matched by ID: 2. Findings: 2.\n'+
    line([1,1,'approved_attribute_removed'])+'\n'+line([1,1,'target_state_changed'])+'\n'+caveat
}];
})();
