'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const manifestFile=el('bagit-manifest-file'),folder=el('bagit-data-folder'),status=el('bagit-local-status');
  const form=el('tool-form'),run=el('tool-run'),tool=globalThis.KitPack?.find(t=>t.id==='bagit-payload-manifest-inventory-review');
  if(!manifestFile||!folder||!status||!form||!run||run.disabled||!tool)return;
  const fields=Object.fromEntries(tool.fields.map(([key])=>[key,el('f-'+key)]));
  const examples=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
  const authored=new Set();
  let revision=0,pending=false,committing=false;
  function cancel(){revision++;pending=false;}
  form.addEventListener('input',event=>{
    const key=event.target.dataset.field;
    if(!key)return;
    authored.add(key);
    if(key!=='inventory'&&pending&&!committing){cancel();status.textContent='Manifest opening canceled because its input changed.';}
  });
  el('tool-example').addEventListener('click',()=>{cancel();authored.clear();status.textContent='';});
  form.addEventListener('submit',event=>{
    if(!pending)return;
    event.preventDefault();event.stopImmediatePropagation();
    status.textContent='Wait for the manifest to finish opening.';
  },true);
  function commit(values,other){
    const entries={...values};
    for(const key of other)
      if(!authored.has(key)&&tool.normalizeRawExample(key,fields[key].value)===tool.normalizeRawExample(key,examples[key]))entries[key]='';
    committing=true;
    try{
      for(const [key,value] of Object.entries(entries)){
        fields[key].value=value;
        fields[key].dispatchEvent(new Event('input',{bubbles:true}));
      }
    }finally{committing=false;}
  }
  manifestFile.addEventListener('change',async()=>{
    const file=manifestFile.files?.[0];
    if(!file)return;
    manifestFile.value='';
    const token=++revision;
    pending=true;status.textContent='Opening the manifest locally…';
    try{
      const match=/^(?:fictional-)?manifest-(sha256|sha512)\.txt$/i.exec(file.name);
      if(!match)throw Error('Choose manifest-sha256.txt or manifest-sha512.txt, not a tagmanifest.');
      if(file.size>600003)throw Error('Choose a smaller manifest (up to 150,000 characters).');
      let text;
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
      catch{throw Error('Could not open a UTF-8 manifest.');}
      if(token!==revision)return;
      const lines=text.split(/\r\n?|\n/);
      if(lines.at(-1)==='')lines.pop();
      if(text.length>150000||lines.length>2000||text.includes('\0'))throw Error('Use a UTF-8 manifest with at most 150,000 characters and 2,000 lines.');
      pending=false;
      commit({algorithm:match[1].toLowerCase(),manifest:text},['inventory']);
      status.textContent='Manifest opened locally. Provide or confirm the independent inventory and select Run.';
    }catch(error){if(token===revision)status.textContent=error.message+' Existing inputs were kept.';}
    finally{if(token===revision)pending=false;}
  });
  folder.addEventListener('change',()=>{
    const files=folder.files;
    if(!files?.length){status.textContent='No files were listed. For a confirmed empty payload, paste [].';return;}
    try{
      if(files.length>2000)throw Error('The selected folder has more than 2,000 listed files.');
      const paths=Array.from(files,file=>file.webkitRelativePath);
      if(paths.some(path=>!path?.startsWith('data/')||path.endsWith('/')))
        throw Error('Choose the data folder itself, not its parent or a subfolder.');
      const inventory=JSON.stringify(paths,null,2);
      if(inventory.length>150000)throw Error('The selected inventory exceeds 150,000 characters.');
      commit({inventory},['algorithm','manifest']);
      status.textContent=paths.length+' relative filename(s) listed locally. Verify the count before running.';
    }catch(error){status.textContent=error.message+' Existing inputs were kept.';}
    finally{folder.value='';}
  });
  manifestFile.disabled=false;
  if('webkitdirectory' in folder)folder.disabled=false;
  else status.textContent='This browser cannot pick a folder here. Paste an independent JSON list instead.';
})();
