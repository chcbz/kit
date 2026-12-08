(() => {
'use strict';
const id='xliff20-segment-inline-code-review';
const ns='urn:oasis:names:tc:xliff:document:2.0';
const failed=[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<xliff xmlns="'+ns+'" version="2.0" srcLang="en" trgLang="fr">',
  '  <file id="f1"><unit id="u1">',
  '    <segment id="s1"><source>Hello <ph id="01" equiv="{name}"/>.</source><target>Bonjour.</target></segment>',
  '    <segment id="s2"><source>Open <pc id="02" equivStart="&lt;b&gt;" equivEnd="&lt;/b&gt;">the guide</pc>.</source><target>Ouvrir <ph id="02" equiv="{guide}"/>.</target></segment>',
  '  </unit></file>',
  '</xliff>'
].join('\n');
const control=failed.replace('Bonjour.','Bonjour <ph id="01" equiv="{name}"/>.')
  .replace('<ph id="02" equiv="{guide}"/>','<pc id="02" equivStart="&lt;b&gt;" equivEnd="&lt;/b&gt;">le guide</pc>');
const deletionHints=[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<xliff xmlns="'+ns+'" version="2.0" srcLang="en" trgLang="fr">',
  '  <file id="f1"><unit id="u1">',
  '    <segment id="s1"><source>Hi <ph id="1" canDelete="no" equiv="{name}"/>.</source><target>Bonjour.</target></segment>',
  '    <segment id="s2"><source>Note <ph id="2" canDelete="yes" equiv="{marker}"/>.</source><target>Remarque.</target></segment>',
  '    <segment id="s3"><source>Code <ph id="3" equiv="{code}"/>.</source><target>Code.</target></segment>',
  '  </unit></file>',
  '</xliff>'
].join('\n');
const nativeRefs=[
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<xliff xmlns="'+ns+'" version="2.0" srcLang="en" trgLang="fr">',
  '  <file id="f1"><unit id="u1">',
  '    <originalData><data id="a">{subtotal}</data><data id="b">{tax}</data><data id="c">{subtotal}</data></originalData>',
  '    <segment id="s1"><source>Subtotal <ph id="1" dataRef="a"/>.</source><target>Sous-total <ph id="1" dataRef="b"/>.</target></segment>',
  '    <segment id="s2"><source>Subtotal <ph id="2" dataRef="a"/>.</source><target>Sous-total <ph id="2" dataRef="c"/>.</target></segment>',
  '  </unit></file>',
  '</xliff>'
].join('\n');
const nativeControl=nativeRefs.replace('id="1" dataRef="b"','id="1" dataRef="a"');
const labels={
  missing_target:'target element absent; codes not compared',
  missing_target_code:'source code ID missing from the target segment',
  missing_nondeletable_code:'source code ID missing from the target segment; source declares canDelete="no"',
  extra_target_code:'target code ID not present in the source segment',
  code_kind_changed:'same ID switches between ph and pc',
  missing_code_id:'inline ph or pc has no usable ID',
  duplicate_code_id:'same inline ID occurs more than once; correspondence ambiguous',
  native_data_changed:'matching ph ID refers to different original data in the target',
  native_start_data_changed:'matching pc ID refers to different original start data in the target',
  native_end_data_changed:'matching pc ID refers to different original end data in the target',
  native_data_not_compared:'one or both explicit data references did not resolve to unique plain-text data in this unit',
  manual_copy_reference:'copyOf reference present; copy semantics are not resolved',
  split_code_not_compared:'sc or ec present; pairing is outside this check'
};
const normalize=text=>String(text??'').replace(/^\uFEFF/,'').trim();
const child=(el,local)=>Array.from(el.children).filter(n=>n.namespaceURI===ns&&n.localName===local);
function originalData(unit){
  const values=new Map(),containers=child(unit,'originalData');
  if(containers.length!==1)return values;
  for(const node of child(containers[0],'data')){
    const id=node.getAttributeNS(null,'id');
    if(!id||!id.trim())continue;
    values.set(id,values.has(id)||node.children.length?null:node.textContent);
  }
  return values;
}
const slots={ph:[['dataRef','native_data_changed']],pc:[['dataRefStart','native_start_data_changed'],['dataRefEnd','native_end_data_changed']]};
function inspect(raw){
  const xml=normalize(raw);
  if(!xml||xml.length>240000||/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))
    throw Error('Use up to 240,000 characters of UTF-8 XLIFF without DTDs, entities or binary content.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'), root=doc.documentElement;
  if(root?.namespaceURI!==ns||root.localName!=='xliff'||root.getAttribute('version')!=='2.0'||
    doc.getElementsByTagNameNS('*','parsererror').length)
    throw Error('Expected well-formed OASIS XLIFF 2.0 XML (not XLIFF 1.2, 2.1, or a project ZIP).');
  const files=child(root,'file'), flags=[];
  let segments=0,compared=0;
  for(const [fi,file] of files.entries()){
    const units=[];
    const scope=Array.from(file.children).reverse();
    while(scope.length){
      const node=scope.pop();
      if(node.namespaceURI!==ns)continue;
      if(node.localName==='unit')units.push(node);
      else if(node.localName==='group'){
        for(let i=node.children.length-1;i>=0;i--)scope.push(node.children[i]);
      }
    }
    for(const [ui,unit] of units.entries()){
      const values=originalData(unit);
      for(const [si,segment] of child(unit,'segment').entries()){
        segments++;
        if(segments>2500)throw Error('Use at most 2,500 segments; split the capture by file first.');
        const pos=[fi+1,ui+1,si+1];
        const add=(side,code)=>flags.push([...pos,side,code]);
        const sources=child(segment,'source'),targets=child(segment,'target');
        if(sources.length!==1||targets.length>1)
          throw Error('Expected exactly one source and at most one target in file '+pos[0]+', unit '+pos[1]+', segment '+pos[2]+'.');
        if(!targets.length){add('target','missing_target');continue;}
        function inventory(el,side){
          const map=new Map(), duplicate=new Set();
          const walk=Array.from(el.children).reverse();
          let split=false;
          while(walk.length){
            const node=walk.pop();
            if(node.namespaceURI!==ns)continue;
            const kind=node.localName;
            if(kind==='sc'||kind==='ec'){split=true;continue;}
            if(kind==='pc'||kind==='ph'){
              const isCopy=node.hasAttributeNS(null,'copyOf');
              if(isCopy)add(side,'manual_copy_reference');
              const key=node.getAttribute('id');
              if(key===null||!key.trim())add(side,'missing_code_id');
              else if(map.has(key)){duplicate.add(key);add(side,'duplicate_code_id');}
              else map.set(key,{kind,isCopy,node,nondeletable:node.getAttributeNS(null,'canDelete')==='no'});
            }
            for(let i=node.children.length-1;i>=0;i--)walk.push(node.children[i]);
          }
          if(split)add(side,'split_code_not_compared');
          return {map,duplicate};
        }
        const a=inventory(sources[0],'source'),b=inventory(targets[0],'target');
        compared++;
        for(const [key,sourceCode] of a.map){
          if(a.duplicate.has(key)||b.duplicate.has(key))continue;
          const {kind,nondeletable}=sourceCode,targetCode=b.map.get(key);
          if(!b.map.has(key))add('target',nondeletable?'missing_nondeletable_code':'missing_target_code');
          else if(targetCode.kind!==kind)add('both','code_kind_changed');
          else if(!sourceCode.isCopy&&!targetCode.isCopy){
            let unresolved=false;
            for(const [name,code] of slots[kind]){
              const ar=sourceCode.node.getAttributeNS(null,name),br=targetCode.node.getAttributeNS(null,name);
              if(ar===null||br===null)continue;
              const aData=values.get(ar),bData=values.get(br);
              if(typeof aData!=='string'||typeof bData!=='string')unresolved=true;
              else if(aData!==bData)add('both',code);
            }
            if(unresolved)add('both','native_data_not_compared');
          }
        }
        for(const key of b.map.keys()){
          if(!b.duplicate.has(key)&&!a.map.has(key))add('target','extra_target_code');
        }
      }
    }
  }
  if(!segments)throw Error('No XLIFF 2.0 file/unit/segment entries to compare.');
  return {segments,compared,flags};
}
const caveat='Review differences against your CAT export rules. Code reordering alone is not flagged. Matching codes compare explicit source and target references to plain-text originalData in the same unit. Single-sided references, cross-segment moves, other permissions, copies, sc/ec pairs and translation quality are outside the comparison.';
function display({capture}){
  const {segments,compared,flags}=inspect(capture);
  return ['Segments with a source and target: '+compared+'/'+segments+'.','Review flags: '+flags.length+'.',
    ...flags.slice(0,80).map(([f,u,s,side,code])=>'File '+f+', unit '+u+', segment '+s+' ('+side+'): '+labels[code]+'.'),
    ...(flags.length>80?['First 80 flags shown; CSV contains all.']:[]),caveat].join('\n');
}
globalThis.KitPack=[{
  id,title:'XLIFF 2.0 inline code ID check',zh:'XLIFF 2.0 译文内联代码 ID 核对',
  desc:'Open an XLIFF 2.0 file locally and compare ph and pc IDs in each source and target segment. Spot missing IDs or changed code kinds, and share positions without translation text.',
  zhDesc:'本地读取 XLIFF 2.0 文件，逐段比对原文与译文的 ph、pc 内联 ID，定位缺失或类型变化；报告不含译文。',
  evidence:['https://docs.oasis-open.org/xliff/xliff-core/v2.0/os/xliff-core-v2.0-os.html','https://github.com/xueyang-dev/Folith/issues/144','https://github.com/hyperlocalise/hyperlocalise/pull/2729','https://github.com/translate/pootle/issues/1811'],
  fields:[['capture','UTF-8 XLIFF 2.0 text',failed,'area']],
  maxInputChars:240000,
  quickDemos:{missing:{capture:failed},control:{capture:control},deletionHints:{capture:deletionHints},nativeRefs:{capture:nativeRefs},nativeControl:{capture:nativeControl}},
  validateTextFile:inspect,
  isFictionalRun({capture}){return [failed,control,deletionHints,nativeRefs,nativeControl].includes(normalize(capture));},
  run:display,
  reviewCsv({capture}){
    return ['file_position,unit_position,segment_position,side,issue',...inspect(capture).flags.map(r=>r.join(','))].join('\r\n')+'\r\n';
  },
  expected:'Segments with a source and target: 2/2.\nReview flags: 2.\nFile 1, unit 1, segment 1 (target): '+labels.missing_target_code+'.\nFile 1, unit 1, segment 2 (both): '+labels.code_kind_changed+'.\n'+caveat
}];
})();
